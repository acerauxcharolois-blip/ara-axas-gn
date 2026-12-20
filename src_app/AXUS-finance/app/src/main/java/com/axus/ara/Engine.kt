package com.axus.ara

import android.content.Context
import android.content.Intent
import android.os.Handler
import android.os.Looper
import android.webkit.WebView
import androidx.core.content.ContextCompat
import androidx.webkit.ProfileStore

/** Chef d'orchestre : démarre/arrête les espaces, max 3 en même temps, rotation toutes les 15 min. */
object Engine {
    private lateinit var app: Context
    private val ui = Handler(Looper.getMainLooper())
    private val runtimes = HashMap<String, SpaceRuntime>()
    private val queue = ArrayDeque<SpaceState>()
    private val startedAt = HashMap<String, Long>()
    private var ticks = 0
    private var serviceUp = false

    val script: String by lazy {
        asset("ara_shim.js") + "\n;\n" + asset("axus_ai.user.js")
    }

    private fun asset(n: String) = app.assets.open(n).bufferedReader().use { it.readText() }

    private val tick = object : Runnable {
        override fun run() {
            try { step() } catch (e: Exception) {}
            ui.postDelayed(this, 3000)
        }
    }

    fun init(ctx: Context) {
        app = ctx.applicationContext
        ui.postDelayed(tick, 3000)
    }

    fun mainOf(s: SpaceState): WebView? = runtimes[s.id]?.mainWv

    fun request(s: SpaceState) {
        s.running = true
        if (activeCount() < MAX_PARALLEL) activate(s)
        else { s.step = "En file d'attente"; if (!queue.contains(s)) queue.add(s) }
        syncService()
    }

    fun stop(s: SpaceState) {
        s.running = false
        queue.remove(s)
        deactivate(s)
        s.step = "Arrêté"
        fillFromQueue()
        syncService()
    }

    fun remove(s: SpaceState) {
        stop(s)
        try { if (Browser.multi()) ProfileStore.getInstance().deleteProfile("ara_" + s.id) } catch (e: Exception) {}
        try { app.deleteSharedPreferences("gm_" + s.id) } catch (e: Exception) {}
        Store.spaces.remove(s)
        Store.save()
    }

    private fun activeCount() = Store.spaces.count { it.active }

    private fun activate(s: SpaceState) {
        s.active = true
        s.step = "Démarrage…"
        startedAt[s.id] = System.currentTimeMillis()
        runtimes.getOrPut(s.id) { SpaceRuntime(app, s) }.start()
    }

    private fun deactivate(s: SpaceState) {
        s.active = false
        runtimes.remove(s.id)?.shutdown()
    }

    private fun fillFromQueue() {
        while (activeCount() < MAX_PARALLEL && queue.isNotEmpty()) activate(queue.removeFirst())
    }

    private fun rotate() {
        if (queue.isEmpty()) return
        val now = System.currentTimeMillis()
        val old = Store.spaces
            .filter { it.active && now - (startedAt[it.id] ?: now) > SLICE_MS }
            .minByOrNull { startedAt[it.id] ?: now } ?: return
        deactivate(old)
        old.step = "En file d'attente"
        queue.add(old)
        fillFromQueue()
    }

    private fun step() {
        ticks++
        Store.spaces.filter { it.active }.forEach { runtimes[it.id]?.poll() }
        if (ticks % 3 == 0) Store.spaces.forEach { it.igOk = Browser.hasIgSession("ara_" + it.id) }
        rotate()
    }

    private fun syncService() {
        val any = Store.spaces.any { it.running }
        val i = Intent(app, BotService::class.java)
        if (any && !serviceUp) { ContextCompat.startForegroundService(app, i); serviceUp = true }
        else if (!any && serviceUp) { app.stopService(i); serviceUp = false }
    }
}
