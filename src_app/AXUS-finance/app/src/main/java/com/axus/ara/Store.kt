package com.axus.ara

import android.content.Context
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableDoubleStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import org.json.JSONArray
import org.json.JSONObject
import java.util.UUID

const val MAX_SPACES = 20
const val MAX_PARALLEL = 3
const val SLICE_MS = 15 * 60 * 1000L

class SpaceState(val id: String, name: String) {
    var name by mutableStateOf(name)
    var running by mutableStateOf(false)   // demandé par l'utilisateur
    var active by mutableStateOf(false)    // WebViews réellement en marche
    var tasks by mutableIntStateOf(0)
    var gained by mutableDoubleStateOf(0.0)
    var step by mutableStateOf("Arrêté")
    var igOk by mutableStateOf(false)
    var prOk by mutableStateOf(false)
}

object Store {
    lateinit var app: Context
    val spaces = mutableStateListOf<SpaceState>()
    private val prefs get() = app.getSharedPreferences("ara", Context.MODE_PRIVATE)

    fun init(ctx: Context) {
        app = ctx.applicationContext
        val arr = JSONArray(prefs.getString("spaces", "[]"))
        for (i in 0 until arr.length()) {
            val o = arr.getJSONObject(i)
            val s = SpaceState(o.getString("id"), o.getString("name"))
            s.prOk = o.optBoolean("pr", false)
            spaces.add(s)
        }
        if (spaces.isEmpty() && !prefs.contains("spaces")) add("Espace 1")
    }

    fun save() {
        val arr = JSONArray()
        spaces.forEach {
            arr.put(JSONObject().put("id", it.id).put("name", it.name).put("pr", it.prOk))
        }
        prefs.edit().putString("spaces", arr.toString()).apply()
    }

    fun add(name: String): SpaceState? {
        if (spaces.size >= MAX_SPACES) return null
        val s = SpaceState(UUID.randomUUID().toString().take(8), name)
        spaces.add(s)
        save()
        return s
    }
}
