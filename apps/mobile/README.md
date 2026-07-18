# O2FA Mobile

Tauri 2 mobile client for O2FA. Android is the primary target.

## Development

```bash
pnpm install
pnpm mobile:check
pnpm --filter @o2fa/mobile tauri android init
pnpm mobile:android
```

Android requires API 28 or newer. Biometric unlock uses the system biometric prompt and stores the master password in the OS credential store backed by Android Keystore; the encrypted vault remains protected with AES-256-GCM.

## Android Autofill

The app provides an Android Autofill service for usernames and passwords. In O2FA, open **Settings > Autofill**, open the system Autofill settings, and select O2FA as the active service. Compatible apps and browsers can then show accounts matched by web domain or application identity.

Selecting a credential fills the detected username and password fields without submitting the form. A locked Autofill session opens the O2FA authentication activity first and supports biometric authentication when biometrics are enabled. Locking O2FA also locks the Autofill session.

Release signing is loaded from `src-tauri/gen/android/app/keystore.properties`, which is ignored by Git. Start from `keystore.properties.example` when configuring a new development machine.

## Android package variants

Local and official builds use different Android application IDs so they can be installed together:

- `pnpm mobile:build:android` builds `O2FA Local` as `com.jockiller.o2fa.local`, with a `-local` version-name suffix.
- `pnpm mobile:build:android:release` builds official `O2FA` as `com.jockiller.o2fa`.

The GitHub release workflow always uses the official command. Both variants can use the same local signing configuration, but Android keeps their application data separate.
