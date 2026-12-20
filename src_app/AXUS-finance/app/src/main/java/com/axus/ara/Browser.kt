package com.axus.ara

import android.annotation.SuppressLint
import android.net.Uri
import android.webkit.CookieManager
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import androidx.webkit.ProfileStore
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import java.io.ByteArrayInputStream

/** Réglages communs : c'est le WebView système d'Android, donc même vitesse que lui. */
object Browser {
    private val HEAVY = Regex("\\.(jpe?g|png|gif|webp|avif|mp4|webm|m4v|mov|mp3|ogg|m3u8|mpd)(\\?|$)", RegexOption.IGNORE_CASE)

    fun multi(): Boolean = try {
        WebViewFeature.isFeatureSupported(WebViewFeature.MULTI_PROFILE)
    } catch (e: Exception) { false }

    fun isHeavy(url: String) = HEAVY.containsMatchIn(url)

    fun empty() = WebResourceResponse("text/plain", "utf-8", ByteArrayInputStream(ByteArray(0)))

    fun blocksScheme(u: Uri): Boolean {
        val sc = u.scheme ?: ""
        return sc != "http" && sc != "https" && sc != "about"
    }

    fun cookies(profile: String): CookieManager =
        if (multi()) ProfileStore.getInstance().getOrCreateProfile(profile).cookieManager
        else CookieManager.getInstance()

    fun hasIgSession(profile: String): Boolean = try {
        (cookies(profile).getCookie("https://www.instagram.com") ?: "").contains("sessionid=")
    } catch (e: Exception) { false }

    @SuppressLint("SetJavaScriptEnabled")
    fun setup(wv: WebView, profile: String) {
        if (multi()) {
            ProfileStore.getInstance().getOrCreateProfile(profile)
            WebViewCompat.setProfile(wv, profile) // doit venir avant tout autre appel
        }
        wv.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            cacheMode = WebSettings.LOAD_DEFAULT
            mediaPlaybackRequiresUserGesture = true
            javaScriptCanOpenWindowsAutomatically = false
            setSupportMultipleWindows(false)
            allowFileAccess = false
            allowContentAccess = false
            useWideViewPort = true
            loadWithOverviewMode = true
            userAgentString = userAgentString
                .replace("; wv", "")
                .replace(Regex("Version/\\d+\\.\\d+\\s"), "")
        }
        try { cookies(profile).setAcceptThirdPartyCookies(wv, true) } catch (e: Exception) {}
    }
}
