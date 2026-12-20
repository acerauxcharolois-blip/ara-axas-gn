package com.axus.ara

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.view.ViewGroup
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.systemBarsPadding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat

/** kind : "ig" (connexion Instagram), "pr" (connexion PR.social), "live" (voir l'espace en direct). */
data class Overlay(val space: SpaceState, val kind: String)

class MainActivity : ComponentActivity() {
    private val notifPerm = registerForActivityResult(ActivityResultContracts.RequestPermission()) {}

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.dark(android.graphics.Color.TRANSPARENT),
            navigationBarStyle = SystemBarStyle.dark(android.graphics.Color.TRANSPARENT)
        )
        if (Build.VERSION.SDK_INT >= 33 &&
            ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) notifPerm.launch(Manifest.permission.POST_NOTIFICATIONS)
        setContent { AraTheme { AraRoot() } }
    }
}

@Composable
fun AraRoot() {
    var tab by remember { mutableIntStateOf(0) }
    var overlay by remember { mutableStateOf<Overlay?>(null) }

    Box(Modifier.fillMaxSize().background(C.bg).systemBarsPadding()) {
        Column(Modifier.fillMaxSize()) {
            Box(Modifier.weight(1f)) {
                if (tab == 0) DashboardScreen() else SpacesScreen { overlay = it }
            }
            Row(
                Modifier.fillMaxWidth().background(C.bg).padding(horizontal = 20.dp, vertical = 10.dp),
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Pill("Tableau", Modifier.weight(1f), filled = tab == 0) { tab = 0 }
                Pill("Espaces", Modifier.weight(1f), filled = tab == 1) { tab = 1 }
            }
        }
        overlay?.let { o -> BrowserOverlay(o) { overlay = null } }
    }
}

@SuppressLint("SetJavaScriptEnabled")
private fun buildLoginWebView(ctx: Context, s: SpaceState, kind: String, onUrl: (String) -> Unit): WebView {
    val wv = WebView(ctx)
    Browser.setup(wv, "ara_" + s.id)
    wv.webViewClient = object : WebViewClient() {
        override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean =
            Browser.blocksScheme(request.url)
        override fun onPageFinished(view: WebView, url: String) { onUrl(url) }
    }
    wv.loadUrl(if (kind == "ig") "https://www.instagram.com/accounts/login/" else "https://pr.social/tasks")
    return wv
}

@Composable
fun BrowserOverlay(o: Overlay, onClose: () -> Unit) {
    val ctx = LocalContext.current
    val s = o.space
    val live = o.kind == "live"
    var url by remember { mutableStateOf("") }

    // On arrête l'espace pendant qu'on se connecte, pour ne pas mélanger les sessions.
    LaunchedEffect(Unit) { if (!live && s.running) Engine.stop(s) }
    LaunchedEffect(s.active) { if (live && !s.active) onClose() }

    val wv: WebView? = remember { if (live) Engine.mainOf(s) else buildLoginWebView(ctx, s, o.kind) { url = it } }

    fun finish() {
        if (!live) {
            if (o.kind == "ig") s.igOk = Browser.hasIgSession("ara_" + s.id)
            else if (url.contains("pr.social") && !url.contains("login") && !url.contains("register")) { s.prOk = true; Store.save() }
            try { Browser.cookies("ara_" + s.id).flush() } catch (e: Exception) {}
        }
        onClose()
    }

    BackHandler { if (!live && wv?.canGoBack() == true) wv.goBack() else finish() }
    DisposableEffect(wv) {
        onDispose {
            if (live) (wv?.parent as? ViewGroup)?.removeView(wv) else wv?.destroy()
        }
    }

    Column(Modifier.fillMaxSize().background(C.bg).imePadding()) {
        Row(
            Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Pill("‹ Retour") { finish() }
            Text(
                if (live) s.name else (Uri.parse(url).host ?: ""),
                Modifier.weight(1f), color = C.dim, fontSize = 13.sp, maxLines = 1
            )
            if (!live) Pill("Terminé", filled = true) { finish() }
        }
        if (wv == null) {
            Box(Modifier.weight(1f).fillMaxWidth(), contentAlignment = Alignment.Center) {
                Text("Espace arrêté", color = C.dim)
            }
        } else {
            AndroidView(
                factory = { (wv.parent as? ViewGroup)?.removeView(wv); wv },
                modifier = Modifier.weight(1f).fillMaxWidth()
            )
        }
    }
}
