package com.jockiller.o2fa

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import org.json.JSONArray
import java.io.File
import java.io.RandomAccessFile
import java.nio.channels.FileLock
import java.nio.channels.OverlappingFileLockException
import java.nio.charset.StandardCharsets
import java.security.KeyStore
import java.security.MessageDigest
import java.security.SecureRandom
import java.util.Locale
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.PBEKeySpec

data class O2faAutofillCredential(
  val id: String,
  val service: String,
  val username: String,
  val password: String,
  val keywords: List<String>,
  val notes: String,
)

data class O2faAutofillCopy(
  val unlock: String,
  val masterPassword: String,
  val unlockAndFill: String,
  val incorrectPassword: String,
  val useBiometrics: String,
  val useMasterPassword: String,
  val chooseAccount: String,
  val chooseOtherAccount: String,
  val searchAccounts: String,
  val noAccounts: String,
)

object O2faAutofillStore {
  private const val KEYSTORE = "AndroidKeyStore"
  private const val PREFERENCES = "o2fa-autofill-v1"
  private const val CREDENTIAL_IV = "credential_iv"
  private const val CREDENTIAL_PAYLOAD = "credential_payload"
  private const val PASSWORD_SALT = "password_salt"
  private const val PASSWORD_VERIFIER = "password_verifier"
  private const val LOCK_MODE = "lock_mode"
  private const val BIOMETRIC_ENABLED = "biometric_enabled"
  private const val LANGUAGE = "language"
  private const val MANUALLY_LOCKED = "manually_locked"
  private const val SESSION_UNLOCKED = "session_unlocked"
  private const val SESSION_FILE = "o2fa-autofill-session-v1"
  private const val MAIN_PROCESS_LOCK_FILE = "o2fa-main-process.lock"
  private const val ITERATIONS = 600_000
  private const val KEY_LENGTH = 256
  @Volatile private var sessionUnlocked = false
  private val credentialCacheLock = Any()
  @Volatile private var cachedCredentialPayload: String? = null
  @Volatile private var cachedCredentials: List<O2faAutofillCredential>? = null
  private var mainProcessLockHandle: RandomAccessFile? = null
  private var mainProcessLock: FileLock? = null

  private fun keyAlias(context: Context) = "${context.packageName}.autofill.v1"

  // The Autofill service runs in a separate process from the Tauri activity.
  // Force SharedPreferences to reload so account edits made by the main
  // process are visible to the service process on the next request.
  private fun preferences(context: Context) =
    context.getSharedPreferences(PREFERENCES, Context.MODE_PRIVATE or Context.MODE_MULTI_PROCESS)

  private fun key(context: Context): SecretKey {
    val keyStore = KeyStore.getInstance(KEYSTORE).apply { load(null) }
    (keyStore.getKey(keyAlias(context), null) as? SecretKey)?.let { return it }
    val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, KEYSTORE)
    generator.init(
      KeyGenParameterSpec.Builder(
        keyAlias(context),
        KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT,
      )
        .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
        .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
        .build(),
    )
    return generator.generateKey()
  }

  fun sync(
    context: Context,
    accountsJson: String,
    masterPassword: String?,
    lockMode: String,
    biometricEnabled: Boolean,
    language: String,
  ) {
    clearCredentialCache()
    val cipher = Cipher.getInstance("AES/GCM/NoPadding")
    cipher.init(Cipher.ENCRYPT_MODE, key(context))
    val ciphertext = cipher.doFinal(accountsJson.toByteArray(StandardCharsets.UTF_8))
    val preferences = preferences(context)
    val editor = preferences.edit()
      .putString(CREDENTIAL_IV, Base64.encodeToString(cipher.iv, Base64.NO_WRAP))
      .putString(CREDENTIAL_PAYLOAD, Base64.encodeToString(ciphertext, Base64.NO_WRAP))
      .putString(LOCK_MODE, if (lockMode == "never") "never" else "app-restart")
      .putBoolean(BIOMETRIC_ENABLED, biometricEnabled)
      .putString(LANGUAGE, language)
      .putBoolean(MANUALLY_LOCKED, false)
      .putBoolean(SESSION_UNLOCKED, true)

    if (!masterPassword.isNullOrEmpty()) {
      val salt = ByteArray(16).also(SecureRandom()::nextBytes)
      editor
        .putString(PASSWORD_SALT, Base64.encodeToString(salt, Base64.NO_WRAP))
        .putString(PASSWORD_VERIFIER, Base64.encodeToString(passwordVerifier(masterPassword, salt), Base64.NO_WRAP))
    }
    editor.commit()
    writeSession(context, unlocked = true)
    val payloadText = Base64.encodeToString(ciphertext, Base64.NO_WRAP)
    synchronized(credentialCacheLock) {
      cachedCredentialPayload = payloadText
      cachedCredentials = parseCredentials(accountsJson)
      android.util.Log.d("O2FA Autofill", "Credential cache synchronized count=${cachedCredentials?.size ?: 0}")
    }
    sessionUnlocked = true
  }

  fun lock(context: Context) {
    sessionUnlocked = false
    clearCredentialCache()
    writeSession(context, unlocked = false)
    preferences(context).edit().putBoolean(MANUALLY_LOCKED, true).putBoolean(SESSION_UNLOCKED, false).commit()
  }

  fun isUnlocked(context: Context): Boolean {
    if (lockMode(context) != "never" && !isMainProcessRunning(context)) {
      resetSession(context)
      return false
    }
    val manuallyLocked = preferences(context).getBoolean(MANUALLY_LOCKED, false)
    readSession(context)?.let { session ->
      if (session) return true
      if (manuallyLocked || lockMode(context) != "never") return false
    }
    val persistedSession = preferences(context).getBoolean(SESSION_UNLOCKED, false)
    return !manuallyLocked && (lockMode(context) == "never" || sessionUnlocked || persistedSession)
  }

  fun resetSession(context: Context) {
    sessionUnlocked = false
    writeSession(context, unlocked = false)
    preferences(context).edit().putBoolean(SESSION_UNLOCKED, false).apply()
  }

  @Synchronized
  fun mainProcessStarted(context: Context): Boolean {
    if (mainProcessLock?.isValid == true) return false
    closeMainProcessLock()
    return try {
      val handle = RandomAccessFile(File(context.filesDir, MAIN_PROCESS_LOCK_FILE), "rw")
      val lock = handle.channel.tryLock()
      if (lock == null) {
        handle.close()
        false
      } else {
        mainProcessLockHandle = handle
        mainProcessLock = lock
        true
      }
    } catch (error: Exception) {
      android.util.Log.e("O2FA Autofill", "Unable to mark the main process as running", error)
      false
    }
  }

  @Synchronized
  fun mainProcessStopped(context: Context) {
    if (lockMode(context) != "never") resetSession(context)
    closeMainProcessLock()
  }

  @Synchronized
  private fun closeMainProcessLock() {
    try {
      mainProcessLock?.release()
    } catch (_: Exception) {
      // The operating system already releases the lock when the process dies.
    }
    try {
      mainProcessLockHandle?.close()
    } catch (_: Exception) {
      // Nothing else can be recovered from a failed close.
    }
    mainProcessLock = null
    mainProcessLockHandle = null
  }

  private fun isMainProcessRunning(context: Context): Boolean {
    val handle = try {
      RandomAccessFile(File(context.filesDir, MAIN_PROCESS_LOCK_FILE), "rw")
    } catch (_: Exception) {
      return false
    }
    return try {
      val lock = try {
        handle.channel.tryLock()
      } catch (_: OverlappingFileLockException) {
        return true
      }
      if (lock == null) {
        true
      } else {
        lock.release()
        false
      }
    } catch (_: Exception) {
      false
    } finally {
      try {
        handle.close()
      } catch (_: Exception) {
        // The liveness check has already completed.
      }
    }
  }

  fun lockMode(context: Context): String =
    preferences(context).getString(LOCK_MODE, "app-restart")
      ?: "app-restart"

  fun biometricEnabled(context: Context): Boolean =
    preferences(context).getBoolean(BIOMETRIC_ENABLED, false)

  fun language(context: Context): String =
    preferences(context).getString(LANGUAGE, "auto") ?: "auto"

  fun copy(context: Context): O2faAutofillCopy {
    val configured = language(context)
    val language = if (configured == "auto") Locale.getDefault().language else configured.lowercase()
    return when {
      language.startsWith("zh") -> O2faAutofillCopy("解锁 O2FA", "主密码", "解锁并填充", "主密码错误", "使用生物识别", "使用主密码", "从 O2FA 选择账户", "选择其他 O2FA 账户", "搜索账户", "没有可填充的账户")
      language.startsWith("ja") -> O2faAutofillCopy("O2FA のロックを解除", "マスターパスワード", "解除して入力", "マスターパスワードが正しくありません", "生体認証を使用", "マスターパスワードを使用", "O2FA からアカウントを選択", "別の O2FA アカウントを選択", "アカウントを検索", "入力できるアカウントがありません")
      language.startsWith("ko") -> O2faAutofillCopy("O2FA 잠금 해제", "마스터 비밀번호", "잠금 해제 및 입력", "마스터 비밀번호가 올바르지 않습니다", "생체 인식 사용", "마스터 비밀번호 사용", "O2FA에서 계정 선택", "다른 O2FA 계정 선택", "계정 검색", "입력할 수 있는 계정이 없습니다")
      language.startsWith("ru") -> O2faAutofillCopy("Разблокировать O2FA", "Мастер-пароль", "Разблокировать и заполнить", "Неверный мастер-пароль", "Использовать биометрию", "Использовать мастер-пароль", "Выбрать аккаунт в O2FA", "Выбрать другой аккаунт O2FA", "Поиск аккаунтов", "Нет аккаунтов для заполнения")
      language.startsWith("es") -> O2faAutofillCopy("Desbloquear O2FA", "Contraseña maestra", "Desbloquear y completar", "Contraseña maestra incorrecta", "Usar biometría", "Usar contraseña maestra", "Elegir una cuenta de O2FA", "Elegir otra cuenta de O2FA", "Buscar cuentas", "No hay cuentas disponibles")
      language.startsWith("fr") -> O2faAutofillCopy("Déverrouiller O2FA", "Mot de passe principal", "Déverrouiller et remplir", "Mot de passe principal incorrect", "Utiliser la biométrie", "Utiliser le mot de passe principal", "Choisir un compte O2FA", "Choisir un autre compte O2FA", "Rechercher des comptes", "Aucun compte à remplir")
      language.startsWith("de") -> O2faAutofillCopy("O2FA entsperren", "Master-Passwort", "Entsperren und ausfüllen", "Falsches Master-Passwort", "Biometrie verwenden", "Master-Passwort verwenden", "O2FA-Konto auswählen", "Anderes O2FA-Konto auswählen", "Konten suchen", "Keine ausfüllbaren Konten")
      language.startsWith("pt") -> O2faAutofillCopy("Desbloquear O2FA", "Senha mestra", "Desbloquear e preencher", "Senha mestra incorreta", "Usar biometria", "Usar senha mestra", "Escolher uma conta do O2FA", "Escolher outra conta do O2FA", "Pesquisar contas", "Não há contas para preencher")
      else -> O2faAutofillCopy("Unlock O2FA", "Master password", "Unlock and fill", "Incorrect master password", "Use biometrics", "Use master password", "Choose an account from O2FA", "Choose another O2FA account", "Search accounts", "No accounts are available to fill")
    }
  }

  fun hasPasswordVerifier(context: Context): Boolean {
    val preferences = preferences(context)
    return preferences.contains(PASSWORD_SALT) && preferences.contains(PASSWORD_VERIFIER)
  }

  fun unlockWithPassword(context: Context, password: String): Boolean {
    val preferences = preferences(context)
    val salt = preferences.getString(PASSWORD_SALT, null)?.let { Base64.decode(it, Base64.NO_WRAP) } ?: return false
    val expected = preferences.getString(PASSWORD_VERIFIER, null)?.let { Base64.decode(it, Base64.NO_WRAP) } ?: return false
    val valid = MessageDigest.isEqual(expected, passwordVerifier(password, salt))
    if (valid) markUnlocked(context)
    return valid
  }

  fun unlockAfterBiometric(context: Context) {
    markUnlocked(context)
  }

  private fun markUnlocked(context: Context) {
    sessionUnlocked = true
    writeSession(context, unlocked = true)
    preferences(context).edit().putBoolean(MANUALLY_LOCKED, false).putBoolean(SESSION_UNLOCKED, true).commit()
  }

  private fun sessionFile(context: Context): File = File(context.filesDir, SESSION_FILE)

  private fun writeSession(context: Context, unlocked: Boolean) {
    runCatching {
      val target = sessionFile(context)
      val temporary = File(context.filesDir, "$SESSION_FILE.tmp")
      temporary.writeText(if (unlocked) "unlocked" else "locked", StandardCharsets.UTF_8)
      if (!temporary.renameTo(target)) {
        target.writeText(if (unlocked) "unlocked" else "locked", StandardCharsets.UTF_8)
        temporary.delete()
      }
    }
  }

  private fun readSession(context: Context): Boolean? = runCatching {
    when (sessionFile(context).readText(StandardCharsets.UTF_8).trim()) {
      "unlocked" -> true
      "locked" -> false
      else -> null
    }
  }.getOrNull()

  fun credentials(context: Context): List<O2faAutofillCredential> {
    val preferences = preferences(context)
    val payloadText = preferences.getString(CREDENTIAL_PAYLOAD, null) ?: return emptyList()
    cachedCredentials?.takeIf { cachedCredentialPayload == payloadText }?.let {
      android.util.Log.d("O2FA Autofill", "Credential cache hit count=${it.size}")
      return it
    }
    synchronized(credentialCacheLock) {
      cachedCredentials?.takeIf { cachedCredentialPayload == payloadText }?.let {
        android.util.Log.d("O2FA Autofill", "Credential cache hit count=${it.size}")
        return it
      }
      val iv = preferences.getString(CREDENTIAL_IV, null)?.let { Base64.decode(it, Base64.NO_WRAP) }
        ?: return emptyList()
      val payload = Base64.decode(payloadText, Base64.NO_WRAP)
      val cipher = Cipher.getInstance("AES/GCM/NoPadding")
      cipher.init(Cipher.DECRYPT_MODE, key(context), GCMParameterSpec(128, iv))
      val json = String(cipher.doFinal(payload), StandardCharsets.UTF_8)
      val credentials = parseCredentials(json)
      cachedCredentialPayload = payloadText
      cachedCredentials = credentials
      android.util.Log.d("O2FA Autofill", "Credential cache decrypted count=${credentials.size}")
      return credentials
    }
  }

  private fun clearCredentialCache() {
    synchronized(credentialCacheLock) {
      cachedCredentialPayload = null
      cachedCredentials = null
    }
  }

  private fun parseCredentials(json: String): List<O2faAutofillCredential> {
    val array = JSONArray(json)
    return buildList {
      for (index in 0 until array.length()) {
        val item = array.optJSONObject(index) ?: continue
        val keywordsJson = item.optJSONArray("keywords") ?: JSONArray()
        val keywords = buildList {
          for (keywordIndex in 0 until keywordsJson.length()) {
            keywordsJson.optString(keywordIndex).trim().takeIf(String::isNotEmpty)?.let(::add)
          }
        }
        add(
          O2faAutofillCredential(
            id = item.optString("id"),
            service = item.optString("issuer"),
            username = item.optString("account"),
            password = item.optString("password"),
            keywords = keywords,
            notes = item.optString("notes"),
          ),
        )
      }
    }
  }

  private fun passwordVerifier(password: String, salt: ByteArray): ByteArray {
    val spec = PBEKeySpec(password.toCharArray(), salt, ITERATIONS, KEY_LENGTH)
    return try {
      SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(spec).encoded
    } finally {
      spec.clearPassword()
    }
  }
}
