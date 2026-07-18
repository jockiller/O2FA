# O2FA

**One for 2FA.**

[English](../../README.md) · [简体中文](README.zh-CN.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · [Русский](README.ru.md) · [Español](README.es.md) · [Français](README.fr.md) · [Deutsch](README.de.md) · [Português](README.pt-BR.md)

O2FA는 브라우저와 Android를 위한 오픈 소스 인증 앱입니다. TOTP와 HOTP 계정을 암호화된 로컬 볼트에 보관하며, WebDAV 암호화 백업과 도메인 또는 IP 주소 기반 계정 매칭을 지원합니다.

![O2FA 브라우저 확장 프로그램](../../apps/extension/store-assets/o2fa-store-screenshot-1280x800.png)

> O2FA는 현재 개발 프리뷰 단계입니다. 안정 버전이 배포되기 전까지 복구 코드와 중요한 2FA 계정의 검증된 사본을 별도로 보관하십시오.

## 주요 기능

- TOTP와 HOTP, SHA-1 / SHA-256 / SHA-512, 6자리 및 8자리 코드 지원.
- 현재 웹페이지, 카메라, 이미지 파일에서 QR 코드를 읽거나 Base32 비밀 키를 직접 입력.
- 여러 계정이 포함된 Google Authenticator 이전 QR 코드 가져오기 및 내보내기.
- 마스터 비밀번호와 AES-256-GCM을 사용한 로컬 암호화.
- 시스템 생체 인증과 Android Keystore를 이용한 모바일 잠금 해제.
- Android 시스템 자동 완성 서비스로 지원되는 앱과 브라우저에 사용자 이름과 비밀번호 입력.
- 버전별 WebDAV 암호화 백업, 자동 백업, 복원, 원격 삭제.
- 삭제한 계정을 휴지통에 7일간 보관.
- 영어, 중국어 간체, 일본어, 한국어, 러시아어, 스페인어, 프랑스어, 독일어, 브라질 포르투갈어 지원.

## 지원 플랫폼

| 클라이언트 | 상태 | 주요 기능 |
| --- | --- | --- |
| Chrome / Edge / Firefox 확장 프로그램 | 개발 프리뷰 | 사이트 매칭, 복사, 자동 입력, QR 가져오기·내보내기, WebDAV |
| Android 앱 | 개발 프리뷰 | 시스템 자동 완성, 카메라·이미지 가져오기, 생체 인증, 파일 내보내기, WebDAV, 업데이트 확인 |

두 클라이언트는 동일한 계정 구조와 암호화 백업 형식을 사용합니다. 같은 마스터 비밀번호를 사용하면 어느 쪽에서 만든 백업이든 복원할 수 있습니다.

## 소스에서 설치

브라우저 확장 프로그램에는 Node.js 20 이상과 pnpm이 필요합니다.

```bash
pnpm install
pnpm build
```

`chrome://extensions` 또는 `edge://extensions`에서 개발자 모드를 켜고 **압축해제된 확장 프로그램을 로드합니다**를 선택한 다음 `apps/extension/dist/chrome-mv3`를 지정합니다.

Firefox 115 이상에서는 `pnpm build:firefox`를 실행하고 `about:debugging#/runtime/this-firefox`에서 **임시 부가 기능 로드**를 선택한 다음 `apps/extension/dist/firefox-mv3/manifest.json`을 지정합니다. 임시 부가 기능은 Firefox 종료 시 제거되며 일반 배포에는 Mozilla 서명이 필요합니다.

Android 빌드에는 Rust, Android SDK, NDK, Tauri 2 도구 모음도 필요합니다.

```bash
pnpm install
pnpm mobile:check
pnpm mobile:build:android
```

Android 최소 지원 버전은 API 28입니다.

## 기본 사용법

처음 실행할 때 마스터 비밀번호를 설정합니다. 비밀번호는 업로드되지 않으며 프로젝트에서 복구할 수도 없습니다. 브라우저나 앱을 다시 시작할 때 잠그거나, 신뢰하는 기기에서 직접 잠글 때까지 잠금 해제 상태를 유지할 수 있습니다.

표준 `otpauth://totp/` 및 `otpauth://hotp/` QR 코드를 지원합니다. HOTP 카운터는 코드 복사 또는 브라우저 자동 입력이 성공한 뒤 증가하며 즉시 저장됩니다.

브라우저 매칭 규칙에는 전체 호스트 이름 대신 키워드를 사용할 수 있습니다. 규칙은 쉼표로 구분하고, 한 규칙 안의 단어는 모두 일치해야 합니다. IPv4와 IPv6 주소도 지원합니다.

## 백업과 내보내기

WebDAV 백업은 업로드 전에 기기에서 마스터 비밀번호로 암호화됩니다. 각 버전은 날짜와 시간이 포함된 별도 파일로 저장되며, 백업 서비스는 계정 비밀 키를 읽을 수 없습니다.

다음 형식으로 내보낼 수 있습니다.

- 계정 하나의 표준 `otpauth://` QR 코드
- 활성 계정 전체가 포함된 Google Authenticator 이전 QR 코드
- 전체 비밀 키가 포함된 평문 JSON 파일

평문 파일은 마스터 비밀번호로 보호되지 않으므로 민감한 데이터로 취급해야 합니다. 휴지통 계정은 내보내지 않습니다.

## 보안

- 볼트는 AES-256-GCM으로 암호화됩니다.
- 키는 PBKDF2-HMAC-SHA-256과 볼트별 솔트로 파생됩니다.
- 마스터 비밀번호는 O2FA, WebDAV, GitHub 또는 분석 서비스로 전송되지 않습니다.
- WebDAV 인증 정보는 기기에만 저장되며 원격 백업에는 포함되지 않습니다.
- 브라우저 자동 입력은 사용자가 직접 누른 경우에만 실행되며 폼을 제출하지 않습니다.
- “만료 안 함”은 기기에 잠금 해제 정보를 저장하므로 신뢰하는 개인 기기에서만 사용하십시오.

복구 코드는 인증 앱과 별도로 오프라인에 보관하십시오.

## 개발 및 라이선스

```bash
pnpm check
pnpm test
pnpm mobile:check
```

자세한 내용은 [영문 README](../../README.md#development)를 참조하십시오. O2FA는 [Apache License 2.0](../../LICENSE)으로 배포됩니다.
