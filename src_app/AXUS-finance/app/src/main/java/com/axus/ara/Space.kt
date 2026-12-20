package com.axus.ara

import android.annotation.SuppressLint
import android.content.Context
import android.content.SharedPreferences
import android.graphics.Bitmap
import android.os.Handler
import android.os.Looper
import android.webkit.JavascriptInterface
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import org.json.JSONArray
import org.json.JSONObject
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.atomic.AtomicInteger

private const val POLL_JS =
    "(function(){var g=function(i){var e=document.getElementById(i);return e?e.textContent:''};" +
    "return JSON.stringify([g('axus-status-text'),g('axus-tasks'),g('axus-gained'),g('axus-step'),location.pathname])})()"

private const val START_JS =
    "(function(){var b=document.getElementById('axus-stop'),s=document.getElementById('axus-status-text');" +
    "if(b&&s&&s.textContent==='OFF'&&location.pathname.indexOf('/tasks')===0){b.click();return 1}return 0})()"

/** Pont JS <-> Kotlin : remplace les fonctions GM_* de Tampermonkey. */
class Bridge(private val rt: SpaceRuntime, private val tabId: Int) {
    @JavascriptInterface fun getValue(k: String): String? = rt.prefs.getString(k, null)
    @JavascriptInterface fun setValue(k: String, v: String) = rt.setValue(k, v, tabId)
    @JavascriptInterface fun openTab(url: String): Int = rt.openTab(url)
    @JavascriptInterface fun navigateTab(id: Int, url: String) = rt.navigateTab(id, url)
    @JavascriptInterface fun closeTab(id: Int) = rt.closeTab(id)
    @JavascriptInterface fun isTabClosed(id: Int): Boolean = rt.isClosed(id)
    @JavascriptInterface fun closeSelf() { if (tabId != 0) rt.closeTab(tabId) }
}

/** Un espace actif : 1 WebView principale (pr.social) + des onglets enfants (Instagram). */
class SpaceRuntime(private val app: Context, private val st: SpaceState) {
    val profile = "ara_" + st.id
    val prefs: SharedPreferences = app.getSharedPreferences("gm_" + st.id, Context.MODE_PRIVATE)
    var mainWv: WebView? = null
        private set

    private val ui = Handler(Looper.getMainLooper())
    private val tabs = HashMap<Int, WebView>()
    private val openTabs: MutableSet<Int> = ConcurrentHashMap.newKeySet()
    private val nextTab = AtomicInteger(1)
    private var startedAtMs = 0L
    private var lastAutoStart = 0L
    private var dead = false
    private val docStart = try {
        WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)
    } catch (e: Exception) { false }

    fun start() {
        dead = false
        startedAtMs = System.currentTimeMillis()
        lastAutoStart = 0L
        val w = makeWebView(0)
        mainWv = w
        w.loadUrl("https://pr.social/tasks")
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun makeWebView(tabId: Int): WebView {
        val wv = WebView(app)
        Browser.setup(wv, profile)
        wv.addJavascriptInterface(Bridge(this, tabId), "AraBridge")
        val script = Engine.script
        if (docStart) {
            WebViewCompat.addDocumentStartJavaScript(
                wv, script,
                setOf("https://pr.social", "https://www.instagram.com", "https://instagram.com", "https://m.instagram.com")
            )
        }
        wv.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? {
                // Onglets Instagram : on ne télécharge ni images ni vidéos (économie de forfait).
                if (tabId != 0 && Browser.isHeavy(request.url.toString())) return Browser.empty()
                return null
            }
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean =
                Browser.blocksScheme(request.url)
            override fun onPageStarted(view: WebView, url: String, favicon: Bitmap?) {
                if (!docStart) view.evaluateJavascript(script, null)
            }
        }
        return wv
    }

    // ---- appelés depuis le pont JS (thread arrière-plan) ----
    fun setValue(k: String, v: String, from: Int) {
        val old = prefs.getString(k, null)
        prefs.edit().putString(k, v).apply()
        ui.post {
            val js = "window.__araEmit&&window.__araEmit(${q(k)},${q(old)},${q(v)})"
            try { if (from != 0) mainWv?.evaluateJavascript(js, null) } catch (e: Exception) {}
            tabs.forEach { (id, w) -> if (id != from) try { w.evaluateJavascript(js, null) } catch (e: Exception) {} }
        }
    }

    fun openTab(url: String): Int {
        val id = nextTab.getAndIncrement()
        openTabs.add(id)
        ui.post {
            if (dead || id !in openTabs) return@post
            val w = makeWebView(id)
            tabs[id] = w
            w.loadUrl(url)
        }
        return id
    }

    fun navigateTab(id: Int, url: String) { ui.post { tabs[id]?.loadUrl(url) } }
    fun closeTab(id: Int) { openTabs.remove(id); ui.post { tabs.remove(id)?.let { kill(it) } } }
    fun isClosed(id: Int) = id !in openTabs

    private fun q(s: String?) = if (s == null) "null" else JSONObject.quote(s)

    private fun kill(w: WebView) {
        try { w.stopLoading(); w.removeJavascriptInterface("AraBridge"); w.destroy() } catch (e: Exception) {}
    }

    fun shutdown() {
        dead = true
        openTabs.clear()
        tabs.values.forEach { kill(it) }
        tabs.clear()
        mainWv?.let { kill(it) }
        mainWv = null
        try { Browser.cookies(profile).flush() } catch (e: Exception) {}
    }

    // ---- lecture du tableau de bord du script (panneau AXUS) ----
    fun poll() {
        val wv = mainWv ?: return
        wv.evaluateJavascript(POLL_JS) { raw -> onPoll(raw) }
    }

    private fun onPoll(raw: String?) {
        if (dead) return
        val s = try { JSONArray("[$raw]").getString(0) } catch (e: Exception) { return }
        val a = try { JSONArray(s) } catch (e: Exception) { return }
        val status = a.optString(0)
        val onTasks = a.optString(4).startsWith("/tasks")
        val now = System.currentTimeMillis()
        if (status.isEmpty() || !onTasks) {
            st.step = if (now - startedAtMs < 25000) "Chargement…" else "Connecte PR.social (bouton de l'espace)"
            if (st.prOk && now - startedAtMs >= 25000) { st.prOk = false; Store.save() }
            return
        }
        if (!st.prOk) { st.prOk = true; Store.save() }
        st.tasks = a.optString(1).toIntOrNull() ?: st.tasks
        st.gained = a.optString(2).replace("$", "").toDoubleOrNull() ?: st.gained
        st.step = a.optString(3).ifBlank { st.step }
        if (status == "OFF" && now - lastAutoStart > 60000) {
            lastAutoStart = now
            mainWv?.evaluateJavascript(START_JS, null)
        }
    }
}
