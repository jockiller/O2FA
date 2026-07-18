# O2FA

**One for 2FA.**

[English](../../README.md) · [简体中文](README.zh-CN.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · [Русский](README.ru.md) · [Español](README.es.md) · [Français](README.fr.md) · [Deutsch](README.de.md) · [Português](README.pt-BR.md)

O2FA ist eine quelloffene Authenticator-App für Browser und Android. TOTP- und HOTP-Konten werden in einem lokal verschlüsselten Tresor gespeichert. Zusätzlich unterstützt O2FA verschlüsselte WebDAV-Sicherungen und die Zuordnung von Konten anhand von Domains oder IP-Adressen.

![O2FA-Browsererweiterung](../../apps/extension/store-assets/o2fa-store-screenshot-1280x800.png)

> O2FA befindet sich noch in der Entwicklung. Bewahren Sie bis zur Veröffentlichung einer stabilen Version Ihre Wiederherstellungscodes und eine weitere geprüfte Kopie jedes wichtigen 2FA-Kontos auf.

## Funktionen

- TOTP und HOTP, SHA-1 / SHA-256 / SHA-512 sowie 6- und 8-stellige Codes.
- QR-Import von der aktuellen Webseite, per Kamera oder aus einer Bilddatei; Base32-Schlüssel können auch manuell eingegeben werden.
- Import und Export von Google-Authenticator-Migrationscodes mit mehreren Konten.
- Lokale Verschlüsselung mit Master-Passwort und AES-256-GCM.
- Biometrische Entsperrung unter Android über den Systemdialog und Android Keystore.
- Android-System-Autofill für Benutzernamen und Passwörter in unterstützten Apps und Browsern.
- Versionierte WebDAV-Sicherungen mit automatischem Upload, Wiederherstellung und Löschen einzelner Remote-Versionen.
- Papierkorb mit einer Wiederherstellungsfrist von sieben Tagen.
- Oberfläche in neun Sprachen mit automatischer Browser- oder Systemerkennung.

## Plattformen

| Client | Status | Wichtigste Funktionen |
| --- | --- | --- |
| Chrome-/Edge-/Firefox-Erweiterung | Entwicklungsversion | Website-Zuordnung, Kopieren, Ausfüllen, QR-Import und -Export, WebDAV |
| Android-App | Entwicklungsversion | System-Autofill, Kamera- und Bildimport, Biometrie, Dateiexport, WebDAV, Updateprüfung |

Beide Clients verwenden dasselbe Kontomodell und Sicherungsformat. Eine Sicherung kann mit demselben Master-Passwort auf der jeweils anderen Plattform wiederhergestellt werden.

## Installation aus dem Quellcode

Für die Browsererweiterung werden Node.js 20 oder neuer und pnpm benötigt.

```bash
pnpm install
pnpm build
```

Öffnen Sie `chrome://extensions` oder `edge://extensions`, aktivieren Sie den Entwicklermodus, laden Sie eine entpackte Erweiterung und wählen Sie `apps/extension/dist/chrome-mv3` aus.

Für Firefox 115 oder neuer führen Sie `pnpm build:firefox` aus. Öffnen Sie `about:debugging#/runtime/this-firefox`, wählen Sie das Laden eines temporären Add-ons und dann `apps/extension/dist/firefox-mv3/manifest.json`. Temporäre Add-ons werden beim Beenden von Firefox entfernt; für die normale Verteilung ist eine Mozilla-Signatur erforderlich.

Für Android werden außerdem Rust, Android SDK, NDK und die Tauri-2-Werkzeuge benötigt.

```bash
pnpm install
pnpm mobile:check
pnpm mobile:build:android
```

Unterstützt wird Android ab API 28.

## Verwendung

Beim ersten Start legen Sie ein Master-Passwort fest. Es wird nicht hochgeladen und kann vom Projekt nicht wiederhergestellt werden. Der Tresor kann nach einem Neustart gesperrt oder auf einem vertrauenswürdigen Gerät bis zur manuellen Sperre geöffnet bleiben.

O2FA unterstützt standardisierte QR-Codes mit `otpauth://totp/` und `otpauth://hotp/`. Der HOTP-Zähler wird nach erfolgreichem Kopieren oder Ausfüllen im Browser erhöht und sofort gespeichert.

Die Browserzuordnung verwendet Schlüsselwörter statt vollständiger Hostnamen. Mehrere Regeln werden durch Kommas getrennt; innerhalb einer Regel müssen alle Wörter übereinstimmen. IPv4 und IPv6 werden unterstützt.

## Sicherung und Export

WebDAV-Sicherungen werden vor dem Upload auf dem Gerät mit dem Master-Passwort verschlüsselt. Jede Version wird als eigene, mit Datum und Uhrzeit versehene Datei gespeichert. Der Speicherdienst kann die Kontoschlüssel nicht lesen.

Exportiert werden können einzelne `otpauth://`-QR-Codes, ein Google-Authenticator-Migrationscode mit allen aktiven Konten oder eine unverschlüsselte JSON-Datei. Die JSON-Datei enthält vollständige Schlüssel und muss als vertraulich behandelt werden. Konten im Papierkorb werden nicht exportiert.

## Sicherheit

- AES-256-GCM schützt den Tresor.
- PBKDF2-HMAC-SHA-256 leitet den Schlüssel mit einem eigenen Salt pro Tresor ab.
- Das Master-Passwort wird nicht an O2FA, WebDAV, GitHub oder Analysedienste übertragen.
- WebDAV-Zugangsdaten bleiben auf dem Gerät und werden nicht in Remote-Sicherungen aufgenommen.
- Das Ausfüllen im Browser startet nur nach einer ausdrücklichen Aktion und sendet kein Formular ab.
- Der Modus ohne Ablauf speichert Entsperrdaten auf dem Gerät und ist nur für vertrauenswürdige persönliche Geräte vorgesehen.

Bewahren Sie Wiederherstellungscodes getrennt und offline auf.

## Entwicklung und Lizenz

```bash
pnpm check
pnpm test
pnpm mobile:check
```

Weitere Informationen enthält die [englische README](../../README.md#development). O2FA steht unter der [Apache License 2.0](../../LICENSE).
