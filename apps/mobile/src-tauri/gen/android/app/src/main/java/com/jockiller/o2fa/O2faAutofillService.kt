package com.jockiller.o2fa

import android.app.PendingIntent
import android.app.assist.AssistStructure
import android.content.Intent
import android.os.CancellationSignal
import android.text.InputType
import android.service.autofill.AutofillService
import android.service.autofill.Dataset
import android.service.autofill.FillCallback
import android.service.autofill.FillContext
import android.service.autofill.FillRequest
import android.service.autofill.FillResponse
import android.service.autofill.SaveCallback
import android.service.autofill.SaveRequest
import android.view.View
import android.view.autofill.AutofillId
import android.view.autofill.AutofillValue
import android.widget.RemoteViews

data class O2faAutofillFields(
  val username: AutofillId?,
  val password: AutofillId?,
  val webDomain: String?,
  val packageName: String,
) {
  fun ids(): Array<AutofillId> = listOfNotNull(username, password).toTypedArray()
}

class O2faAutofillService : AutofillService() {
  companion object {
    private const val BUILD_MARKER = "cache-v3"

    fun buildResponse(
      context: android.content.Context,
      fields: O2faAutofillFields,
      credentials: List<O2faAutofillCredential>,
      includeManualPicker: Boolean = true,
    ): FillResponse? {
      val builder = FillResponse.Builder()
      var count = 0
      credentials.forEach { credential ->
        buildDataset(context, fields, credential)?.let { dataset ->
          builder.addDataset(dataset)
          count += 1
        }
      }
      if (includeManualPicker) {
        val copy = O2faAutofillStore.copy(context)
        val pickerPresentation = presentation(context, copy.chooseOtherAccount, targetLabel(fields))
        val picker = Dataset.Builder(pickerPresentation)
          .setAuthentication(authenticationIntent(context, fields, true, true).intentSender)
        fields.ids().forEach {
          picker.setValue(it, AutofillValue.forText(""), pickerPresentation)
        }
        builder.addDataset(picker.build())
        count += 1
      }
      return if (count > 0) builder.build() else null
    }

    fun buildDataset(
      context: android.content.Context,
      fields: O2faAutofillFields,
      credential: O2faAutofillCredential,
    ): Dataset? {
      val itemPresentation = presentation(
        context,
        credential.service.ifBlank { "O2FA" },
        credential.username.ifBlank { targetLabel(fields) },
      )
      val dataset = Dataset.Builder(itemPresentation)
      var hasValue = false
      if (fields.username != null && credential.username.isNotEmpty()) {
        dataset.setValue(fields.username, AutofillValue.forText(credential.username), itemPresentation)
        hasValue = true
      }
      if (fields.password != null && credential.password.isNotEmpty()) {
        dataset.setValue(fields.password, AutofillValue.forText(credential.password), itemPresentation)
        hasValue = true
      }
      return if (hasValue) dataset.build() else null
    }

    private fun authenticationIntent(
      context: android.content.Context,
      fields: O2faAutofillFields,
      pickAll: Boolean,
      returnDataset: Boolean,
    ): PendingIntent {
      val intent = Intent(context, O2faAutofillAuthActivity::class.java).apply {
        putExtra(O2faAutofillAuthActivity.EXTRA_USERNAME_ID, fields.username)
        putExtra(O2faAutofillAuthActivity.EXTRA_PASSWORD_ID, fields.password)
        putExtra(O2faAutofillAuthActivity.EXTRA_WEB_DOMAIN, fields.webDomain)
        putExtra(O2faAutofillAuthActivity.EXTRA_PACKAGE_NAME, fields.packageName)
        putExtra(O2faAutofillAuthActivity.EXTRA_PICK_ALL, pickAll)
        putExtra(O2faAutofillAuthActivity.EXTRA_RETURN_DATASET, returnDataset)
      }
      return PendingIntent.getActivity(
        context,
        fields.hashCode() * 31 + if (pickAll) 1 else 0,
        intent,
        PendingIntent.FLAG_CANCEL_CURRENT or PendingIntent.FLAG_IMMUTABLE,
      )
    }

    fun matchingCredentials(
      context: android.content.Context,
      fields: O2faAutofillFields,
    ): List<O2faAutofillCredential> {
      val target = fields.webDomain?.lowercase() ?: run {
        val label = try {
          val application = context.packageManager.getApplicationInfo(fields.packageName, 0)
          context.packageManager.getApplicationLabel(application).toString()
        } catch (_: Exception) {
          ""
        }
        "${fields.packageName} $label".lowercase()
      }
      return O2faAutofillStore.credentials(context)
        .map { it to matchScore(it, target, fields.webDomain != null) }
        .filter { (_, score) -> score > 0 }
        .sortedWith(compareByDescending<Pair<O2faAutofillCredential, Int>> { it.second }.thenBy { it.first.service.lowercase() })
        .map { it.first }
    }

    private fun matchScore(credential: O2faAutofillCredential, target: String, isWebDomain: Boolean): Int {
      val rules = credential.keywords.flatMap { keyword ->
        keyword.lowercase().split(',', '\n').map(String::trim).filter(String::isNotEmpty)
      }
      if (rules.isNotEmpty()) {
        return if (rules.any { rule ->
            rule.split(Regex("\\s+")).filter { it.length >= 2 }.all(target::contains)
          }) 100 else 0
      }
      val searchable = "${credential.service} ${credential.username} ${credential.notes}".lowercase()
      val ignored = setOf("www", "com", "net", "org", "io", "app", "dev", "co", "cn")
      val terms = target.split('.', '-', '_').filter { it.length >= 2 && it !in ignored }
      val score = terms.count(searchable::contains) * 20
      return if (isWebDomain) score else score.coerceAtMost(20)
    }

    private fun targetLabel(fields: O2faAutofillFields): String = fields.webDomain ?: fields.packageName

    private fun presentation(context: android.content.Context, title: String, subtitle: String): RemoteViews =
      RemoteViews(context.packageName, R.layout.autofill_dataset).apply {
        setTextViewText(R.id.autofill_title, title)
        setTextViewText(R.id.autofill_subtitle, subtitle)
      }
  }

  override fun onConnected() {
    super.onConnected()
    android.util.Log.d("O2FA Autofill", "Service connected")
  }

  override fun onDisconnected() {
    android.util.Log.d("O2FA Autofill", "Service disconnected")
    super.onDisconnected()
  }

  override fun onTaskRemoved(rootIntent: Intent?) {
    if (O2faAutofillStore.lockMode(this) != "never") O2faAutofillStore.lock(this)
    super.onTaskRemoved(rootIntent)
  }

  override fun onFillRequest(
    request: FillRequest,
    cancellationSignal: CancellationSignal,
    callback: FillCallback,
  ) {
    try {
      cancellationSignal.setOnCancelListener {
        android.util.Log.d("O2FA Autofill", "Fill request cancelled by system")
      }
      android.util.Log.d(
        "O2FA Autofill",
        "Fill request received flags=${request.flags} contexts=${request.fillContexts.size}",
      )
      val context = request.fillContexts.lastOrNull() ?: run {
        android.util.Log.d("O2FA Autofill", "Fill request ignored: no fill context")
        return callback.onSuccess(null)
      }
      val fields = inspect(context) ?: run {
        android.util.Log.d("O2FA Autofill", "Fill request ignored: no credential fields")
        return callback.onSuccess(null)
      }
      if (fields.packageName == packageName) {
        android.util.Log.d("O2FA Autofill", "Fill request ignored: O2FA package")
        return callback.onSuccess(null)
      }
      val unlocked = O2faAutofillStore.isUnlocked(this)
      val credentials = if (unlocked) matchingCredentials(this, fields) else emptyList()
      android.util.Log.d(
        "O2FA Autofill",
        "build=$BUILD_MARKER package=${fields.packageName} username=${fields.username != null} " +
          "password=${fields.password != null} matches=${credentials.size} unlocked=$unlocked",
      )
      if (credentials.isNotEmpty() && unlocked) {
        callback.onSuccess(buildResponse(this, fields, credentials))
      } else {
        callback.onSuccess(authenticationResponse(fields))
      }
    } catch (error: Exception) {
      android.util.Log.e("O2FA Autofill", "Unable to build fill response", error)
      callback.onFailure("O2FA could not read the encrypted credential cache")
    }
  }

  override fun onSaveRequest(request: SaveRequest, callback: SaveCallback) {
    callback.onSuccess()
  }

  private fun authenticationResponse(fields: O2faAutofillFields): FillResponse {
    val copy = O2faAutofillStore.copy(this)
    val response = FillResponse.Builder()
    if (!O2faAutofillStore.isUnlocked(this)) {
      val unlockPresentation = presentation(this, copy.unlock, targetLabel(fields))
      val unlockDataset = Dataset.Builder(unlockPresentation)
        .setAuthentication(authenticationIntent(this, fields, false, true).intentSender)
      fields.ids().forEach {
        unlockDataset.setValue(it, AutofillValue.forText(""), unlockPresentation)
      }
      response.addDataset(unlockDataset.build())
      return response.build()
    }
    val pickerPresentation = presentation(this, copy.chooseOtherAccount, targetLabel(fields))
    val pickerDataset = Dataset.Builder(pickerPresentation)
      .setAuthentication(authenticationIntent(this, fields, true, true).intentSender)
    fields.ids().forEach {
      pickerDataset.setValue(it, AutofillValue.forText(""), pickerPresentation)
    }
    return response.addDataset(pickerDataset.build()).build()
  }

  private fun inspect(context: FillContext): O2faAutofillFields? {
    val structure = context.structure
    val packageName = structure.activityComponent?.packageName ?: return null
    var username: AutofillId? = null
    var password: AutofillId? = null
    var webDomain: String? = null
    var usernameScore = 0
    var passwordScore = 0
    var traversalOrder = 0
    var passwordOrder = Int.MAX_VALUE
    val genericTextFields = mutableListOf<Triple<AutofillId, Int, Boolean>>()

    fun visit(node: AssistStructure.ViewNode) {
      node.webDomain?.takeIf(String::isNotBlank)?.let { webDomain = it.lowercase() }
      val id = node.autofillId
      if (id != null && node.autofillType == View.AUTOFILL_TYPE_TEXT) {
        val order = traversalOrder++
        val hints = node.autofillHints?.joinToString(" ").orEmpty().lowercase()
        val metadata = listOfNotNull(node.idEntry, node.hint, node.text?.toString(), node.contentDescription?.toString())
          .joinToString(" ").lowercase()
        val isSearchLike = Regex("search|query|keyword|url|address|location|搜索|查询|关键词|网址|地址")
          .containsMatchIn(metadata)
        val inputType = node.inputType
        val inputClass = inputType and InputType.TYPE_MASK_CLASS
        val inputVariation = inputType and InputType.TYPE_MASK_VARIATION
        val isPasswordType = (
          inputClass == InputType.TYPE_CLASS_TEXT && inputVariation in setOf(
            InputType.TYPE_TEXT_VARIATION_PASSWORD,
            InputType.TYPE_TEXT_VARIATION_VISIBLE_PASSWORD,
            InputType.TYPE_TEXT_VARIATION_WEB_PASSWORD,
          )
        ) || (
          inputClass == InputType.TYPE_CLASS_NUMBER && inputVariation == InputType.TYPE_NUMBER_VARIATION_PASSWORD
        ) ||
          hints.contains("password") || metadata.contains("password") || metadata.contains("密码")
        val nextPasswordScore = when {
          hints.contains("currentpassword") || hints.contains("password") -> 100
          isPasswordType -> 80
          else -> 0
        }
        if (nextPasswordScore > passwordScore) {
          password = id
          passwordOrder = order
          passwordScore = nextPasswordScore
        }
        val nextUsernameScore = when {
          hints.contains("username") -> 100
          hints.contains("email") -> 90
          Regex("user|email|login|account|账号|邮箱").containsMatchIn(metadata) -> 60
          else -> 0
        }
        if (!isPasswordType && !isSearchLike && nextUsernameScore > usernameScore) {
          username = id
          usernameScore = nextUsernameScore
        }
        if (!isPasswordType && !isSearchLike && node.isEnabled && node.visibility == View.VISIBLE) {
          genericTextFields.add(Triple(id, order, node.isFocused || id == context.focusedId))
        }
      }
      for (index in 0 until node.childCount) visit(node.getChildAt(index))
    }

    for (index in 0 until structure.windowNodeCount) visit(structure.getWindowNodeAt(index).rootViewNode)
    if (username == null) {
      // A generic text field is only a username candidate when it belongs to
      // a form that also contains a password field. This avoids offering O2FA
      // in unrelated search boxes and other single-field inputs.
      if (password != null) {
        username = genericTextFields.firstOrNull { it.third }?.first
          ?: genericTextFields.filter { it.second < passwordOrder }.maxByOrNull { it.second }?.first
      }
    }
    return if (username != null || password != null) O2faAutofillFields(username, password, webDomain, packageName) else null
  }

}
