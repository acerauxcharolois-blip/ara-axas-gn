package com.axus.ara

import android.app.Application

class AraApp : Application() {
    override fun onCreate() {
        super.onCreate()
        Store.init(this)
        Engine.init(this)
    }
}
