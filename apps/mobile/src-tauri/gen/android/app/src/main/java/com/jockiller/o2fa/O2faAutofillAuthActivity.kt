package com.jockiller.o2fa

import android.app.Activity
import android.content.Intent
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.autofill.AutofillManager
import org.json.JSONObject

/** Invisible bridge. All authentication and account selection are handled by the main app. */
class O2faAutofillAuthActivity : Activity() {
  companion object {
    const val EXTRA_USERNAME_ID = "o2fa.usernameId"
    const val EXTRA_PASSWORD_ID = "o2fa.passwordId"
    const val EXTRA_WEB_DOMAIN = "o2fa.webDomain"
    const val EXTRA_PACKAGE_NAME = "o2fa.packageName"
    const val EXTRA_PICK_ALL = "o2fa.pickAll"
    const val EXTRA_RETURN_DATASET = "o2fa.returnDataset"
    const val EXTRA_REQUEST_ID = "o2fa.requestId"
    const val EXTRA_UNLOCK_ONLY = "o2fa.unlockOnly"
  }

  private val handler = Handler(Looper.getMainLooper())
  private var requestId = ""
  private var pickAll = false
  private var requestStartedAt = 0L
  private lateinit var fields: O2faAutofillFields
  private val poll = object : Runnable {
    override fun run() {
      if (System.currentTimeMillis() - requestStartedAt > 5 * 60 * 1000) {
        O2faAutofillBridge.clear(this@O2faAutofillAuthActivity, requestId)
        setResult(Activity.RESULT_CANCELED)
        finish()
        return
      }
      if (O2faAutofillBridge.isCancelled(this@O2faAutofillAuthActivity, requestId)) {
        // Preserve the return-to-source flag until MainActivity has moved its task away.
        O2faAutofillBridge.clearCancellation(this@O2faAutofillAuthActivity, requestId)
        setResult(Activity.RESULT_CANCELED)
        finish()
        return
      }
      val completion = O2faAutofillBridge.completion(this@O2faAutofillAuthActivity, requestId)
      if (completion != null) {
        returnCompletion(completion)
      } else {
        handler.postDelayed(this, 250)
      }
    }
  }

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    fields = O2faAutofillFields(
      username = intent.parcelable(EXTRA_USERNAME_ID),
      password = intent.parcelable(EXTRA_PASSWORD_ID),
      webDomain = intent.getStringExtra(EXTRA_WEB_DOMAIN),
      packageName = intent.getStringExtra(EXTRA_PACKAGE_NAME).orEmpty(),
    )
    if (fields.ids().isEmpty() || fields.packageName.isEmpty()) return finish()
    pickAll = intent.getBooleanExtra(EXTRA_PICK_ALL, false)
    if (!pickAll) {
      // Unlock authentication is intentionally separate from filling. Open the
      // normal app so its unlock flow can run, then cancel this Autofill turn.
      startActivity(Intent(this, MainActivity::class.java).apply {
        putExtra(EXTRA_UNLOCK_ONLY, true)
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_MULTIPLE_TASK)
      })
      setResult(Activity.RESULT_CANCELED)
      finish()
      return
    }
    requestId = O2faAutofillBridge.createPending(this, fields)
    requestStartedAt = System.currentTimeMillis()
    startActivity(Intent(this, MainActivity::class.java).apply {
      putExtra(EXTRA_REQUEST_ID, requestId)
      addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP)
    })
    handler.post(poll)
  }

  override fun onDestroy() {
    handler.removeCallbacksAndMessages(null)
    super.onDestroy()
  }

  private fun returnCompletion(completion: JSONObject) {
    val accountId = completion.optString("accountId")
    val credential = O2faAutofillStore.credentials(this).firstOrNull { it.id == accountId }
    val response = credential?.let {
      O2faAutofillService.buildResponse(this, fields, listOf(it), includeManualPicker = true)
    }
    O2faAutofillBridge.clearCompletion(this, requestId)
    if (response == null) {
      setResult(Activity.RESULT_CANCELED)
    } else {
      setResult(
        Activity.RESULT_OK,
        Intent().putExtra(AutofillManager.EXTRA_AUTHENTICATION_RESULT, response),
      )
    }
    finish()
  }

  @Suppress("DEPRECATION")
  private inline fun <reified T : android.os.Parcelable> Intent.parcelable(name: String): T? =
    if (android.os.Build.VERSION.SDK_INT >= 33) getParcelableExtra(name, T::class.java) else getParcelableExtra(name) as? T
}
