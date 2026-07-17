package com.jockiller.o2fa

import android.os.Bundle
import android.content.Context
import androidx.activity.enableEdgeToEdge

class MainActivity : TauriActivity() {
  companion object {
    @JvmStatic
    private external fun initializeO2faSecureStore(context: Context)
  }

  override fun onCreate(savedInstanceState: Bundle?) {
    enableEdgeToEdge()
    super.onCreate(savedInstanceState)
    initializeO2faSecureStore(this)
  }

  override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
    super.onRequestPermissionsResult(requestCode, permissions, grantResults)
    O2faSecureStore.onRequestPermissionsResult(requestCode, permissions, grantResults)
  }
}
