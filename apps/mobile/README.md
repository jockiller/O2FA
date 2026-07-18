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

Release signing is loaded from `src-tauri/gen/android/app/keystore.properties`, which is ignored by Git. Start from `keystore.properties.example` when configuring a new development machine.

## Android package variants

Local and official builds use different Android application IDs so they can be installed together:

- `pnpm mobile:build:android` builds `O2FA Local` as `com.jockiller.o2fa.local`, with a `-local` version-name suffix.
- `pnpm mobile:build:android:release` builds official `O2FA` as `com.jockiller.o2fa`.

The GitHub release workflow always uses the official command. Both variants can use the same local signing configuration, but Android keeps their application data separate.
