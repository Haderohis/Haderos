# HadeParty — Documentation codebase

App disponible sur `haderos.com/party` (prod) · `localhost:5175` (dev).

## Stack technique

- **Framework** : React 18.3 + Vite
- **Routing** : React Router DOM v6 — `basename={import.meta.env.BASE_URL}`
- **Styling** : Tailwind CSS + PostCSS
- **Backend/BDD** : Supabase — **même projet que HadeTools** (compte partagé via `@haderos/auth`)
- **Langue UI** : Français

## Structure des fichiers

```
src/
├── App.jsx                  # Routes (basename dynamique via import.meta.env.BASE_URL)
├── main.jsx                 # Point d'entrée
├── index.css                # Tailwind + reset
├── components/
│   └── PartyLogo.jsx
└── pages/
    ├── Home.jsx             # Placeholder + état connecté/déconnecté
    ├── Login.jsx            # <LoginPage> de @haderos/auth
    └── ResetPassword.jsx    # <ResetPasswordPage> de @haderos/auth
public/
└── .htaccess    # SPA fallback Apache (RewriteBase /party/)
```

## Routes

| Path | Page | Protégée |
|---|---|---|
| `/` | Home | Non |
| `/login` | Connexion / inscription (partagée) | Non |
| `/reset-password` | Nouveau mot de passe | Non |

Pour protéger une page : `import { ProtectedRoute } from '@haderos/auth'`.

## Contenu actuel

Page placeholder "en construction" avec connexion partagée — à développer.

## Palette de couleurs

Identique au reste du projet Haderos :

| Variable | Valeur | Usage |
|---|---|---|
| Primary | `#6c63ff` | Boutons, accents |
| Dark text | `#211738` | Texte principal |
| Light bg | `#f6f4f9` | Fond de page |
| Muted | `#736694` | Texte secondaire |
| Soft purple | `#f2edfa` | Fonds de chips |
| Accent purple | `#a49ffe` | Décoratifs |

## Conventions de style

Même conventions que HadeTools — voir `apps/tools/CLAUDE.md` pour la référence complète.

## Vite config

- `base: command === 'build' ? '/party/' : '/'`
- Port dev : `5175`

## Supabase

**Même projet Supabase que HadeTools** : un seul compte pour toutes les apps (voir `CLAUDE.md` racine, section Authentification partagée). Variables dans `apps/party/.env.local` (mêmes valeurs que `apps/tools/.env.local`, voir `.env.example`) :
```
VITE_SUPABASE_URL=...
VITE_SUPABASE_ANON_KEY=...
```
Client : `import { supabase, useAuth } from '@haderos/auth'`. Préfixer les tables de party par `party_` pour ne pas mélanger avec celles de tools ; la table `profiles` est commune.

## Schéma base de données

À définir selon les fonctionnalités de gestion d'événements.
