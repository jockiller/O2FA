# O2FA TODO

## Passkey support

Passkey support is deferred until the password and 2FA account model is stable.

- Add a browser-based Passkey provider for Chrome, Edge, and Firefox.
- Intercept WebAuthn `navigator.credentials.create()` and `get()` requests and show an O2FA approval dialog inside the current page.
- Support creating, selecting, and using discoverable and non-discoverable credentials.
- Encrypt Passkey private keys with the O2FA vault key before local storage or WebDAV synchronization.
- Validate the requesting origin, RP ID, challenge, allowed credentials, and user-verification requirements.
- Allow users to fall back to the browser's native WebAuthn flow when O2FA is cancelled or cannot handle a request.
- Add conflict handling, credential deletion, recovery, and device/session audit information for synchronized Passkeys.
- Later, add Android system-wide Passkey provider support through Credential Manager. Treat native system integration as a separate milestone from the browser extension.
