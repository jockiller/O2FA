package com.jockiller.o2fa

import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.content.Context
import android.content.Intent
import androidx.activity.enableEdgeToEdge

class MainActivity : TauriActivity() {
  private var finishingUnlockOnly = false
  private var autofillRequestId: String? = null
  private val handler = Handler(Looper.getMainLooper())
  private val unlockOnlyPoll = object : Runnable {
    override fun run() {
      if (O2faAutofillStore.isUnlocked(this@MainActivity)) {
        if (!finishingUnlockOnly) {
          finishingUnlockOnly = true
          // Keep the Tauri/WebView and the Autofill service process alive. Moving
          // this task behind the requesting app also preserves the unlocked session.
          moveTaskToBack(true)
        }
      } else {
        handler.postDelayed(this, 250)
      }
    }
  }
  private val autofillReturnPoll = object : Runnable {
    override fun run() {
      val requestId = autofillRequestId
      if (requestId != null && O2faAutofillBridge.shouldReturnToSource(this@MainActivity, requestId)) {
        O2faAutofillBridge.clearReturnToSource(this@MainActivity, requestId)
        handler.postDelayed({ moveTaskToBack(true) }, 350)
        autofillRequestId = null
      } else if (requestId != null) {
        handler.postDelayed(this, 250)
      }
    }
  }
  companion object {
    @JvmStatic
    private external fun initializeO2faSecureStore(context: Context)
  }

  override fun onCreate(savedInstanceState: Bundle?) {
    enableEdgeToEdge()
    super.onCreate(savedInstanceState)
    initializeO2faSecureStore(this)
    val newMainSession = O2faAutofillStore.mainProcessStarted(this)
    logAutofillIntent(intent)
    autofillRequestId = intent.getStringExtra(O2faAutofillAuthActivity.EXTRA_REQUEST_ID)
    if (autofillRequestId != null) handler.post(autofillReturnPoll)
    if (newMainSession && O2faAutofillStore.lockMode(this) != "never") {
      O2faAutofillStore.resetSession(this)
    }
    if (intent.getBooleanExtra(O2faAutofillAuthActivity.EXTRA_UNLOCK_ONLY, false)) {
      handler.post(unlockOnlyPoll)
    }
  }

  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    setIntent(intent)
    logAutofillIntent(intent)
    autofillRequestId = intent.getStringExtra(O2faAutofillAuthActivity.EXTRA_REQUEST_ID)
    handler.removeCallbacks(autofillReturnPoll)
    if (autofillRequestId != null) handler.post(autofillReturnPoll)
    handler.removeCallbacks(unlockOnlyPoll)
    if (intent.getBooleanExtra(O2faAutofillAuthActivity.EXTRA_UNLOCK_ONLY, false)) {
      handler.post(unlockOnlyPoll)
    }
  }

  override fun onDestroy() {
    handler.removeCallbacksAndMessages(null)
    if (!isChangingConfigurations) O2faAutofillStore.mainProcessStopped(this)
    super.onDestroy()
  }

  private fun logAutofillIntent(intent: Intent?) {
    intent?.getStringExtra(O2faAutofillAuthActivity.EXTRA_REQUEST_ID)?.let {
      android.util.Log.d("O2FA Autofill", "MainActivity received pending request=$it")
    }
  }

  override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
    super.onRequestPermissionsResult(requestCode, permissions, grantResults)
    O2faSecureStore.onRequestPermissionsResult(requestCode, permissions, grantResults)
  }
}
