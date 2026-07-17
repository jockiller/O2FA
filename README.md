# O2FA

**One for 2FA.**

[English](README.md) · [简体中文](docs/readme/README.zh-CN.md) · [日本語](docs/readme/README.ja.md) · [한국어](docs/readme/README.ko.md) · [Русский](docs/readme/README.ru.md) · [Español](docs/readme/README.es.md) · [Français](docs/readme/README.fr.md) · [Deutsch](docs/readme/README.de.md) · [Português](docs/readme/README.pt-BR.md)

O2FA is an open-source authenticator for browsers and Android. It keeps TOTP and HOTP accounts in an encrypted local vault, supports encrypted WebDAV backups, and makes browser-based sign-ins faster with domain and IP matching.

![O2FA browser extension](apps/extension/store-assets/o2fa-store-screenshot-1280x800.png)

> O2FA is currently a development preview. Until a stable release is available, keep your recovery codes and another tested copy of every important 2FA account.

## Highlights

- **TOTP and HOTP:** SHA-1, SHA-256, and SHA-512; 6- or 8-digit codes; custom TOTP periods and persistent HOTP counters.
- **Browser assistance:** match accounts by domain keywords or IP addresses, then copy or fill a code without searching through the full list.
- **Flexible import:** scan the current page, use a camera, select a QR image, enter a Base32 secret, or import a Google Authenticator migration QR code.
- **Encrypted local storage:** accounts are protected with a master password and AES-256-GCM.
- **Android biometrics:** unlock the mobile vault through the system biometric prompt and Android Keystore.
- **Versioned WebDAV backups:** create encrypted backups automatically after account changes, then restore or delete individual remote versions.
- **Portable exports:** standard `otpauth://` QR codes, a Google Authenticator-compatible migration QR, and plaintext JSON with an explicit security warning.
- **Recoverable deletion:** deleted accounts remain in trash for seven days before permanent removal.
- **Nine interface languages:** English, Simplified Chinese, Japanese, Korean, Russian, Spanish, French, German, and Brazilian Portuguese, with automatic browser or system detection.

## Platforms

| Client | Status | Main capabilities |
| --- | --- | --- |
| Chrome / Edge / Firefox extension | Development preview | Account matching, copy, autofill, QR import/export, WebDAV backup |
| Android app | Development preview | Camera and image import, biometric unlock, file export, WebDAV backup, update checks |

The two clients use the same account model and encrypted backup format. A backup created by either client can be restored by the other with the same master password.

## Install from source

### Browser extension

Requirements: Node.js 20 or later and pnpm.

```bash
pnpm install
pnpm build
```

Open `chrome://extensions` or `edge://extensions`, enable Developer mode, choose **Load unpacked**, and select:

```text
apps/extension/dist/chrome-mv3
```

For Firefox 115 or later, build the Firefox MV3 target:

```bash
pnpm build:firefox
```

Open `about:debugging#/runtime/this-firefox`, choose **Load Temporary Add-on**, and select `apps/extension/dist/firefox-mv3/manifest.json`. Temporary add-ons are removed when Firefox closes; normal distribution requires a Mozilla-signed package.

### Android

Android development also requires the Rust, Android SDK, NDK, and Tauri 2 toolchains.

```bash
pnpm install
pnpm mobile:check
pnpm mobile:build:android
```

The Android target requires API 28 or later. Build and signing details are kept in the mobile project configuration.

## Basic use

### Create a vault

Set a master password the first time O2FA opens. The password is never uploaded and cannot be recovered by the project. Choose whether the vault locks after the browser or app restarts, or remains unlocked on a trusted device until you lock it manually.

### Add accounts

O2FA accepts standard `otpauth://totp/` and `otpauth://hotp/` QR codes. Accounts can also be entered manually with a Base32 secret. HOTP counters advance after a successful copy or browser autofill and are persisted immediately.

Google Authenticator migration QR codes may contain multiple TOTP and HOTP accounts. O2FA imports and exports both types in the same migration payload.

### Match websites

Browser matching uses explicit keywords rather than requiring a complete host name. Rules are separated with commas; words inside one rule must all match.

For `https://gmail.google.com/login`, each of these rules is valid:

```text
gmail
google
gmail google
gmail google, 192.168.1.10
```

IPv4 and IPv6 addresses are supported. O2FA ignores the protocol, port, path, query string, and fragment. It does not inspect page content, cookies, passwords, or browsing history.

### Back up and restore

Configure a WebDAV server URL, credentials, and an optional backup folder. Each backup is encrypted locally with the master password before upload and receives a timestamped file name such as:

```text
o2fa-backup-20260717-164349-245.json
```

The backup service cannot read account secrets. The backup manager lists files stored remotely and allows each version to be restored or permanently deleted. Automatic backup can be enabled independently of the current connection status and runs after account changes.

### Export data

- **Standard QR:** exports one TOTP or HOTP account as an `otpauth://` QR code.
- **Migration QR:** exports all active accounts in one Google Authenticator-compatible QR code.
- **Plaintext JSON:** exports complete account secrets and metadata. The file is not protected by the master password and must be handled as sensitive data.

Accounts in trash are excluded from exports and do not generate codes.

## Security model

- Vault contents are encrypted with AES-256-GCM.
- Master-password keys are derived with PBKDF2-HMAC-SHA-256 and a per-vault salt.
- The master password is not sent to O2FA, WebDAV, GitHub, or any analytics service.
- WebDAV credentials remain on the device and are not included in remote backups.
- Biometric unlock uses the operating system prompt and Android Keystore-backed storage.
- Browser autofill runs only after an explicit click and never submits a form.
- “Never expire” stores unlock material on the device and should only be used on a trusted personal device.

No authenticator replaces account recovery codes. Keep recovery codes offline and test them before relying on O2FA as your only authenticator.

## Supported formats

- `otpauth://totp/` and `otpauth://hotp/`
- Google Authenticator migration QR codes
- Base32 secrets
- SHA-1, SHA-256, and SHA-512
- 6- and 8-digit codes
- Configurable TOTP periods
- Persistent HOTP counters
- O2FA encrypted vault backups

Steam Guard and vendor-specific OTP formats are not currently supported.

## Development

```bash
pnpm check                 # browser extension type check
pnpm test                  # shared and extension tests
pnpm mobile:check          # mobile type check
pnpm dev                   # browser extension development server
pnpm dev:firefox           # Firefox MV3 development server
pnpm build:firefox         # Firefox MV3 production build
pnpm zip:firefox           # Firefox submission packages
pnpm mobile:android        # Android development target
```

Translation dictionaries are static and checked against the English key set. After changing English interface text, regenerate the additional dictionaries with:

```bash
node scripts/generate-translations.mjs
```

## License

O2FA is available under the [Apache License 2.0](LICENSE).
