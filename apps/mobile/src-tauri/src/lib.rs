use serde::{Deserialize, Serialize};
use std::collections::HashMap;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct NativeHttpRequest {
    method: String,
    url: String,
    headers: HashMap<String, String>,
    body: Option<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct NativeHttpResponse {
    status: u16,
    status_text: String,
    headers: HashMap<String, String>,
    body: String,
}

#[tauri::command]
async fn native_http_request(request: NativeHttpRequest) -> Result<NativeHttpResponse, String> {
    let url = reqwest::Url::parse(&request.url).map_err(|error| error.to_string())?;
    if url.scheme() != "https" && url.scheme() != "http" {
        return Err("Only HTTP and HTTPS WebDAV endpoints are supported".into());
    }
    let method = reqwest::Method::from_bytes(request.method.as_bytes())
        .map_err(|error| error.to_string())?;
    let mut headers = reqwest::header::HeaderMap::new();
    for (name, value) in request.headers {
        let name = reqwest::header::HeaderName::from_bytes(name.as_bytes())
            .map_err(|error| error.to_string())?;
        let value =
            reqwest::header::HeaderValue::from_str(&value).map_err(|error| error.to_string())?;
        headers.insert(name, value);
    }

    eprintln!(
        "[O2FA WebDAV native] request method={} target={}://{}{}",
        method,
        url.scheme(),
        url.host_str().unwrap_or("<invalid-host>"),
        url.path(),
    );
    let client = reqwest::Client::new();
    let mut builder = client.request(method.clone(), url).headers(headers);
    if let Some(body) = request.body {
        builder = builder.body(body);
    }
    let response = builder.send().await.map_err(|error| {
        eprintln!(
            "[O2FA WebDAV native] network error method={} error={}",
            method, error
        );
        error.to_string()
    })?;
    let status = response.status();
    let response_headers = response
        .headers()
        .iter()
        .filter_map(|(name, value)| {
            value
                .to_str()
                .ok()
                .map(|value| (name.to_string(), value.to_string()))
        })
        .collect();
    let body = response.text().await.map_err(|error| error.to_string())?;
    eprintln!(
        "[O2FA WebDAV native] response method={} status={}",
        method,
        status.as_u16()
    );
    Ok(NativeHttpResponse {
        status: status.as_u16(),
        status_text: status.canonical_reason().unwrap_or("").to_string(),
        headers: response_headers,
        body,
    })
}

#[cfg(target_os = "android")]
static ANDROID_CONTEXT: std::sync::OnceLock<jni::objects::GlobalRef> = std::sync::OnceLock::new();

#[cfg(target_os = "android")]
static ANDROID_SECURE_STORE_CLASS: std::sync::OnceLock<jni::objects::GlobalRef> =
    std::sync::OnceLock::new();

#[cfg(target_os = "android")]
static ANDROID_VM: std::sync::OnceLock<jni::JavaVM> = std::sync::OnceLock::new();

#[cfg(target_os = "android")]
#[no_mangle]
pub extern "system" fn Java_com_jockiller_o2fa_MainActivity_initializeO2faSecureStore(
    mut env: jni::JNIEnv,
    _class: jni::objects::JClass,
    context: jni::objects::JObject,
) {
    let secure_store_class = env
        .find_class("com/jockiller/o2fa/O2faSecureStore")
        .and_then(|class| env.new_global_ref(class))
        .expect("failed to retain O2FA secure store class");
    ANDROID_SECURE_STORE_CLASS.get_or_init(|| secure_store_class);
    ANDROID_CONTEXT.get_or_init(|| {
        env.new_global_ref(context)
            .expect("failed to retain Android application context")
    });
    ANDROID_VM.get_or_init(|| env.get_java_vm().expect("failed to access Android Java VM"));
    eprintln!("[O2FA biometric] Android Keystore bridge initialized");
}

#[cfg(target_os = "android")]
fn with_android_secure_store<T>(
    operation: impl FnOnce(
        &mut jni::JNIEnv,
        &jni::objects::JClass,
        &jni::objects::JObject,
    ) -> jni::errors::Result<T>,
) -> Result<T, String> {
    let vm = ANDROID_VM
        .get()
        .ok_or_else(|| "Android Keystore bridge is not initialized".to_string())?;
    let context = ANDROID_CONTEXT
        .get()
        .ok_or_else(|| "Android application context is unavailable".to_string())?;
    let class = ANDROID_SECURE_STORE_CLASS
        .get()
        .ok_or_else(|| "Android secure store class is unavailable".to_string())?;
    let mut env = vm
        .attach_current_thread()
        .map_err(|error| error.to_string())?;
    let class: &jni::objects::JClass = class.as_obj().into();
    match operation(&mut env, class, context.as_obj()) {
        Ok(value) => Ok(value),
        Err(error) => {
            if env.exception_check().unwrap_or(false) {
                let _ = env.exception_describe();
                let _ = env.exception_clear();
            }
            Err(error.to_string())
        }
    }
}

#[cfg(target_os = "android")]
#[tauri::command]
fn secure_secret_store(value: String) -> Result<(), String> {
    with_android_secure_store(|env, class, context| {
        let value = jni::objects::JObject::from(env.new_string(value)?);
        env.call_static_method(
            class,
            "store",
            "(Landroid/content/Context;Ljava/lang/String;)V",
            &[
                jni::objects::JValue::Object(context),
                jni::objects::JValue::Object(&value),
            ],
        )?;
        Ok(())
    })
}

#[cfg(target_os = "android")]
#[tauri::command]
fn secure_secret_retrieve() -> Result<Option<String>, String> {
    with_android_secure_store(|env, class, context| {
        let value = env
            .call_static_method(
                class,
                "retrieve",
                "(Landroid/content/Context;)Ljava/lang/String;",
                &[jni::objects::JValue::Object(context)],
            )?
            .l()?;
        if value.is_null() {
            return Ok(None);
        }
        let value = jni::objects::JString::from(value);
        let plaintext: String = env.get_string(&value)?.into();
        Ok(Some(plaintext))
    })
}

#[cfg(target_os = "android")]
#[tauri::command]
fn secure_secret_remove() -> Result<(), String> {
    with_android_secure_store(|env, class, context| {
        env.call_static_method(
            class,
            "remove",
            "(Landroid/content/Context;)V",
            &[jni::objects::JValue::Object(context)],
        )?;
        Ok(())
    })
}

#[cfg(target_os = "android")]
#[tauri::command]
fn autofill_sync(
    accounts_json: String,
    master_password: Option<String>,
    lock_mode: String,
    biometric_enabled: bool,
    language: String,
) -> Result<(), String> {
    with_android_secure_store(|env, class, context| {
        let accounts_json = jni::objects::JObject::from(env.new_string(accounts_json)?);
        let master_password = match master_password {
            Some(value) => jni::objects::JObject::from(env.new_string(value)?),
            None => jni::objects::JObject::null(),
        };
        let lock_mode = jni::objects::JObject::from(env.new_string(lock_mode)?);
        let language = jni::objects::JObject::from(env.new_string(language)?);
        env.call_static_method(
            class,
            "syncAutofill",
            "(Landroid/content/Context;Ljava/lang/String;Ljava/lang/String;Ljava/lang/String;ZLjava/lang/String;)V",
            &[
                jni::objects::JValue::Object(context),
                jni::objects::JValue::Object(&accounts_json),
                jni::objects::JValue::Object(&master_password),
                jni::objects::JValue::Object(&lock_mode),
                jni::objects::JValue::Bool(if biometric_enabled { 1 } else { 0 }),
                jni::objects::JValue::Object(&language),
            ],
        )?;
        Ok(())
    })
}

#[cfg(target_os = "android")]
#[tauri::command]
fn autofill_lock() -> Result<(), String> {
    with_android_secure_store(|env, class, context| {
        env.call_static_method(
            class,
            "lockAutofill",
            "(Landroid/content/Context;)V",
            &[jni::objects::JValue::Object(context)],
        )?;
        Ok(())
    })
}

#[cfg(target_os = "android")]
#[tauri::command]
fn autofill_status() -> Result<String, String> {
    with_android_secure_store(|env, class, context| {
        let value = env
            .call_static_method(
                class,
                "autofillStatus",
                "(Landroid/content/Context;)Ljava/lang/String;",
                &[jni::objects::JValue::Object(context)],
            )?
            .l()?;
        let value = jni::objects::JString::from(value);
        let status: String = env.get_string(&value)?.into();
        Ok(status)
    })
}

#[cfg(target_os = "android")]
#[tauri::command]
fn open_autofill_settings() -> Result<(), String> {
    with_android_secure_store(|env, class, context| {
        env.call_static_method(
            class,
            "openAutofillSettings",
            "(Landroid/content/Context;)V",
            &[jni::objects::JValue::Object(context)],
        )?;
        Ok(())
    })
}

#[cfg(target_os = "android")]
#[tauri::command]
fn autofill_pending() -> Result<Option<String>, String> {
    with_android_secure_store(|env, class, context| {
        let value = env
            .call_static_method(
                class,
                "pendingAutofill",
                "(Landroid/content/Context;)Ljava/lang/String;",
                &[jni::objects::JValue::Object(context)],
            )?
            .l()?;
        if value.is_null() {
            return Ok(None);
        }
        let value = jni::objects::JString::from(value);
        let pending: String = env.get_string(&value)?.into();
        Ok(Some(pending))
    })
}

#[cfg(target_os = "android")]
#[tauri::command]
fn autofill_complete(
    request_id: String,
    account_id: String,
    associate: bool,
) -> Result<(), String> {
    with_android_secure_store(|env, class, context| {
        let request_id = jni::objects::JObject::from(env.new_string(request_id)?);
        let account_id = jni::objects::JObject::from(env.new_string(account_id)?);
        env.call_static_method(
            class,
            "completeAutofill",
            "(Landroid/content/Context;Ljava/lang/String;Ljava/lang/String;Z)V",
            &[
                jni::objects::JValue::Object(context),
                jni::objects::JValue::Object(&request_id),
                jni::objects::JValue::Object(&account_id),
                jni::objects::JValue::Bool(if associate { 1 } else { 0 }),
            ],
        )?;
        Ok(())
    })
}

#[cfg(target_os = "android")]
#[tauri::command]
fn autofill_cancel(request_id: String) -> Result<(), String> {
    with_android_secure_store(|env, class, context| {
        let request_id = jni::objects::JObject::from(env.new_string(request_id)?);
        env.call_static_method(
            class,
            "cancelAutofill",
            "(Landroid/content/Context;Ljava/lang/String;)V",
            &[
                jni::objects::JValue::Object(context),
                jni::objects::JValue::Object(&request_id),
            ],
        )?;
        Ok(())
    })
}

#[cfg(target_os = "android")]
#[tauri::command]
async fn save_download(file_name: String, contents: String) -> Result<String, String> {
    let saved = tauri::async_runtime::spawn_blocking(move || {
        with_android_secure_store(|env, class, context| {
            let file_name = jni::objects::JObject::from(env.new_string(file_name)?);
            let contents = jni::objects::JObject::from(env.new_string(contents)?);
            let value = env
                .call_static_method(
                    class,
                    "saveDownload",
                    "(Landroid/content/Context;Ljava/lang/String;Ljava/lang/String;)Ljava/lang/String;",
                    &[
                        jni::objects::JValue::Object(context),
                        jni::objects::JValue::Object(&file_name),
                        jni::objects::JValue::Object(&contents),
                    ],
                )?
                .l()?;
            if value.is_null() {
                return Ok(None);
            }
            let value = jni::objects::JString::from(value);
            let location: String = env.get_string(&value)?.into();
            Ok(Some(location))
        })
    })
    .await
    .map_err(|error| error.to_string())??;
    saved.ok_or_else(|| "Unable to write the file to Downloads".to_string())
}

#[cfg(not(target_os = "android"))]
#[tauri::command]
fn secure_secret_store(_value: String) -> Result<(), String> {
    Err("Secure biometric storage is only available on Android".to_string())
}

#[cfg(not(target_os = "android"))]
#[tauri::command]
fn secure_secret_retrieve() -> Result<Option<String>, String> {
    Err("Secure biometric storage is only available on Android".to_string())
}

#[cfg(not(target_os = "android"))]
#[tauri::command]
fn secure_secret_remove() -> Result<(), String> {
    Err("Secure biometric storage is only available on Android".to_string())
}

#[cfg(not(target_os = "android"))]
#[tauri::command]
fn autofill_sync(
    _accounts_json: String,
    _master_password: Option<String>,
    _lock_mode: String,
    _biometric_enabled: bool,
    _language: String,
) -> Result<(), String> {
    Err("Autofill is only available on Android".to_string())
}

#[cfg(not(target_os = "android"))]
#[tauri::command]
fn autofill_lock() -> Result<(), String> {
    Err("Autofill is only available on Android".to_string())
}

#[cfg(not(target_os = "android"))]
#[tauri::command]
fn autofill_status() -> Result<String, String> {
    Ok("unsupported".to_string())
}

#[cfg(not(target_os = "android"))]
#[tauri::command]
fn open_autofill_settings() -> Result<(), String> {
    Err("Autofill is only available on Android".to_string())
}

#[cfg(not(target_os = "android"))]
#[tauri::command]
fn autofill_pending() -> Result<Option<String>, String> {
    Err("Autofill is only available on Android".to_string())
}

#[cfg(not(target_os = "android"))]
#[tauri::command]
fn autofill_complete(
    _request_id: String,
    _account_id: String,
    _associate: bool,
) -> Result<(), String> {
    Err("Autofill is only available on Android".to_string())
}

#[cfg(not(target_os = "android"))]
#[tauri::command]
fn autofill_cancel(_request_id: String) -> Result<(), String> {
    Err("Autofill is only available on Android".to_string())
}

#[cfg(not(target_os = "android"))]
#[tauri::command]
async fn save_download(_file_name: String, _contents: String) -> Result<String, String> {
    Err("Saving to Downloads is only available on Android".to_string())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default()
        .plugin(tauri_plugin_store::Builder::new().build())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_clipboard_manager::init());

    #[cfg(mobile)]
    let builder = builder
        .plugin(tauri_plugin_barcode_scanner::init())
        .plugin(tauri_plugin_biometric::init());

    builder
        .invoke_handler(tauri::generate_handler![
            native_http_request,
            save_download,
            secure_secret_store,
            secure_secret_retrieve,
            secure_secret_remove,
            autofill_sync,
            autofill_lock,
            autofill_status,
            open_autofill_settings,
            autofill_pending,
            autofill_complete,
            autofill_cancel
        ])
        .run(tauri::generate_context!())
        .expect("error while running O2FA");
}
