package com.axus.app

import android.annotation.SuppressLint
import android.os.Bundle
import android.webkit.CookieManager
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.LinearLayout
import androidx.appcompat.app.AppCompatActivity

class MainActivity : AppCompatActivity() {

    private lateinit var webPrSocial: WebView
    private lateinit var webInstagram: WebView

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
        }

        val bar = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
        }

        val btnPr = Button(this).apply {
            text = "Pr.Social"
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
        }
        val btnIg = Button(this).apply {
            text = "Instagram"
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
        }
        bar.addView(btnPr)
        bar.addView(btnIg)

        webPrSocial = createWebView("https://pr.social")
        webInstagram = createWebView("https://www.instagram.com").apply {
            visibility = WebView.GONE
        }

        btnPr.setOnClickListener {
            webPrSocial.visibility = WebView.VISIBLE
            webInstagram.visibility = WebView.GONE
        }
        btnIg.setOnClickListener {
            webPrSocial.visibility = WebView.GONE
            webInstagram.visibility = WebView.VISIBLE
        }

        root.addView(bar)
        root.addView(webPrSocial, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f))
        root.addView(webInstagram, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f))

        setContentView(root)
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun createWebView(url: String): WebView {
        return WebView(this).apply {
            webViewClient = WebViewClient()
            settings.apply {
                javaScriptEnabled = true
                domStorageEnabled = true
                databaseEnabled = true
                cacheMode = WebSettings.LOAD_DEFAULT
                userAgentString = settings.userAgentString
            }
            CookieManager.getInstance().setAcceptCookie(true)
            CookieManager.getInstance().setAcceptThirdPartyCookies(this, true)
            loadUrl(url)
        }
    }

    override fun onBackPressed() {
        val active = if (webPrSocial.visibility == WebView.VISIBLE) webPrSocial else webInstagram
        if (active.canGoBack()) {
            active.goBack()
        } else {
            super.onBackPressed()
        }
    }
}
