# Haderos — Monorepo

## Structure

```
haderos/
├── apps/
│   ├── tools/       # haderos.com/tools — app outils du quotidien (React + Supabase)
│   ├── portfolio/   # haderos.com — portfolio vitrine (React, pas de BDD)
│   └── party/       # haderos.com/party — gestion d'événements (React + Supabase partagé)
├── packages/
│   └── auth/        # @haderos/auth — client Supabase, useAuth, écrans connexion/inscription partagés
├── server/
│   └── api/         # haderos.com/api — PHP sur o2switch (photos stockées sur le serveur)
├── scripts/
│   └── deploy.js    # fusionne les 3 dist/ + server/ en un dossier deploy/ pour o2switch
└── package.json     # workspaces npm + scripts racine
```

Chaque app a son propre `CLAUDE.md` avec la documentation détaillée.

## Stack commune

- **Framework** : React 18.3 + Vite
- **Styling** : Tailwind CSS + PostCSS
- **Hébergement** : Apache / o2switch (cPanel)
- **Langue UI** : Français

## Palette de couleurs partagée

| Variable | Valeur | Usage |
|---|---|---|
| Primary | `#6c63ff` | Boutons, accents, badges |
| Dark text | `#211738` | Texte principal |
| Light bg | `#f6f4f9` | Fond de page |
| Muted | `#736694` | Labels, texte secondaire |
| Soft purple | `#f2edfa` | Fonds de champs, chips |
| Accent purple | `#a49ffe` | Placeholders, décoratifs |

## Commandes

```bash
# Dev — chaque app sur son propre port
npm run dev              # lance les 3 apps en parallèle
npm run dev:portfolio    # localhost:5173
npm run dev:tools        # localhost:5174
npm run dev:party        # localhost:5175

# Build prod
npm run build            # build les 3 apps
npm run build:tools
npm run build:portfolio
npm run build:party

# Déploiement
npm run deploy           # génère deploy/ prêt à uploader sur o2switch
```

## Authentification partagée (`packages/auth`)

Un seul compte Haderos pour toutes les apps : tools et party utilisent le **même projet Supabase** et le workspace `@haderos/auth`.

- Exporte : `supabase`, `appUrl()`, `useAuth()`, `<ProtectedRoute>`, `<LoginPage logo appName>`, `<ResetPasswordPage logo appName>`.
- **Pourquoi la session est partagée** : les apps sont des *chemins* du même domaine (`/`, `/tools/`, `/party/`), donc la même origine. La session Supabase est dans `localStorage` (clé `sb-<ref>-auth-token`), qui est lié à l'origine et pas au chemin : se connecter sur `/tools/` connecte aussi `/party/`, et la déconnexion vaut partout.
- Ne pas changer le `storageKey` du client : ça déconnecterait tout le monde.
- Si un jour une app passe sur un vrai **sous-domaine** (ex. `party.haderos.com`), le `localStorage` ne sera plus partagé : il faudra passer à un stockage par cookies sur `.haderos.com` (ex. `@supabase/ssr` `createBrowserClient` avec `cookieOptions.domain`).
- Inscription : `emailRedirectTo` = URL de l'app courante ; mot de passe oublié → `<app>/reset-password`. Chaque app qui a de l'auth doit donc avoir les routes `/login` et `/reset-password`.
- Une nouvelle app qui utilise le package doit : dépendre de `"@haderos/auth": "*"`, ajouter `'../../packages/auth/src/**/*.{js,jsx}'` au `content` Tailwind, et avoir un `.env.local` avec les mêmes `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` que tools.
- Config Supabase (dashboard → Authentication → URL Configuration) : Redirect URLs doivent inclure `https://haderos.com/**` (et `http://localhost:5174/**`, `http://localhost:5175/**` pour le dev).

## Photos sur le serveur (`server/api/photos.php`)

Les photos de tools (Timeline, Voyage) sont stockées chez l'utilisateur, pas dans Supabase : **dans son Nextcloud**, directement dans `/Photos-site/<uid>_<uuid>.jpg` (visibles dans l'onglet Photos ; ancien emplacement `/HadeTools/<uid>/` encore lu et déplacé par `to_nextcloud`) quand il est relié dans l'onglet Photos (demande 2026-12-19 : « toutes les photos dans le Nextcloud »), sinon sur le disque o2switch. Lecture : disque d'abord, puis Nextcloud.

- Disque : **hors de `public_html`**, `~/haderos-photos/<id utilisateur>/<uuid>.jpg` (jamais touchés par le déploiement FTP). Clé de signature créée toute seule dans `~/haderos-photos/.secret`.
- **Originaux gardés** (demande 2026-12-20) : Timeline / Voyage envoient le fichier d'origine (JPEG/PNG/WebP ≤ 20 Mo ; sinon 2048 px). Les liens signés ont `&d=1` → `view` renvoie l'aperçu Nextcloud 2048 px (`core/preview.png?file=`), repli sur l'original ; sans `&d=1` (bouton Télécharger) = l'original.
- En base, une photo = `hd:<uid>/<uuid>.jpg`. Les anciennes `sb:` (bucket Supabase) et `data:` (base64) s'affichent toujours ; Paramètres → Stockage (retiré de l'écran le 2026-12-21, `StorageSection.jsx`) les déplace (vers Nextcloud s'il est relié), et déplace les photos du disque vers Nextcloud (`to_nextcloud`). Le préfixe `<uid>_` sert à n'attribuer à un compte que ses photos (jamais les photos perso du dossier).
- Connexion vérifiée par PHP auprès de Supabase (`/auth/v1/user`) ; droit de voir une photo d'un autre = la lire via `timeline_moments` / `trips` / `trip_items` avec le jeton de la personne (RLS).
- `deploy.js` génère `deploy/api/config.php` (URL + clé anon Supabase) depuis les variables `VITE_SUPABASE_*`.
- En dev (pas de PHP), les nouvelles photos retombent sur Supabase. `VITE_PHOTO_API=https://haderos.com/api/photos.php` pour viser la prod.

## Onglet Photos ↔ Nextcloud (`server/api/nextcloud.php`)

Onglet à part du menu (`/tools/photos`, pas dans l'Agenda : demande utilisateur) : les photos du Nextcloud de l'utilisateur (inclus dans son offre o2switch), dossier par dossier, + ajout.

- **Limité au dossier `/Photos-site`** (const `ROOT`, ses sous-dossiers compris) et aux fichiers dont l'utilisateur est **propriétaire** (`oc:owner-id`, les partages reçus sont masqués). Demande utilisateur 2026-12-19.
- **Supprimer** : bouton en bas de la photo plein écran (2e touche = confirmer) → `delete` (fichier dont il est propriétaire, va dans la corbeille Nextcloud). Une photo de l'app est aussi retirée de la Timeline / du voyage qui l'utilise (lignes à lui seulement).
- **Filtres** (demande 2026-12-20) : provenance (Photos / Timeline / Voyages, d'après les `hd:` utilisés) et date de **prise de vue** : `list` renvoie `taken` (Nextcloud `nc:metadata-photos-original_date_time`, sinon EXIF lu sur les 128 premiers Ko du JPEG, cache `~/haderos-photos/taken.json`, ~6 s max par appel). Tri par date de prise de vue.
- **Pastille** en haut à gauche des miniatures : Timeline ou avion (voyage) pour les photos de l'app utilisées quelque part (recherche `hd:` dans `timeline_moments`, `trips`, `trip_items`).

- **Tous les comptes** (choix utilisateur 2026-12-19 : « ton Nextcloud, un dossier par compte ») : le propriétaire voit `/Photos-site` ; chaque autre compte a son dossier `/HadeTools-comptes/<uid>` (créé au 1er passage) et ne voit que lui. Leurs photos de l'app vont aussi là (`photos.php` `nc_path`).
- **Partage** photo par photo (icône de partage en plein écran ou en sélection, fenêtre commune `components/Share.jsx`) → `~/haderos-photos/shares.json` (owner, path, fileid, with[]). Onglet « Partagées avec moi » (`shared`). Supprimer une photo retire ses partages.
- Connexion faite dans l'onglet (adresse, identifiant, **mot de passe d'application** Nextcloud). Rangée dans `~/haderos-photos/nextcloud.json` (0600), jamais renvoyée au navigateur. Le compte Haderos qui relie Nextcloud en devient le propriétaire (seul à pouvoir le déconnecter). Remise à zéro : menu ⋯ → Déconnecter, ou supprimer le fichier dans cPanel.
- PROPFIND WebDAV pour lister, `index.php/core/preview` pour les miniatures (256) et l'affichage (2048, gère le HEIC), GET WebDAV pour l'original, PUT pour l'ajout (jamais d'écrasement : « nom (2).jpg »). Images servies par liens signés HMAC (~1 h).
- `_nextcloud.php` : accès WebDAV partagé avec `photos.php`. `_common.php` : fonctions partagées (auth Supabase, réponse JSON, clé de signature) ; les `_*.php` et `config.php` sont interdits en accès direct (`.htaccess`).

## Guide TFT (`server/api/guide.php`)

Compos, objets et augments TFT lus chez OP.GG (MCP public), gardés 3 h dans `~/haderos-photos/guide/`, réservés aux comptes connectés. Détails : `apps/tools/CLAUDE.md` « Guide TFT ».

## Base Vite (conditionnel dev/prod)

Chaque app utilise `base: command === 'build' ? '/xxx/' : '/'` dans son `vite.config.js` pour que les assets soient préfixés correctement en prod sans casser le dev local.

## Déploiement (o2switch)

`npm run build && npm run deploy` génère :
```
deploy/
├── index.html        ← portfolio
├── assets/
├── api/              ← PHP (photos)
├── tools/            ← app tools complète
└── party/            ← app party complète
```
Uploader le contenu de `deploy/` à la racine du domaine via cPanel File Manager.
