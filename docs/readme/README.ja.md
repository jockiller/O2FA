# O2FA

**One for 2FA.**

[English](../../README.md) · [简体中文](README.zh-CN.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · [Русский](README.ru.md) · [Español](README.es.md) · [Français](README.fr.md) · [Deutsch](README.de.md) · [Português](README.pt-BR.md)

O2FA は、ブラウザーと Android 向けのオープンソース認証アプリです。TOTP と HOTP のアカウントを暗号化されたローカル保管庫に保存し、WebDAV への暗号化バックアップと、ドメイン名・IP アドレスによるアカウント照合に対応します。

![O2FA ブラウザー拡張機能](../../apps/extension/store-assets/o2fa-store-screenshot-1280x800.png)

> O2FA は現在開発プレビュー版です。安定版が公開されるまでは、復旧コードと、重要な 2FA アカウントの検証済みバックアップを別に保管してください。

## 主な機能

- TOTP と HOTP、SHA-1 / SHA-256 / SHA-512、6 桁・8 桁のコードに対応。
- Web ページ、カメラ、画像ファイルから QR コードを読み取り、Base32 シークレットを手動入力可能。
- 複数アカウントを含む Google Authenticator 移行 QR コードを読み書き可能。
- マスターパスワードと AES-256-GCM によるローカル暗号化。
- Android のシステム生体認証と Android Keystore を利用したロック解除。
- Android のシステム自動入力サービスとして、対応アプリやブラウザーにユーザー名とパスワードを入力。
- 世代管理された WebDAV バックアップ、自動バックアップ、復元、リモート削除。
- 削除したアカウントを 7 日間ごみ箱に保持。
- 英語、簡体字中国語、日本語、韓国語、ロシア語、スペイン語、フランス語、ドイツ語、ブラジルポルトガル語に対応。

## 対応プラットフォーム

| クライアント | 状態 | 主な機能 |
| --- | --- | --- |
| Chrome / Edge / Firefox 拡張機能 | 開発プレビュー | サイト照合、コピー、自動入力、QR インポート・エクスポート、WebDAV |
| Android アプリ | 開発プレビュー | システム自動入力、カメラ・画像インポート、生体認証、ファイル出力、WebDAV、更新確認 |

両クライアントは同じアカウント構造と暗号化バックアップ形式を使用します。同じマスターパスワードがあれば、どちらで作成したバックアップも復元できます。

## ソースからのインストール

ブラウザー拡張機能には Node.js 20 以降と pnpm が必要です。

```bash
pnpm install
pnpm build
```

`chrome://extensions` または `edge://extensions` でデベロッパーモードを有効にし、**パッケージ化されていない拡張機能を読み込む**から `apps/extension/dist/chrome-mv3` を選択します。

Firefox 115 以降では `pnpm build:firefox` を実行し、`about:debugging#/runtime/this-firefox` の **一時的なアドオンを読み込む** から `apps/extension/dist/firefox-mv3/manifest.json` を選択します。一時アドオンは Firefox 終了時に削除され、通常配布には Mozilla の署名が必要です。

Android のビルドには Rust、Android SDK、NDK、Tauri 2 のツールチェーンも必要です。

```bash
pnpm install
pnpm mobile:check
pnpm mobile:build:android
```

Android の最小 API レベルは 28 です。

## 基本操作

初回起動時にマスターパスワードを設定します。パスワードはアップロードされず、プロジェクト側で復元することもできません。ブラウザーやアプリの再起動時にロックするか、信頼できる端末で手動ロックまで解除状態を維持するかを選べます。

標準の `otpauth://totp/` と `otpauth://hotp/` QR コードに対応しています。HOTP カウンターは、コピーまたはブラウザーの自動入力が成功した後に進み、直ちに保存されます。

ブラウザーの照合ルールには完全なホスト名ではなくキーワードを指定できます。ルールはカンマで区切り、1 つのルール内にある単語はすべて一致する必要があります。IPv4 と IPv6 にも対応します。

## バックアップとエクスポート

WebDAV バックアップは、アップロード前に端末内でマスターパスワードを使って暗号化されます。各世代は日時付きの個別ファイルとして保存され、バックアップサービスからアカウントのシークレットを読むことはできません。

次の形式でエクスポートできます。

- 1 アカウントの標準 `otpauth://` QR コード
- 有効な全アカウントを含む Google Authenticator 移行 QR コード
- 完全なシークレットを含む平文 JSON ファイル

平文ファイルはマスターパスワードで保護されません。機密情報として扱ってください。ごみ箱のアカウントはエクスポートされません。

## セキュリティ

- 保管庫は AES-256-GCM で暗号化されます。
- 鍵は PBKDF2-HMAC-SHA-256 と保管庫ごとのソルトから導出されます。
- マスターパスワードは O2FA、WebDAV、GitHub、分析サービスへ送信されません。
- WebDAV の認証情報は端末内にのみ保存され、リモートバックアップには含まれません。
- ブラウザーの自動入力は明示的な操作時だけ実行され、フォームを送信しません。
- 「期限なし」は端末に解除情報を保存するため、信頼できる個人端末でのみ使用してください。

復旧コードは認証アプリとは別にオフラインで保管してください。

## 開発とライセンス

```bash
pnpm check
pnpm test
pnpm mobile:check
```

詳細は[英語版 README](../../README.md#development)を参照してください。O2FA は [Apache License 2.0](../../LICENSE) で公開されています。
