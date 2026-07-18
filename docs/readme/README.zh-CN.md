# O2FA

**验证码，一个就够了。**

[English](../../README.md) · [简体中文](README.zh-CN.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · [Русский](README.ru.md) · [Español](README.es.md) · [Français](README.fr.md) · [Deutsch](README.de.md) · [Português](README.pt-BR.md)

O2FA 是一款面向浏览器和 Android 的开源身份验证器。TOTP 与 HOTP 账号保存在本地加密仓库中；浏览器扩展可以按域名或 IP 找到对应账号；两端均支持加密 WebDAV 备份。

![O2FA 浏览器扩展](../../apps/extension/store-assets/o2fa-store-screenshot-1280x800.png)

> O2FA 目前仍是开发预览版。稳定版本发布前，请保留恢复码，并为重要账号保留另一份经过验证的 2FA 副本。

## 主要功能

- 支持 TOTP、HOTP、SHA-1、SHA-256、SHA-512，以及 6 位或 8 位验证码。
- 扫描网页、摄像头或本地图片中的二维码，也可以手动输入 Base32 密钥。
- 导入和导出包含多个账号的 Google Authenticator 迁移二维码。
- 使用主密码和 AES-256-GCM 加密本地仓库。
- Android 通过系统生物识别和 Android Keystore 解锁。
- Android 可将 O2FA 设为系统自动填充服务，在支持的应用和浏览器中填写用户名与密码。
- WebDAV 按时间保存加密备份，支持自动备份、按版本恢复和远端删除。
- 删除的账号先进入回收站，保留 7 天后永久移除。
- 界面支持英文、简体中文、日语、韩语、俄语、西班牙语、法语、德语和巴西葡萄牙语，并可跟随系统自动切换。

## 支持平台

| 客户端 | 状态 | 主要能力 |
| --- | --- | --- |
| Chrome / Edge / Firefox 扩展 | 开发预览 | 网站匹配、复制、自动填写、二维码导入导出、WebDAV 备份 |
| Android 应用 | 开发预览 | 系统自动填充、扫码与图片导入、生物识别、文件导出、WebDAV 备份、检查更新 |

两端使用相同的账号结构和加密备份格式。只要主密码一致，就可以跨端恢复备份。

## 从源码安装

浏览器扩展需要 Node.js 20 或更高版本以及 pnpm：

```bash
pnpm install
pnpm build
```

打开 `chrome://extensions` 或 `edge://extensions`，启用开发者模式，选择“加载已解压的扩展程序”，然后指定 `apps/extension/dist/chrome-mv3`。

Firefox 115 或更高版本使用 `pnpm build:firefox` 构建。打开 `about:debugging#/runtime/this-firefox`，选择“临时载入附加组件”，然后指定 `apps/extension/dist/firefox-mv3/manifest.json`。临时附加组件会在 Firefox 关闭后移除，正常分发需要 Mozilla 签名。

Android 还需要 Rust、Android SDK、NDK 和 Tauri 2 工具链：

```bash
pnpm install
pnpm mobile:check
pnpm mobile:build:android
```

Android 最低支持 API 28。

## 使用说明

首次打开时需要创建主密码。主密码不会上传，项目维护者也无法找回。锁定策略可以设为浏览器或应用重启后锁定，也可以在受信设备上保持解锁直到手动锁定。

O2FA 支持标准 `otpauth://totp/` 与 `otpauth://hotp/` 二维码。HOTP 在成功复制或浏览器自动填写后推进计数器，并立即保存新值。

浏览器匹配使用关键词规则，不要求填写完整域名。多条规则用英文逗号分隔；同一条规则中的多个词必须同时匹配。例如 `gmail google, 192.168.1.10` 可以匹配 Gmail 子域名或指定 IP。

### Android 系统自动填充

打开 O2FA 的“设置”，在“自动填充”中进入 Android 系统的自动填充服务设置，并将 O2FA 设为当前服务。支持的应用和浏览器会根据网页域名或应用身份显示匹配账户；选择后只填写用户名和密码，不会自动提交表单。如果保险库已锁定，Android 会先打开 O2FA 身份验证页面；在 O2FA 中启用生物识别后，也可以通过系统生物识别解锁并填充。

## 备份与导出

WebDAV 备份在本机使用主密码加密后才会上传。每个版本使用带日期和时间的独立文件名，备份服务无法读取其中的账号密钥。管理备份页面显示远端文件，可以恢复或永久删除指定版本。

导出方式包括：

- 单个账号的标准 `otpauth://` 二维码；
- 包含全部有效账号的 Google Authenticator 迁移二维码；
- 包含完整密钥的明文 JSON 文件。

明文文件不受主密码保护，应当作为敏感数据保管。回收站账号不会参与导出，也不会生成验证码。

## 安全说明

- 仓库使用 AES-256-GCM 加密。
- 主密码通过 PBKDF2-HMAC-SHA-256 和独立盐值派生密钥。
- 主密码不会发送到 O2FA、WebDAV、GitHub 或分析服务。
- WebDAV 凭据仅保存在本机，不会写入远程备份。
- 浏览器自动填写只能由用户主动触发，并且不会自动提交表单。
- Android 自动填充只会在保险库或自动填充会话解锁后提供用户选择的凭据，并且不会自动提交目标表单。
- “永不过期”会在设备上保存解锁材料，只适合个人受信设备。

身份验证器不能代替恢复码。请离线保存恢复码，并在只依赖 O2FA 前确认恢复流程可用。

## 开发

```bash
pnpm check
pnpm test
pnpm mobile:check
```

详细开发命令和翻译维护方式请参阅[英文主文档](../../README.md#development)。

## 许可证

O2FA 使用 [Apache License 2.0](../../LICENSE) 发布。
