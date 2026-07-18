package com.jockiller.o2fa

import android.Manifest
import android.app.Activity
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import android.provider.Settings
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import androidx.annotation.Keep
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import android.view.autofill.AutofillManager
import android.net.Uri
import java.io.File
import java.nio.charset.StandardCharsets
import java.security.KeyStore
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

@Keep
object O2faSecureStore {
  private const val DOWNLOAD_PERMISSION_REQUEST = 0x02FA
  private const val KEYSTORE = "AndroidKeyStore"
  private const val KEY_ALIAS = "com.jockiller.o2fa.biometric.v1"
  private const val PREFERENCES = "o2fa-biometric-secret"
  private const val IV_KEY = "iv"
  private const val CIPHERTEXT_KEY = "ciphertext"
  @Volatile private var downloadPermissionLatch: CountDownLatch? = null
  @Volatile private var downloadPermissionGranted = false

  private fun key(): SecretKey {
    val keyStore = KeyStore.getInstance(KEYSTORE).apply { load(null) }
    (keyStore.getKey(KEY_ALIAS, null) as? SecretKey)?.let { return it }

    val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, KEYSTORE)
    val specification = KeyGenParameterSpec.Builder(
      KEY_ALIAS,
      KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT,
    )
      .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
      .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
      .setUserAuthenticationRequired(true)
      .setUserAuthenticationValidityDurationSeconds(30)
      .setInvalidatedByBiometricEnrollment(true)
      .build()
    generator.init(specification)
    return generator.generateKey()
  }

  @JvmStatic
  fun store(context: Context, value: String) {
    val cipher = Cipher.getInstance("AES/GCM/NoPadding")
    cipher.init(Cipher.ENCRYPT_MODE, key())
    val ciphertext = cipher.doFinal(value.toByteArray(StandardCharsets.UTF_8))
    context.getSharedPreferences(PREFERENCES, Context.MODE_PRIVATE).edit()
      .putString(IV_KEY, Base64.encodeToString(cipher.iv, Base64.NO_WRAP))
      .putString(CIPHERTEXT_KEY, Base64.encodeToString(ciphertext, Base64.NO_WRAP))
      .commit()
  }

  @JvmStatic
  fun retrieve(context: Context): String? {
    val preferences = context.getSharedPreferences(PREFERENCES, Context.MODE_PRIVATE)
    val encodedIv = preferences.getString(IV_KEY, null) ?: return null
    val encodedCiphertext = preferences.getString(CIPHERTEXT_KEY, null) ?: return null
    val cipher = Cipher.getInstance("AES/GCM/NoPadding")
    cipher.init(
      Cipher.DECRYPT_MODE,
      key(),
      GCMParameterSpec(128, Base64.decode(encodedIv, Base64.NO_WRAP)),
    )
    val plaintext = cipher.doFinal(Base64.decode(encodedCiphertext, Base64.NO_WRAP))
    return String(plaintext, StandardCharsets.UTF_8)
  }

  @JvmStatic
  fun remove(context: Context) {
    context.getSharedPreferences(PREFERENCES, Context.MODE_PRIVATE).edit().clear().commit()
    KeyStore.getInstance(KEYSTORE).apply { load(null) }.deleteEntry(KEY_ALIAS)
  }

  @JvmStatic
  fun syncAutofill(
    context: Context,
    accountsJson: String,
    masterPassword: String?,
    lockMode: String,
    biometricEnabled: Boolean,
    language: String,
  ) {
    O2faAutofillStore.sync(context, accountsJson, masterPassword, lockMode, biometricEnabled, language)
  }

  @JvmStatic
  fun lockAutofill(context: Context) {
    O2faAutofillStore.lock(context)
  }

  @JvmStatic
  fun autofillStatus(context: Context): String {
    val manager = context.getSystemService(AutofillManager::class.java)
    if (manager == null || !manager.isAutofillSupported) return "unsupported"
    return if (manager.hasEnabledAutofillServices()) "enabled" else "available"
  }

  @JvmStatic
  fun openAutofillSettings(context: Context) {
    val intent = Intent(Settings.ACTION_REQUEST_SET_AUTOFILL_SERVICE).apply {
      data = Uri.parse("package:${context.packageName}")
      addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    }
    context.startActivity(intent)
  }

  @JvmStatic
  fun pendingAutofill(context: Context): String? = O2faAutofillBridge.pending(context)

  @JvmStatic
  fun completeAutofill(context: Context, requestId: String, accountId: String, associate: Boolean) {
    O2faAutofillBridge.complete(context, requestId, accountId, associate)
  }

  @JvmStatic
  fun cancelAutofill(context: Context, requestId: String) {
    O2faAutofillBridge.cancel(context, requestId)
  }

  @JvmStatic
  fun saveDownload(context: Context, fileName: String, contents: String): String? {
    require(fileName.isNotBlank() && !fileName.contains('/') && !fileName.contains('\\'))
    val bytes = contents.toByteArray(StandardCharsets.UTF_8)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      val values = ContentValues().apply {
        put(MediaStore.MediaColumns.DISPLAY_NAME, fileName)
        put(MediaStore.MediaColumns.MIME_TYPE, "application/json")
        put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS)
        put(MediaStore.MediaColumns.IS_PENDING, 1)
      }
      val resolver = context.contentResolver
      val uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values) ?: return null
      try {
        val output = resolver.openOutputStream(uri, "w") ?: error("Unable to open the Downloads output stream")
        output.use { it.write(bytes) }
        values.clear()
        values.put(MediaStore.MediaColumns.IS_PENDING, 0)
        resolver.update(uri, values, null, null)
        return uri.toString()
      } catch (error: Exception) {
        resolver.delete(uri, null, null)
        throw error
      }
    }

    if (!ensureLegacyDownloadPermission(context)) return null
    val downloads = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS)
    if (!downloads.exists() && !downloads.mkdirs()) return null
    val target = File(downloads, fileName)
    target.writeBytes(bytes)
    return target.absolutePath
  }

  private fun ensureLegacyDownloadPermission(context: Context): Boolean {
    if (ContextCompat.checkSelfPermission(context, Manifest.permission.WRITE_EXTERNAL_STORAGE) == PackageManager.PERMISSION_GRANTED) return true
    val activity = context as? Activity ?: return false
    val latch = CountDownLatch(1)
    downloadPermissionGranted = false
    downloadPermissionLatch = latch
    activity.runOnUiThread {
      ActivityCompat.requestPermissions(activity, arrayOf(Manifest.permission.WRITE_EXTERNAL_STORAGE), DOWNLOAD_PERMISSION_REQUEST)
    }
    latch.await(60, TimeUnit.SECONDS)
    downloadPermissionLatch = null
    return downloadPermissionGranted
  }

  fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
    if (requestCode != DOWNLOAD_PERMISSION_REQUEST) return
    downloadPermissionGranted = permissions.indices.any {
      permissions[it] == Manifest.permission.WRITE_EXTERNAL_STORAGE && grantResults.getOrNull(it) == PackageManager.PERMISSION_GRANTED
    }
    downloadPermissionLatch?.countDown()
  }
}
