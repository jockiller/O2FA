# O2FA

**One for 2FA.**

[English](../../README.md) · [简体中文](README.zh-CN.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · [Русский](README.ru.md) · [Español](README.es.md) · [Français](README.fr.md) · [Deutsch](README.de.md) · [Português](README.pt-BR.md)

O2FA es un autenticador de código abierto para navegadores y Android. Guarda las cuentas TOTP y HOTP en una bóveda local cifrada, admite copias de seguridad cifradas mediante WebDAV y permite localizar cuentas por dominio o dirección IP.

![Extensión de O2FA para el navegador](../../apps/extension/store-assets/o2fa-store-screenshot-1280x800.png)

> O2FA se encuentra en fase preliminar de desarrollo. Hasta que haya una versión estable, conserve los códigos de recuperación y otra copia comprobada de cada cuenta 2FA importante.

## Funciones principales

- TOTP y HOTP, SHA-1 / SHA-256 / SHA-512, códigos de 6 u 8 dígitos.
- Lectura de QR desde la página actual, la cámara o una imagen, además de entrada manual de secretos Base32.
- Importación y exportación de QR de migración de Google Authenticator con varias cuentas.
- Cifrado local mediante contraseña maestra y AES-256-GCM.
- Desbloqueo en Android mediante la biometría del sistema y Android Keystore.
- Autocompletado del sistema Android para introducir usuarios y contraseñas en aplicaciones y navegadores compatibles.
- Copias WebDAV versionadas, copia automática, restauración y eliminación de versiones remotas.
- Papelera con un plazo de recuperación de siete días.
- Interfaz en inglés, chino simplificado, japonés, coreano, ruso, español, francés, alemán y portugués de Brasil.

## Plataformas

| Cliente | Estado | Funciones principales |
| --- | --- | --- |
| Extensión para Chrome / Edge / Firefox | Versión preliminar | Asociación con sitios, copia, autocompletado, QR y WebDAV |
| Aplicación Android | Versión preliminar | Autocompletado del sistema, cámara e imágenes, biometría, exportación de archivos, WebDAV y actualizaciones |

Ambos clientes comparten el mismo modelo de cuentas y formato de copia cifrada. Una copia creada en cualquiera de ellos puede restaurarse en el otro con la misma contraseña maestra.

## Instalación desde el código fuente

La extensión requiere Node.js 20 o posterior y pnpm.

```bash
pnpm install
pnpm build
```

Abra `chrome://extensions` o `edge://extensions`, active el modo de desarrollador, seleccione la opción para cargar una extensión descomprimida y elija `apps/extension/dist/chrome-mv3`.

Para Firefox 115 o posterior, ejecute `pnpm build:firefox`, abra `about:debugging#/runtime/this-firefox`, elija cargar un complemento temporal y seleccione `apps/extension/dist/firefox-mv3/manifest.json`. El complemento temporal se elimina al cerrar Firefox; la distribución normal requiere la firma de Mozilla.

Para Android también se necesitan Rust, Android SDK, NDK y las herramientas de Tauri 2.

```bash
pnpm install
pnpm mobile:check
pnpm mobile:build:android
```

La versión mínima de Android es API 28.

## Uso básico

En el primer inicio se crea una contraseña maestra. No se envía a ningún servidor y el proyecto no puede recuperarla. La bóveda puede bloquearse al reiniciar el navegador o la aplicación, o permanecer desbloqueada en un dispositivo de confianza hasta que el usuario la bloquee.

O2FA admite QR estándar `otpauth://totp/` y `otpauth://hotp/`. El contador HOTP avanza después de copiar el código o de completar correctamente un campo en el navegador, y el nuevo valor se guarda de inmediato.

Las reglas de asociación del navegador usan palabras clave en lugar de exigir el nombre de host completo. Las reglas se separan con comas; todas las palabras de una regla deben coincidir. También se admiten direcciones IPv4 e IPv6.

## Copias de seguridad y exportación

Las copias WebDAV se cifran en el dispositivo con la contraseña maestra antes de subirse. Cada versión se guarda en un archivo independiente con fecha y hora. El servicio de almacenamiento no puede leer los secretos de las cuentas.

Opciones de exportación:

- QR estándar `otpauth://` para una cuenta;
- QR de migración de Google Authenticator con todas las cuentas activas;
- archivo JSON sin cifrar con los secretos completos.

El JSON no está protegido por la contraseña maestra y debe tratarse como información confidencial. Las cuentas de la papelera no se exportan.

## Seguridad

- La bóveda se cifra con AES-256-GCM.
- La clave se deriva mediante PBKDF2-HMAC-SHA-256 y una sal propia de cada bóveda.
- La contraseña maestra no se envía a O2FA, WebDAV, GitHub ni a servicios de análisis.
- Las credenciales WebDAV permanecen en el dispositivo y no se incluyen en las copias remotas.
- El autocompletado solo se ejecuta tras una acción explícita y nunca envía el formulario.
- El modo sin caducidad guarda material de desbloqueo en el dispositivo y solo debe usarse en dispositivos personales de confianza.

Conserve los códigos de recuperación por separado y sin conexión.

## Desarrollo y licencia

```bash
pnpm check
pnpm test
pnpm mobile:check
```

Consulte el [README en inglés](../../README.md#development) para obtener más detalles. O2FA se distribuye bajo la [licencia Apache 2.0](../../LICENSE).
