# O2FA

**One for 2FA.**

[English](../../README.md) · [简体中文](README.zh-CN.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · [Русский](README.ru.md) · [Español](README.es.md) · [Français](README.fr.md) · [Deutsch](README.de.md) · [Português](README.pt-BR.md)

O2FA é um autenticador de código aberto para navegadores e Android. As contas TOTP e HOTP ficam em um cofre local criptografado. O aplicativo também oferece backups criptografados via WebDAV e associação de contas por domínio ou endereço IP.

![Extensão O2FA para navegador](../../apps/extension/store-assets/o2fa-store-screenshot-1280x800.png)

> O2FA ainda está em fase de desenvolvimento. Até a publicação de uma versão estável, mantenha os códigos de recuperação e outra cópia testada de cada conta 2FA importante.

## Recursos

- TOTP e HOTP, SHA-1 / SHA-256 / SHA-512 e códigos de 6 ou 8 dígitos.
- Leitura de QR na página atual, pela câmera ou em uma imagem, além da entrada manual de segredos Base32.
- Importação e exportação de QR de migração do Google Authenticator com várias contas.
- Criptografia local com senha mestra e AES-256-GCM.
- Desbloqueio no Android pela biometria do sistema e pelo Android Keystore.
- Preenchimento automático do sistema Android para usuários e senhas em aplicativos e navegadores compatíveis.
- Backups WebDAV versionados, backup automático, restauração e exclusão de versões remotas.
- Lixeira com prazo de recuperação de sete dias.
- Interface em nove idiomas com detecção automática do navegador ou sistema.

## Plataformas

| Cliente | Estado | Principais recursos |
| --- | --- | --- |
| Extensão para Chrome / Edge / Firefox | Versão preliminar | Associação a sites, cópia, preenchimento, QR e WebDAV |
| Aplicativo Android | Versão preliminar | Preenchimento automático do sistema, câmera e imagens, biometria, exportação de arquivos, WebDAV e atualizações |

Os dois clientes usam o mesmo modelo de conta e o mesmo formato de backup criptografado. Um backup criado em qualquer cliente pode ser restaurado no outro com a mesma senha mestra.

## Instalação pelo código-fonte

A extensão requer Node.js 20 ou mais recente e pnpm.

```bash
pnpm install
pnpm build
```

Abra `chrome://extensions` ou `edge://extensions`, ative o modo do desenvolvedor, carregue uma extensão descompactada e selecione `apps/extension/dist/chrome-mv3`.

No Firefox 115 ou mais recente, execute `pnpm build:firefox`, abra `about:debugging#/runtime/this-firefox`, carregue um complemento temporário e selecione `apps/extension/dist/firefox-mv3/manifest.json`. O complemento temporário é removido ao fechar o Firefox; a distribuição normal exige assinatura da Mozilla.

O Android também requer Rust, Android SDK, NDK e as ferramentas do Tauri 2.

```bash
pnpm install
pnpm mobile:check
pnpm mobile:build:android
```

A versão mínima do Android é API 28.

## Uso

No primeiro início, defina uma senha mestra. Ela não é enviada a nenhum servidor e não pode ser recuperada pelo projeto. O cofre pode ser bloqueado após reiniciar o navegador ou o aplicativo, ou permanecer aberto em um dispositivo confiável até o bloqueio manual.

O2FA aceita QR padrão `otpauth://totp/` e `otpauth://hotp/`. O contador HOTP avança depois de uma cópia ou de um preenchimento bem-sucedido no navegador, e o novo valor é salvo imediatamente.

As regras de associação do navegador usam palavras-chave em vez do nome completo do host. As regras são separadas por vírgulas; todas as palavras de uma regra precisam corresponder. Endereços IPv4 e IPv6 são aceitos.

## Backup e exportação

O backup WebDAV é criptografado no dispositivo com a senha mestra antes do envio. Cada versão fica em um arquivo separado com data e hora. O serviço de armazenamento não consegue ler os segredos das contas.

É possível exportar um QR `otpauth://` individual, um QR de migração do Google Authenticator com todas as contas ativas ou um arquivo JSON sem criptografia. O JSON contém os segredos completos e deve ser tratado como informação confidencial. Contas na lixeira não são exportadas.

## Segurança

- O cofre usa criptografia AES-256-GCM.
- A chave é derivada com PBKDF2-HMAC-SHA-256 e um salt próprio para cada cofre.
- A senha mestra não é enviada ao O2FA, WebDAV, GitHub ou serviços de análise.
- As credenciais WebDAV permanecem no dispositivo e não são incluídas nos backups remotos.
- O preenchimento no navegador exige uma ação explícita e nunca envia o formulário.
- O modo sem expiração guarda dados de desbloqueio no dispositivo e deve ser usado apenas em dispositivos pessoais confiáveis.

Mantenha os códigos de recuperação separados e offline.

## Desenvolvimento e licença

```bash
pnpm check
pnpm test
pnpm mobile:check
```

Consulte o [README em inglês](../../README.md#development) para mais detalhes. O2FA é distribuído sob a [licença Apache 2.0](../../LICENSE).
