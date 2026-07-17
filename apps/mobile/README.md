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
