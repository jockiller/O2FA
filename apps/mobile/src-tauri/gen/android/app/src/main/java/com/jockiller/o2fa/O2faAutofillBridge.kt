package com.jockiller.o2fa

import android.content.Context
import android.os.Parcel
import android.util.Base64
import android.view.autofill.AutofillId
import org.json.JSONObject
import java.util.UUID

object O2faAutofillBridge {
  private const val PREFERENCES = "o2fa-autofill-bridge-v1"
  private const val PENDING = "pending"
  private const val COMPLETION_PREFIX = "completion."
  private const val CANCELLATION_PREFIX = "cancellation."
  private const val RETURN_PREFIX = "return."

  private fun preferences(context: Context) = context.getSharedPreferences(
    PREFERENCES,
    Context.MODE_PRIVATE or Context.MODE_MULTI_PROCESS,
  )

  fun createPending(context: Context, fields: O2faAutofillFields): String {
    val requestId = UUID.randomUUID().toString()
    val value = JSONObject().apply {
      put("requestId", requestId)
      put("usernameId", encodeId(fields.username))
      put("passwordId", encodeId(fields.password))
      put("webDomain", fields.webDomain ?: "")
      put("packageName", fields.packageName)
      put("createdAt", System.currentTimeMillis())
    }
    preferences(context).edit().putString(PENDING, value.toString()).commit()
    return requestId
  }

  fun pending(context: Context): String? = preferences(context).getString(PENDING, null)

  fun complete(context: Context, requestId: String, accountId: String, associate: Boolean) {
    val value = JSONObject().apply {
      put("requestId", requestId)
      put("accountId", accountId)
      put("associate", associate)
    }
    preferences(context).edit()
      .putString(COMPLETION_PREFIX + requestId, value.toString())
      .remove(CANCELLATION_PREFIX + requestId)
      .putBoolean(RETURN_PREFIX + requestId, true)
      .commit()
  }

  fun cancel(context: Context, requestId: String) {
    preferences(context).edit()
      .remove(PENDING)
      .remove(COMPLETION_PREFIX + requestId)
      .putBoolean(CANCELLATION_PREFIX + requestId, true)
      .putBoolean(RETURN_PREFIX + requestId, true)
      .commit()
  }

  fun completion(context: Context, requestId: String): JSONObject? =
    preferences(context).getString(COMPLETION_PREFIX + requestId, null)?.let(::JSONObject)

  fun clear(context: Context, requestId: String) {
    preferences(context).edit()
      .remove(PENDING)
      .remove(COMPLETION_PREFIX + requestId)
      .remove(CANCELLATION_PREFIX + requestId)
      .remove(RETURN_PREFIX + requestId)
      .commit()
  }

  fun clearCompletion(context: Context, requestId: String) {
    preferences(context).edit()
      .remove(PENDING)
      .remove(COMPLETION_PREFIX + requestId)
      .remove(CANCELLATION_PREFIX + requestId)
      .commit()
  }

  fun isCancelled(context: Context, requestId: String): Boolean =
    preferences(context).getBoolean(CANCELLATION_PREFIX + requestId, false)

  fun clearCancellation(context: Context, requestId: String) {
    preferences(context).edit()
      .remove(PENDING)
      .remove(COMPLETION_PREFIX + requestId)
      .remove(CANCELLATION_PREFIX + requestId)
      .commit()
  }

  fun shouldReturnToSource(context: Context, requestId: String): Boolean =
    preferences(context).getBoolean(RETURN_PREFIX + requestId, false)

  fun clearReturnToSource(context: Context, requestId: String) {
    preferences(context).edit().remove(RETURN_PREFIX + requestId).commit()
  }

  private fun encodeId(id: AutofillId?): String? {
    if (id == null) return null
    val parcel = Parcel.obtain()
    return try {
      id.writeToParcel(parcel, 0)
      Base64.encodeToString(parcel.marshall(), Base64.NO_WRAP)
    } finally {
      parcel.recycle()
    }
  }

  fun decodeId(value: String?): AutofillId? {
    if (value.isNullOrBlank()) return null
    val bytes = Base64.decode(value, Base64.NO_WRAP)
    val parcel = Parcel.obtain()
    return try {
      parcel.unmarshall(bytes, 0, bytes.size)
      parcel.setDataPosition(0)
      AutofillId.CREATOR.createFromParcel(parcel)
    } finally {
      parcel.recycle()
    }
  }
}
