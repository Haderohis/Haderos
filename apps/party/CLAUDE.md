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
├── lib/
│   ├── ui.jsx               # Icônes, Avatar, Header, Badge, thèmes (dégradés), formats de date, classes communes
│   └── questions.js         # Questions « Qui pourrait… », actions / vérités
├── components/
│   ├── PartyLogo.jsx
│   ├── BottomSheet.jsx      # copie de celui de tools
│   └── EventSheet.jsx       # Modal du bas en 3 étapes (nom → date/lieu/heure/thème → options), création et modification
└── pages/
    ├── Soirees.jsx          # Mes soirées (à venir / passées) + menu (déconnexion)
    ├── Invite.jsx           # Invitation publique /i/:code (RSVP, redirige vers /login si besoin)
    ├── event/
    │   ├── EventLayout.jsx  # Charge soirée + participants, onglets, partage du lien → <Outlet context>
    │   ├── Infos.jsx        # Infos, ma réponse, participants, modifier/supprimer/quitter
    │   ├── Apports.jsx      # Qui ramène quoi (temps réel)
    │   ├── Couchage.jsx     # Couchages déclarés par l'orga, chacun réserve sa place (temps réel)
    │   ├── Jeux.jsx         # Liste des jeux
    │   ├── QuiPourrait.jsx  # Jeu multi-téléphones (votes en temps réel) + GameShell
    │   └── ActionVerite.jsx # Jeu local sur un téléphone
    ├── free/                # Jeux sans soirée (menu › Jouer sans soirée) : joueurs saisis à la main, gardés en localStorage (party_free_players)
    │   ├── FreeGames.jsx    # Liste des joueurs + jeux
    │   ├── FreeQuiPourrait.jsx  # « Qui pourrait… » sur un téléphone : on se le passe pour voter
    │   └── FreeActionVerite.jsx
    ├── Login.jsx / ResetPassword.jsx   # écrans partagés de @haderos/auth
supabase/
└── party_migration.sql      # schéma complet (tables party_*, RLS, fonctions) à lancer une fois
```

## Routes

| Path | Page | Protégée |
|---|---|---|
| `/` | Mes soirées | Oui |
| `/i/:code` | Invitation (aperçu lisible sans compte) | Non |
| `/e/:id` (+ `apports`, `couchage`, `jeux`, `jeux/qui-pourrait`, `jeux/action-verite`) | Soirée | Oui |
| `/jeux` (+ `qui-pourrait`, `action-verite`) | Jeux sans soirée | Oui |
| `/login`, `/reset-password` | Auth partagée | Non |

Une invitation ouverte sans être connecté garde le code dans `localStorage` (`party_pending_invite`) : après connexion ou confirmation d'e-mail, Mes soirées renvoie vers l'invitation.

## Schéma base de données

Voir `supabase/party_migration.sql`. Tables : `party_events` (code d'invitation, options apports/couchage/jeux), `party_members` (rôle organizer/guest, rsvp yes/maybe/no, `display_name` copié du profil), `party_items`, `party_beds`, `party_bed_spots` (une place par personne, capacité vérifiée par trigger), `party_game_rounds`, `party_game_votes`.

- RLS : on ne voit une soirée et ses données que si on en est membre (`party_is_member`). On devient membre seulement via `rpc('party_join', { code, answer })` ; le créateur est ajouté comme organisateur par trigger.
- `rpc('party_invite_preview', { code })` est accessible sans compte (aperçu de l'invitation).
- Temps réel activé sur items, bed_spots, game_rounds, game_votes.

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
