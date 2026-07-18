# O2FA

**One for 2FA.**

[English](../../README.md) · [简体中文](README.zh-CN.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · [Русский](README.ru.md) · [Español](README.es.md) · [Français](README.fr.md) · [Deutsch](README.de.md) · [Português](README.pt-BR.md)

O2FA est une application d'authentification open source pour les navigateurs et Android. Elle conserve les comptes TOTP et HOTP dans un coffre local chiffré, prend en charge les sauvegardes WebDAV chiffrées et retrouve les comptes à partir d'un domaine ou d'une adresse IP.

![Extension O2FA pour navigateur](../../apps/extension/store-assets/o2fa-store-screenshot-1280x800.png)

> O2FA est encore en version préliminaire. Jusqu'à la publication d'une version stable, conservez vos codes de récupération ainsi qu'une autre copie vérifiée de chaque compte 2FA important.

## Fonctionnalités

- TOTP et HOTP, SHA-1 / SHA-256 / SHA-512, codes à 6 ou 8 chiffres.
- Lecture de QR depuis la page courante, la caméra ou une image, et saisie manuelle des secrets Base32.
- Importation et exportation des QR de migration Google Authenticator contenant plusieurs comptes.
- Chiffrement local par mot de passe principal et AES-256-GCM.
- Déverrouillage Android avec la biométrie du système et Android Keystore.
- Remplissage automatique Android des identifiants et mots de passe dans les applications et navigateurs compatibles.
- Sauvegardes WebDAV versionnées, sauvegarde automatique, restauration et suppression à distance.
- Corbeille avec possibilité de restauration pendant sept jours.
- Interface en anglais, chinois simplifié, japonais, coréen, russe, espagnol, français, allemand et portugais du Brésil.

## Plateformes

| Client | État | Fonctions principales |
| --- | --- | --- |
| Extension Chrome / Edge / Firefox | Version préliminaire | Association aux sites, copie, remplissage, QR et WebDAV |
| Application Android | Version préliminaire | Remplissage automatique système, caméra et images, biométrie, export de fichiers, WebDAV et mises à jour |

Les deux clients utilisent le même modèle de compte et le même format de sauvegarde chiffrée. Une sauvegarde créée sur l'un peut être restaurée sur l'autre avec le même mot de passe principal.

## Installation depuis les sources

L'extension nécessite Node.js 20 ou une version ultérieure, ainsi que pnpm.

```bash
pnpm install
pnpm build
```

Ouvrez `chrome://extensions` ou `edge://extensions`, activez le mode développeur, choisissez le chargement d'une extension non empaquetée, puis sélectionnez `apps/extension/dist/chrome-mv3`.

Pour Firefox 115 ou une version ultérieure, exécutez `pnpm build:firefox`, ouvrez `about:debugging#/runtime/this-firefox`, chargez un module complémentaire temporaire et sélectionnez `apps/extension/dist/firefox-mv3/manifest.json`. Le module temporaire est supprimé à la fermeture de Firefox ; une signature Mozilla est requise pour la distribution normale.

La compilation Android nécessite également Rust, le SDK Android, le NDK et les outils Tauri 2.

```bash
pnpm install
pnpm mobile:check
pnpm mobile:build:android
```

La version minimale d'Android est l'API 28.

## Utilisation

Un mot de passe principal est créé au premier démarrage. Il n'est jamais envoyé à un serveur et ne peut pas être récupéré par le projet. Le coffre peut se verrouiller au redémarrage du navigateur ou de l'application, ou rester déverrouillé sur un appareil de confiance jusqu'au verrouillage manuel.

O2FA accepte les QR standard `otpauth://totp/` et `otpauth://hotp/`. Le compteur HOTP avance après une copie ou un remplissage réussi dans le navigateur, puis sa nouvelle valeur est enregistrée immédiatement.

Les règles d'association du navigateur utilisent des mots-clés plutôt que le nom d'hôte complet. Les règles sont séparées par des virgules ; tous les mots d'une même règle doivent correspondre. Les adresses IPv4 et IPv6 sont prises en charge.

## Sauvegarde et exportation

Une sauvegarde WebDAV est chiffrée sur l'appareil avec le mot de passe principal avant son envoi. Chaque version est stockée dans un fichier distinct horodaté. Le service de stockage ne peut pas lire les secrets des comptes.

Formats d'exportation :

- QR `otpauth://` standard pour un compte ;
- QR de migration Google Authenticator contenant tous les comptes actifs ;
- fichier JSON non chiffré contenant les secrets complets.

Le fichier JSON n'est pas protégé par le mot de passe principal et doit être traité comme une donnée sensible. Les comptes placés dans la corbeille ne sont pas exportés.

## Sécurité

- Le coffre est chiffré avec AES-256-GCM.
- La clé est dérivée avec PBKDF2-HMAC-SHA-256 et un sel propre à chaque coffre.
- Le mot de passe principal n'est envoyé ni à O2FA, ni à WebDAV, ni à GitHub, ni à un service d'analyse.
- Les identifiants WebDAV restent sur l'appareil et ne sont pas inclus dans les sauvegardes distantes.
- Le remplissage dans le navigateur exige une action explicite et ne soumet jamais le formulaire.
- Le mode sans expiration conserve des données de déverrouillage sur l'appareil ; utilisez-le uniquement sur un appareil personnel de confiance.

Conservez les codes de récupération séparément et hors ligne.

## Développement et licence

```bash
pnpm check
pnpm test
pnpm mobile:check
```

Consultez le [README anglais](../../README.md#development) pour plus de détails. O2FA est distribué sous [licence Apache 2.0](../../LICENSE).
