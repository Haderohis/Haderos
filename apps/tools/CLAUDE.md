# HadeTools — Documentation codebase

App disponible sur `haderos.com/tools` (prod) · `localhost:5174` (dev).

## Stack technique

- **Framework** : React 18.3 + Vite
- **Routing** : React Router DOM v6 — `basename={import.meta.env.BASE_URL}`
- **Styling** : Tailwind CSS + PostCSS
- **Backend/BDD** : Supabase (PostgreSQL + Auth + Storage)
- **Mobile** : PWA installable (voir plus bas) · Capacitor (Android/iOS) configuré mais pas utilisé
- **Drag & drop** : @dnd-kit
- **Design** : thème **Kaizen** par défaut (fond noir, cartes `#0E0E10`, bordures `#1C1C1F`, accent dégradé « aurore », police Inter Tight, boutons pilule). Deuxième thème au choix dans Paramètres : **Ciel doré** (2026-12-23, voir « Système de thèmes »). Thèmes Violet et Cottagecore (glassmorphism clair) toujours dans le CSS, mais plus sélectionnables depuis 2026-12-21.
- **Couleurs = tokens de thème** (`src/styles/index.css`, `[data-theme]`) : `bg-base`, `bg-surface` (cartes), `bg-elevated` (menus, modales), `border-line`, `border-line-strong`, `bg-soft` (champs), `text-dark` / `text-muted` / `text-accent`, `bg-primary` + `text-on-primary`, `bg-scrim`, `bg-aurora` / `text-aurora`. Ne pas écrire de couleurs en dur (`bg-white`, `#6c63ff`…) : elles cassent le thème sombre.

## Routes

| Path | Page | Protégée |
|---|---|---|
| `/` | Home | Non |
| `/login` | Login | Non |
| `/health` | Santé (connexions, sommeil, poids, pas) | Oui |
| `/withings` | Retour d'autorisation de la balance Withings | Non (gère la connexion elle-même) |
| `/fitbit` | Retour d'autorisation Google (Fitbit) | Non (gère la connexion elle-même) |
| `/checklist` | Checklist | Non |
| `/expenses` | Dépenses | Non |
| `/settings` | Paramètres | Non |
| `/collection` | Collection | Oui |
| `/dashboard` | Dashboard | Oui |
| `/sport` | Sport | Oui |
| `/calendar` | Calendrier | Oui |
| `/kitchen` | Cuisine (frigo, courses, repas) | Oui |
| `/impression-3d` | Impression 3D (impressions, filament, entretien) | Oui |
| `/langues` | Langues (un mot par jour, coréen et japonais) | Oui |
| `/timeline` | Timeline (moments de vie partageables) | Oui |
| `/travel` | Voyage (globe + frise des voyages, onglet de l'Agenda) | Oui |
| `/travel/:id` | Détail d'un voyage (jour par jour) | Oui |
| `/goals` | Liste des objectifs (entrée « Objectifs » du menu) | Oui |
| `/goals/:id` | Objectif (écran selon le type, ex. Challenge TFT) | Oui |
| `/goals/:id/guide` | Guide TFT « Lancer une game » | Oui |

## Structure des fichiers

```
src/
├── App.jsx                  # Définition des routes
├── main.jsx                 # Point d'entrée
├── pages/
│   ├── Home.jsx
│   ├── Login.jsx            # <LoginPage> de @haderos/auth
│   ├── ResetPassword.jsx    # <ResetPasswordPage> de @haderos/auth
│   ├── Checklist.jsx        # Deux modes : Worklist (DnD, filtres, tags, liens) + Checklist (groupes simples, persistant)
│   ├── Expenses.jsx         # Dépenses partagées + remboursements
│   ├── Settings.jsx         # Profil, onglets, partage global
│   ├── Dashboard.jsx
│   ├── Collection.jsx       # Collection perso (mangas + comics) avec partage
│   ├── Sport.jsx            # Suivi sport : calendrier semaine, exercices, séries
│   ├── Calendar.jsx         # Calendrier partagé : événements perso/partagés, vues mois ; sous le jour sélectionné, cartes Kaizen façon TomorrowCard de l’accueil : EventCard (pastille couleur de l’événement, kicker heure/période, actions rondes ; ancien rendu gardé pour Cottagecore) et encart sport (SportDayCard : SEULEMENT les muscles ciblés, ex. « Pectoraux · Cardio », → /sport ; l’utilisateur l’a voulu très simple) si une séance terminée existe ce jour-là
│   ├── Kitchen.jsx          # Cuisine : frigo (stock), liste de courses, repas
│   └── Timeline.jsx         # Timeline : moments de vie (film, série, activité, jeu, livre), partage
├── components/
│   ├── AppHeader.jsx        # Header partagé (menu + notifications) — prop titleExtra
│   ├── Drawer.jsx           # Menu navigation latéral (fixed, nav scrollable)
│   ├── BottomSheet.jsx      # Modal overlay réutilisable
│   ├── FormFields.jsx       # TextField, DateField, SelectField, FieldLabel…
│   ├── NotificationBell.jsx # Cloche + panel notifications (partage accept/refus)
│   ├── RestTimer.jsx        # Timer de récupération 90s avec bip sonore
│   ├── ToolsLogo.jsx        # Logo utilisé par Login / ResetPassword
│   └── ProtectedRoute.jsx   # Ré-exporte celui de @haderos/auth
├── hooks/
│   ├── useAuth.js           # Ré-exporte useAuth de @haderos/auth (auth partagée)
│   ├── useProfile.js        # Prénom/nom/display_name depuis Supabase
│   ├── useNotifications.js  # Abonnement temps réel + acceptShare/declineShare
│   ├── useMangaSearch.js    # Recherche manga via AniList (debounce, abort, 10 s max)
│   └── useComicsSearch.js   # Recherche comics via Open Library API (debounce + abort)
├── lib/
│   ├── supabase.js          # Ré-exporte le client de @haderos/auth (même projet pour toutes les apps)
│   └── date.js              # Utilitaire toDateStr() partagé (évite décalage timezone)
supabase/
├── expenses_migration.sql
├── manga_collection_migration.sql
├── manga_collection_add_ongoing.sql
├── manga_collection_owned_as_array.sql
├── manga_collection_add_category.sql   # ALTER: ajoute colonne category text default 'Mangas'
├── manga_collection_volume_owner.sql   # set_partner_volume() (cocher un tome pour l'autre)
├── manga_collection_cover.sql          # set_collection_cover() (pochette commune)
├── manga_collection_places.sql         # places text[] + set_collection_places() (mur d'étagères)
├── collection_shares_migration.sql     # Table collection_shares + policy shared_collection_read
├── collection_shares_recipient_delete.sql  # Policy: recipient peut supprimer un partage
├── sport_migration.sql                 # Tables sport_sessions, sport_exercises, sport_sets + RLS
├── sport_add_muscle.sql                # ALTER sport_exercises ADD COLUMN muscle text
├── sport_templates_migration.sql       # Table sport_templates (séances types) + RLS
├── kitchen_migration.sql               # Tables pantry_items, shopping_items, meals + RLS
├── print3d.sql                         # Tables print_spools, print_jobs, print_maintenance, bambu_accounts (Impression 3D) + RLS
├── functions/bambu-sync/index.ts       # Edge Function : compte Bambu Lab (historique, état, lumière), sans secret
├── timeline_migration.sql              # Table timeline_moments + RLS (lecture si partagé)
├── timeline_photo.sql                  # ALTER timeline_moments ADD COLUMN photo text
├── travel_migration.sql                # Tables trips + trip_items (Voyage) + RLS (can_access_trip)
├── travel_flights.sql                  # ALTER trips : flights jsonb + country_dates jsonb
├── goals_migration.sql                 # Tables goals + tft_games (objectifs, reviews TFT) + RLS
├── goals_riot_sync.sql                 # tft_games : parties importées de Riot (review/rang facultatifs)
├── goals_sets_champions.sql            # tft_games.set_number + units (champions), un objectif par type
├── functions/tft-sync/index.ts         # Edge Function : import des parties TFT (secret RIOT_API_KEY)
├── checklist_items_migration.sql       # Table checklist_items (mode Checklist de /checklist)
├── checklist_items_share.sql           # ALTER: ajoute is_shared + RLS shared_select/update
├── checklist_separate_checks.sql       # ALTER: ajoute done_shared boolean DEFAULT false
├── checklist_linked_items.sql          # ALTER: ajoute is_linked boolean DEFAULT false + update RLS
├── calendar_migration.sql              # Tables calendar_shares + calendar_events + RLS
├── calendar_add_end_date.sql           # ALTER calendar_events ADD COLUMN end_date date NULL
├── calendar_shared_read_fix.sql        # Recrée policy shared_read sans filtre is_shared
└── presentiel_migration.sql            # Table presentiel_days + RLS
```

## Schéma base de données (Supabase)

### `profiles`
`id` · `first_name` · `last_name` · `display_name` — lié à `auth.users`

### `tasks`
`id` · `label` · `group_name` · `tags` (JSON) · `due_date` · `done` · `completed_at` · `position` · `jira_url` · `figma_url`

### `checklist_items`
`id` · `user_id` · `label` · `group_name` · `done` (bool) · `done_shared` (bool, default false) · `is_shared` (bool, default false) · `is_linked` (bool, default false) · `item_date` (date) · `position` (int) · `created_at`
- `done` = coche du créateur de l'item ; `done_shared` = coche de l'autre personne
- `is_linked` = si true, cocher l'item met `done` ET `done_shared` à la même valeur
RLS : `checklist_own_all` (CRUD par `user_id`) · `checklist_shared_select` (SELECT si `is_shared=true` et `collection_shares` accepté) · `checklist_shared_update` (UPDATE idem, couvre `done_shared` + `is_linked`)
- Tâches persistantes sans filtre de date — supprimées uniquement manuellement
- Groupes gérés côté client dans `localStorage('ck_groups')` — existent même vides
- Suppression de groupe possible même avec des tâches non cochées
- Migrations : `checklist_items_share.sql` · `checklist_separate_checks.sql` · `checklist_linked_items.sql`

### `expenses`
`id` · `amount` · `description` · `payer_id` · `debtor_id` · `created_by` · `expense_date` (date) · `tags` (text[]) · `created_at`
RLS : SELECT par `payer_id` ou `debtor_id` ; INSERT par `created_by` ; UPDATE par `payer_id` ou `debtor_id` ; DELETE par `created_by`.

### `reimbursements`
`id` · `expense_id` · `reimbursed_by` · `amount` · `reimbursement_date` · `created_at`
RLS : SELECT/INSERT si lié à une dépense accessible. DELETE si payer ou debtor de la dépense.

### `notifications`
`id` · `user_id` · `type` · `message` · `read` · `data` (jsonb) · `created_at`
Types : `timeline_shared` (message simple) · `new_expense` · `reimbursement` · `collection_share_request` · `collection_share_accepted` · `calendar_share_request` · `calendar_share_accepted` · `calendar_event_shared` · `calendar_reminder` (message simple)
- `collection_share_request` / `calendar_share_request` : `data = { share_id, owner_id, recipient_name }`
- `calendar_event_shared` : message simple, pas de `data`
RLS : SELECT/UPDATE par `user_id` ; INSERT par tout utilisateur authentifié.

### `manga_collection`
`id` · `user_id` · `mal_id` (int) · `title` · `total_volumes` (int, null si inconnu) · `owned_volumes` (int[]) · `cover_url` (text, peut être base64) · `ongoing` (bool) · `category` (text default 'Mangas') · `created_at`
Contrainte unique : `(user_id, mal_id)`
`places` (text[], migration `manga_collection_places.sql`) : cases du mur d'étagères où la série est rangée, identifiants de `src/lib/shelves.js` (ne pas les renommer). Écrit par la fonction SQL `set_collection_places(p_mal_id, p_places)` sur la ligne de chacun des deux comptes (même mur). Le mur montre les séries de toutes les catégories (`elsewhere` dans Collection.jsx). Affiché sous les tomes dans la fiche (`components/ShelfWall.jsx`) : le mur est dessiné, mesures estimées d'après des photos. Règles de l'utilisateur : un montant dépasse toujours au-dessus et en dessous de sa planche ; une planche s'arrête à ses montants. Dans la liste, une série avec des tomes mais sans emplacement porte la pastille « À ranger ». Après un ajout, la fiche de la série s'ouvre toute seule (`added` dans Collection.jsx) et descend jusqu'à l'emplacement s'il n'est pas choisi.
RLS : CRUD par `user_id` + policy `shared_collection_read` (select si partage accepté)

### `collection_wishlist`
`id` · `user_id` · `title` · `category` (text default 'Mangas') · `created_at`
RLS : CRUD par `user_id`.

### `collection_shares`
`id` · `owner_id` · `shared_with_id` · `status` (pending/accepted/declined) · `created_at`
Contrainte unique : `(owner_id, shared_with_id)`
RLS : owner peut select/insert/delete ; recipient peut select/update/delete
- À l'acceptation, un partage inverse est créé automatiquement (bidirectionnel)

### `calendar_shares`
`id` · `owner_id` · `shared_with_id` · `status` (pending/accepted/declined) · `created_at`
Contrainte unique : `(owner_id, shared_with_id)`
RLS : owner peut select/insert/delete ; recipient peut select/update/delete
- Même pattern bidirectionnel que `collection_shares`

### `calendar_events`
`id` · `user_id` · `title` · `event_date` (date) · `end_date` (date, nullable) · `start_time` (time, nullable) · `color` (text, nullable) · `is_shared` (bool) · `created_at`
RLS : `owner_all` (CRUD par `user_id`) + `shared_read` (SELECT si partage accepté — tous les events visibles, pas seulement `is_shared=true`)
- `is_shared = true` signifie "le partenaire participe" (affichage différencié), pas "le partenaire peut voir"
- Tous les events sont visibles par le partenaire qui a un partage accepté

### `health_logs`
`id` · `user_id` · `log_date` (date, jour du réveil) · `bed_time` (time) · `wake_time` (time) · `sleep_minutes` (int) · `weight_kg` (numeric) · `muscle_kg` (numeric) · `fat_kg` (numeric, kg) · `is_recovery` (bool) · `created_at` · `updated_at`
Contrainte unique : `(user_id, log_date)` · RLS : CRUD par `user_id` · Migrations : `supabase/health_logs_migration.sql` (complète) · `health_logs_add_columns.sql` (colonnes ajoutées après coup). Le front lit avec `select('*')` pour rester valide si une colonne n'est pas encore migrée.

### `withings_accounts`
`user_id` (PK) · `access_token` · `refresh_token` · `expires_at` · `last_update` · `last_sync` · `created_at`
RLS sans aucune policy : lue et écrite seulement par la fonction `withings-sync` (service_role). Migration : `supabase/withings.sql`.

#### Balance Withings → `health_logs` (demande utilisateur 2026-12-23)
- Fonction `withings-sync` (secrets `WITHINGS_CLIENT_ID`, `WITHINGS_CLIENT_SECRET`), appelée par `lib/withings.js` (code commun aux connexions : `lib/connection.js`, page de retour `components/ConnectionReturn.jsx`) : à l'ouverture de l'accueil et au retour dans l'app (10 min minimum entre deux demandes à Withings), et par « Actualiser » dans `ConnectionsBar` (Santé → Connexions). Un compte Withings par utilisateur. Pas de webhook.
- Adresse de retour à déclarer chez Withings, à l'identique : `https://haderos.com/tools/withings`.
- Première connexion : 1 an d'historique, sans remplacer les valeurs saisies à la main. Ensuite, une nouvelle pesée remplace la valeur du jour ; la dernière pesée du jour gagne. Une correction à la main faite après l'import reste (seules les mesures nouvelles sont relues).
- Mesures `attrib = 1` (la balance hésite entre deux personnes) ignorées.

### `fitbit_accounts`
`user_id` (PK) · `access_token` · `refresh_token` · `expires_at` · `last_sync` · `created_at`
RLS sans aucune policy, comme `withings_accounts`. Migrations : `supabase/fitbit.sql`, qui ajoute aussi `health_logs.steps` et `health_logs.fitbit_sleep_minutes`, puis `supabase/fitbit_sleep.sql` (`health_logs.sleep_detail`).

#### Google Fitbit → `health_logs` (demande utilisateur 2026-12-23)
- Fonction `fitbit-sync` (secrets `GOOGLE_HEALTH_CLIENT_ID`, `GOOGLE_HEALTH_CLIENT_SECRET`), API Google Health v4 (l'ancienne API web Fitbit est remplacée). Description complète de l'API : `https://health.googleapis.com/$discovery/rest?version=v4`. Même rythme que Withings.
- Adresse de retour à déclarer chez Google, à l'identique : `https://haderos.com/tools/fitbit`.
- Pas : `steps/dataPoints:dailyRollUp` (90 jours max par demande). Sommeil : `sleep/dataPoints:reconcile` (25 par page), sommeil principal du jour du réveil, siestes ignorées ; durée = temps endormi, sans les éveils.
- Première connexion : 1 an. Ensuite les 3 jours avant la dernière synchro sont relus (données en retard, nuits recalculées).
- **Une nuit saisie ou corrigée à la main n'est jamais remplacée** : `sleep_minutes` ≠ `fitbit_sleep_minutes` = saisie à la main.
- **Détail des nuits** : `sleep_detail` (jsonb, format et couleurs des phases dans `lib/sleep.js`), écrit même pour une nuit saisie à la main (bouton « Utiliser la mesure » dans le récap). Tant qu'aucune nuit n'a son détail, la synchro relit 1 an.
- **Fréquence cardiaque** (demande utilisateur 2026-12-23, `supabase/sport_heart.sql`) : accès Google **facultatif** `googlehealth.health_metrics_and_measurements`. Repos : `daily-resting-heart-rate:reconcile` → `health_logs.resting_hr`. Séances chronométrées : `heart-rate:rollUp` par tranches de 15 s → `sport_sessions.hr` ; celles des 3 derniers jours sont relues (montre synchronisée en retard). Dernières 24 h par tranches de 5 min → `fitbit_accounts.latest` (`{ at, bpm, start, end, step, points, error? }`, remplacé à chaque synchro). L'encart a deux chiffres : « Au repos » = dernier pouls hors séance (`restPulse`, pas `resting_hr`, qui sert de secours et au récap) et « Pendant le sport » = dernière séance chronométrée (demande utilisateur 2026-12-23). Il montre cette courbe par défaut, avec ses échelles (bpm à droite, heures en bas) et sans la mention « dernières 24 h » (demande utilisateur 2026-12-23)  ; bande transparente 60–100 bpm (plage habituelle au repos, demande utilisateur ; sans légende, à sa demande) sur la journée et l'évolution au repos, jamais sur une séance ; les courbes des séances sont dans le récap. L'encart dit lui-même ce qui manque (`heartProblem` : fonction pas à jour via `version`, SQL, autorisation, erreur Google, montre pas synchronisée). Sans sport_heart.sql, pas et sommeil continuent. `fitbit_accounts.heart = false` = pas autorisée → bouton « Autoriser » dans l'encart. Une erreur ici ne bloque ni pas ni sommeil (`heart_error`). Connexions affiche la dernière mise à jour et la dernière donnée reçue, par service.
- Google n'envoie pas les valeurs à zéro (minuit = pas de `hours`) et envoie les entiers 64 bits en texte.
- L'app Google doit être « In production » (non vérifiée, 100 personnes max) : en « Testing », l'accord expire au bout de 7 jours.

### `presentiel_days`
`id` · `user_id` · `day_date` (date) · `created_at`
Contrainte unique : `(user_id, day_date)`
RLS : CRUD par `user_id`

### `sport_sessions`
`id` · `user_id` · `session_date` (date) · `name` (text, optionnel) · `started_at` / `ended_at` (chrono) · `hr` (jsonb `{ avg, max, min, step, bpm: [] }`) · `created_at` — les trois colonnes du chrono viennent de `supabase/sport_heart.sql`
RLS : CRUD par `user_id`. Créée automatiquement au premier exercice du jour.

### `sport_exercises`
`id` · `session_id` · `name` (text) · `type` (strength|cardio) · `muscle` (text, nullable) · `position` (int) · `created_at`
RLS : accès via join `sport_sessions.user_id = auth.uid()`.

### `sport_sets`
`id` · `exercise_id` · `set_number` (int) · `reps` (int) · `weight_kg` (numeric) · `duration_seconds` (int) · `created_at`
RLS : accès via join `sport_exercises → sport_sessions.user_id = auth.uid()`.

Toutes les tables ont RLS activé.

## Patterns architecturaux

- **Fetch data** : `useEffect` → `supabase.from(table).select()` directement dans les pages
- **Optimistic updates** : certains composants mettent à jour le state local avant confirmation serveur
- **Temps réel** : `useNotifications`, `Collection.jsx` et `Calendar.jsx` utilisent `supabase.channel()` avec `postgres_changes`
- **Auth guard** : `useAuth()` gère la session globalement, `<ProtectedRoute>` redirige vers `/login`
- **Upsert** : utiliser `onConflict` pour les tables avec contrainte unique
- **Images locales** : resize canvas → base64 JPEG (max 200×280, qualité 0.82) stocké dans `cover_url`

## Paramètres (`/settings`)

Demande utilisateur 2026-12-21 : seulement Profil, Onglets et Partage, plus **Thème** (Liquid Chrome / Ciel doré, rangée qui défile, visuel + titre, 2 thèmes et demi visibles) depuis 2026-12-23. **Retirés « pour le moment »**, code gardé pour les remettre : `components/StorageSection.jsx`, `components/PushCheck.jsx`.

### Onglets masquables

- `lib/tabs.js` : `REQUIRED_TABS` (Accueil, Agenda, toujours affichés) et `OPTIONAL_TABS`. **Masqués par défaut** (`off: true`, demande utilisateur 2026-12-24) : Cuisine, Santé, Jeux, Impression 3D, Langues. **Même choix sur tous les appareils** (même demande) : `user_metadata.tabs = { '<chemin>': true|false }`, seulement les onglets touchés à la main ; copie locale `tools_tabs`, relue sur le serveur à l'ouverture et au retour dans l'app (`refreshTabs`, App.jsx). L'ancien choix par appareil (`tools_hidden_tabs`) est versé une fois dans le compte, sans écraser un choix déjà fait. Affichage = grille compacte d'icônes (4 par ligne ; la liste à interrupteurs était jugée trop grande), icônes prises dans `NAV_ITEMS` de Drawer.
- Drawer filtre aussi par `isHidden` (en plus de `VISIBLE_PATHS`). Accueil : Sport masqué → pas de `SportCard` ; Objectifs masqué → pas de `GoalsCard`. Un nouvel onglet optionnel s'ajoute dans `OPTIONAL_TABS`.

### Partage : une seule icône, une seule fenêtre (`components/Share.jsx`)
Demande utilisateur 2026-12-23 : même icône et même système de partage dans chaque onglet où le partage est possible. **Tout nouveau partage passe par là**, ne pas refaire de fenêtre.
- `ShareButton` : bouton rond « deux personnes », en haut à droite de ce qu'on partage (`right` d'`AppHeader`, en-tête d'une fiche, barre du haut d'une photo avec `onPhoto`) ; point aurore quand c'est déjà partagé. `ShareIcon` pour l'icône seule.
- `ShareSheet` : la fenêtre (portail z-80, au-dessus d'une photo ou d'une autre fenêtre ; ferme avec le retour du téléphone). `SharePanel` : son contenu, posé tel quel dans Paramètres et à la création d'un objectif à deux. Recherche en haut, partages en cours dessous avec « Arrêter » (confirmation). Tout est enregistré tout de suite, pas de bouton « Enregistrer ».
- `ShareRow` : ligne « Partager » des formulaires de **création** (moment, voyage) ; en modification, le partage se fait avec l'icône et le formulaire n'écrit jamais `shared_with`.
- Données : `lib/shares.js`. `useTabShares` (agenda, collection : « Inviter », l'autre accepte, ici ou dans la cloche), `useItemShares` (moments, voyages : « Partager », effet immédiat), `useSharePeople` (ids → personnes).
- Seule l'interface est commune, les règles de chaque partage n'ont pas bougé. Play Together : une seule personne, pas d'« Arrêter » pour le créateur (il peut seulement supprimer l'objectif). Checklist et Dépenses (onglets masqués) pas encore passés à cette fenêtre.

### Partage global (`GlobalShareSection.jsx`, `lib/globalShare.js`, `supabase/global_share.sql`)

- Une invitation (`global_shares`, une ligne par paire, notification `global_share_request`) ; à l'acceptation, la fonction SQL `accept_global_share` ouvre `calendar_shares` et `collection_shares` dans les deux sens. `stop_global_share` = refuser, annuler ou arrêter (un partage accepté coupe aussi l'agenda et la collection). Timeline, voyages et photos restent partagés élément par élément.
- Le bloc de Paramètres se limite à la **recherche et aux partages en cours** (demande utilisateur 2026-12-23) : pas de texte d'explication, de suggestions ni de réglage de notification.
- **Mot du jour** (`DailyMessage.jsx` sur l'accueil, table `daily_messages`) : 160 caractères, un par personne, destinataire et jour, visible seulement par le destinataire et l'auteur, modifiable / effaçable, notification `daily_message` au premier envoi. Remise à zéro : on n'affiche que `day` = aujourd'hui (relu à minuit et au retour dans l'app), les anciens sont effacés. Décors animés en CSS dans `MessageVisual.jsx` (aurore, nuit, soleil, pétales, cœurs ; classes `.dm-*`).
- **Notification push au destinataire** (demande utilisateur 2026-12-22) : après un nouveau mot (pas une modification), l'app appelle `supabase/functions/daily-message` (mêmes secrets VAPID et même table `push_subscriptions` que rest-alarm). Le texte du mot n'est pas dans la notification. Activation par appareil : `PushOptIn.jsx` (accueil seulement, tant que ce n'est pas choisi ; écarté, il revient après 30 jours). **App installée ≠ navigateur** (2026-12-24) : sur Android 13+, l'app installée a sa propre autorisation, qui remplace celle du site. `Notification.permission` peut y valoir `denied` alors que Chrome est autorisé, et `requestPermission()` n'affiche alors rien : la carte reste visible dans l'app installée avec « Débloquer » (étapes dans les réglages du téléphone, puis relancer l'app). Croix mémorisée à part pour l'app (`push_optin_dismissed_app`). L'auteur voit dans une bulle si la notification est partie.
- SQL pas lancé : consigne dans Paramètres, rien sur l'accueil.

## États vides (règle permanente)

**Tous** les états vides, actuels et futurs, utilisent `<EmptyState kicker title subtitle size?>` (`src/components/EmptyState.jsx`) : en Kaizen, carte avec le fond chrome liquide (`assets/chrome-liquide.jpg`) comme « Aucun événement » du calendrier ; en Violet/Cottagecore, carte simple centrée. `size="sm"` dans les feuilles et petits panneaux. Ne pas écrire d'état vide en texte gris ou en carte maison. (Demande de l'utilisateur, 2026-12-15.)

## Animations (règle permanente pour tous les écrans, présents et futurs)

Direction validée par l'utilisateur le 2026-12-22 (« parfaitement ce que j'avais en tête […] garde en mémoire pour les prochains écrans »), d'après une vidéo de tableau de bord. Maquette : https://claude.ai/artifact/TKg6gZJDXNTSb6cpp6PFgr. Une seule courbe d'entrée : `--ease-app` / classe `ease-app` / `EASE_OUT` (`cubic-bezier(.165,.84,.44,1)`). Ne pas en inventer d'autres (seules les célébrations, ex. passage de rang, gardent leur rebond).

**Automatique** (rien à faire) :
- **Changement de page** (`components/PageTransition.jsx`, remplace `<Routes>` et l'ancien `ScrollToTop`) : l'ancienne page s'efface en 120 ms, puis la nouvelle entre. L'en-tête ne clignote pas. Le contenu d'une page est dans un `<main>`, sinon mettre `data-page` (Calendrier). Pas de `transform` sur la page : ça casserait les éléments `fixed`.
- **Cartes** (`lib/motion.js`, `installMotion()` dans `main.jsx`, MutationObserver) : toute carte qui apparaît dans un `<main>` ou `[data-animate-root]` arrive (420 ms, 10 px, cascade 60 ms) puis ses blocs se remplissent (380 ms, tous les 45 ms, 8 max). Carte = classe `rounded-[16px]` à `rounded-[28px]` ou `data-animate`. Exclure : `data-no-animate`. Sous l'écran, elles attendent qu'on descende jusqu'à elles (demande utilisateur).
- Rebond au toucher et changement de couleur (200 ms) sur `button`, `a`, `[role=button]` ; menu (420 ms, lignes en cascade) ; `BottomSheet` (420 ms).

**À utiliser dans un nouvel écran** :
- **Écran plein écran hors `<main>`** : `data-animate-root` sur la zone qui défile.
- **Titre** (`h1` d'en-tête, bonjour) : `<RevealText text wrap? />` dans un parent `overflow-hidden`, lettre par lettre (480 ms, 28 ms par lettre). `AppHeader` le fait déjà.
- **Onglets, sélecteurs, listes de menu** : `<Pill>` en premier enfant du conteneur `relative` ; boutons enfants directs, `relative`, avec `data-on={actif}` et sans fond actif à eux. La pastille glisse d'un bloc en 360 ms, sans s'étirer (demande utilisateur 2026-12-22, contrairement à la maquette). `SegmentedControl` l'a déjà. `axis="y"` pour un menu, `axis="xy"` pour des puces de filtre sur plusieurs lignes (filtres de Photos). Ailleurs, les puces séparées changent seulement de couleur.
- **Contenu qui change dans la page** (onglet interne, filtre, dossier) : `<ContentSwap id={onglet} className?>` autour de la zone. L'ancien contenu s'efface en 120 ms, puis le nouveau entre. Utilisé par Collection, Photos, Cuisine et l'objectif Pokémon.
- **Graphiques** : `data-vbar` sur chaque barre (550 ms, étalées sur 260 ms), `data-line` sur le `<svg>` d'une courbe (800 ms), `data-cell={rang}` sur les cases d'une grille (30 ms par rang), `data-late` sur légendes et points (arrivent en dernier, `AxisRow` l'a déjà). Mettre une `key` qui change avec la période sur la zone du graphique : c'est ce qui le rejoue.
- **Grands chiffres** : `<AnimatedNumber value format? />` (700 ms, avance avec les barres, part quand il arrive à l'écran ; `format` peut renvoyer du JSX). Barres de progression : classe `bar-fill`.

Tout est coupé si le téléphone demande « réduire les animations » (`reducedMotion()`). Rien ne reste sur l'élément à la fin. Piège : `el.animate([frame])` avec une seule image la prend comme ARRIVÉE ; mettre `offset: 0` pour un départ.

## Bouton retour du téléphone (`hooks/useBackClose.js`)

**Règle permanente (demande utilisateur 2026-12-23)** : depuis un écran secondaire (graphique, « Plus de stats », fenêtre, photo…), le retour ramène à l'onglet où on était, jamais à l'onglet d'avant.

- Tout écran plein ouvert par un état local (pas une route) appelle `useBackClose(open, () => setOpen(false))` : une entrée d'historique est ajoutée à l'ouverture, le retour ferme l'écran, une fermeture par bouton retire l'entrée.
- `<BottomSheet>` et `<PhotoViewer>` l'appellent déjà : ne pas le remettre autour (sinon deux retours).
- Entrées périmées (écran quitté en changeant de page) sautées toutes seules ; fermeture refusée (enregistrement en cours) = entrée remise.
- Quitter la page depuis une fenêtre ouverte (élément supprimé) : `leaveOverlays(() => navigate(…, { replace: true }))`.

## Composants réutilisables

### Graphiques (`src/components/ChartKit.jsx`)
Utilisé par `HealthRecap` (sommeil/poids) et `SportProgress`. `TipRow` = bulle « date exacte · valeur » (+ ligne `extra` optionnelle, prop `tall` : heures de coucher/réveil pour le sommeil, muscle/graisse pour le poids, moyennes si semaine) au-dessus de la barre/du point touché ; `AxisRow` = libellés X placés exactement sous chaque barre/point (positions en %, libellés trop proches retirés) ; `HitZones` = zones cliquables autour des points d'une courbe ; `Marker` = repère vertical + point. Barres : colonnes `flex-1` sans `gap` (espacement par padding) pour que le centre de la barre i soit à `(i + 0.5) / n`. Courbes : points en HTML (pas de `<circle>` dans un SVG `preserveAspectRatio="none"`, sinon ils sont déformés).

### `<BottomSheet onClose>`
Modal slide-up pour les formulaires. Toutes les pages d'ajout/édition l'utilisent.
- Fermeture par clic sur le fond uniquement si le `pointerdown` **et** le `click` ont lieu sur le fond lui-même (`e.target === e.currentTarget`). Évite les fermetures involontaires quand un élément interne qui dépasse de la feuille (ex. autocomplete Sport en `bottom-full`) disparaît entre l'appui et le relâchement, ou quand on relâche hors de la feuille. Pas besoin de `stopPropagation` dans le contenu.

### `<AppHeader title titleExtra?>`
En verre dépoli (classe `.glass-header` dans index.css) : le contenu des pages doit défiler SOUS le header (pas de conteneur qui commence à 76 px), sinon l'effet ne se voit pas. Même classe sur les headers des écrans plein écran (récap santé, détail série).
Header commun avec bouton menu hamburger + cloche notifications. Gère lui-même le Drawer et `useNotifications`. `titleExtra` permet d'injecter un élément à droite du titre (ex: ShareChip). Ne pas dupliquer le header manuellement.

### `<TopTabs label options value onChange>`
**Règle permanente (demande utilisateur 2026-12-23)** : tout sélecteur en haut de page (onglets internes, période) reste **fixe sous le header** quand on défile. Toujours passer par ce composant (`sticky top-[92px]`), jamais un sélecteur écrit à la main. Utilisé par Impression 3D, Cuisine, Photos, Collection, objectif Pokémon, récaps Santé et Progression. L'Agenda a sa propre barre fixe (`AgendaSwitch`).
- Enfant direct de la colonne qui contient tout le contenu, sans parent en `overflow-hidden`. Sous un encart (Collection, Pokémon), il se fixe en arrivant sous le header.
- Barre de recherche collante en dessous : `UNDER_TOP_TABS` au lieu de `top-[84px]`.
- Changer d'onglet remonte en haut (`scrollToTop`) ; changer de période garde la position.
- Les sélecteurs à l'intérieur d'une carte ou d'une fenêtre ne sont pas concernés.

### `<Drawer open onClose>`
Position `fixed` (ne scroll pas avec la page). Navigation scrollable, déconnexion + version toujours visibles en bas. Ouvert : la page derrière est bloquée (overflow hidden sur html, body et chaque `<main>`, fond `touch-none`), restauré à la fermeture.

### `<NotificationBell>`
Utilisé en interne par `AppHeader`. Gère `collection_share_request` et `calendar_share_request` (boutons Accepter/Refuser). Ne pas importer directement dans les pages.

### FormFields (`src/components/FormFields.jsx`)
- `<TextField label required error ...props>`
- `<DateField label value onChange>`
- `<SelectField label options value onChange>`
- `<SegmentedControl label options value onChange>`
- `<SubmitButton disabled onClick>`
- `<FieldLabel required>`

## Page Login (`/login`)

### Design
- Fond `bg-[#f6f4f9]` avec 4 blobs absolus floutés (`blur-3xl`, `opacity-20/30`) : violet haut-gauche, indigo haut-droite, jaune bas-droite, vert bas-gauche
- Logo : icône toolbox SVG blanche sur fond `#6c63ff` `rounded-[14px]` 56×56px + titre "HadeTools" + sous-titre selon le mode
- Card centrale : `bg-white/75 backdrop-blur-md rounded-[20px] shadow-sm border border-white/60 p-6`
- Inputs : `bg-white border border-[#e8e2f5] rounded-[10px] h-12`, labels `text-[#6c63ff] text-xs font-medium`
- Bouton primaire : `bg-[#6c63ff] text-white rounded-[12px] h-12 font-semibold`
- Bouton outline (switch mode) : `border border-[#6c63ff] text-[#6c63ff] rounded-[12px] h-12 bg-white/60`

### Deux modes dans le même fichier (`mode` state : `'login' | 'register'`)

**Mode connexion**
- Email + mot de passe (toggle show/hide via `EyeIcon`)
- Lien "Mot de passe oublié ?" → `supabase.auth.resetPasswordForEmail(email)`
- Bouton "Se connecter" → `signIn` depuis `useAuth`
- Lien "S'inscrire" → bascule en mode `register`

**Mode inscription**
- Pseudo + Prénom/Nom (grid 2 colonnes) + Email + Mot de passe + Confirmation
- Indicateur de force : 3 barres colorées (rouge/orange/vert), score = longueur ≥ 8 + majuscule + chiffre
- Checkbox CGU custom : `<div>` 20×20px (pas `<button>` — règle globale min-height:44px sur button), carré violet avec coche SVG blanche
- Bouton "Créer mon compte" → `signUp` depuis `useAuth` (crée le compte Supabase + upsert profil)
- Lien "Déjà un compte ?" → bascule en mode `login`

### `useAuth.js` — `signUp`
```js
signUp(email, password, { pseudo, firstName, lastName })
// → supabase.auth.signUp + profiles.upsert({ id, display_name: pseudo, first_name, last_name })
```

## Page Santé (`/health`)

Demande utilisateur 2026-12-23 : reprend des encarts **tout en les gardant sur l'accueil**, d'autres suivront, et chaque utilisateur y met en place ses connexions. Aujourd'hui (`detailed: true`) Pas et Poids côte à côte, puis la dernière nuit en grand (`NightCard`, demande utilisateur 2026-12-23) et la fréquence cardiaque au repos / en séance (`HeartCard`, récap `HeartRecap` dans `components/HeartRate.jsx`) ; l'accueil garde Sommeil et Poids ; Sport retiré « pour le moment » (`sport: false`), il reste sur l'accueil.
- `components/HealthCards.jsx` : `useHealthCards()` → `{ cards, sheets, refresh }`, utilisé par Home et Health. Modifier un encart ou une saisie là, jamais dans une seule page. La modale du matin ne s'ouvre que sur l'accueil (`morning`), et jamais si une Fitbit est reliée (la nuit arrive toute seule).
- `ConnectionsBar` **tout en haut** : bandeau fin, un cercle par connexion actuelle (point rouge si erreur ; les cercles se chevauchent un peu, logos entièrement visibles, demande utilisateur) ; au toucher, une fenêtre liste les connexions actuelles et possibles. Logos officiels (`assets/logos/services/`, demandes utilisateur 2026-12-23), même taille, sur cercle blanc : Withings = icône de leur app sur l'App Store (le logo en toutes lettres a été refusé par l'utilisateur) et [Google Health](https://developers.google.com/health/promote). Interdit par les deux marques : recolorer, déformer, animer, recadrer le dessin ; Google interdit aussi l'ancien logo et le nom Fitbit pour cette API, d'où « Google Health ». Un nouveau service = une ligne dans `SERVICES` + un `createConnection` (`lib/connection.js`) + une page de retour, avec ses jetons par utilisateur, illisibles depuis l'app.

## Page Home (`/`)

Refonte 2026-12 (pendant la refonte, seuls Accueil et Calendrier sont dans le menu : `VISIBLE_PATHS` dans `Drawer.jsx`).
- **Encart du haut** : `<LiquidShader>` (WebGL, chrome liquide irisé, pause hors écran / onglet caché, image fixe `assets/chrome-liquide.jpg` si pas de WebGL ou si animations réduites) + date du jour + « Bonjour Prénom » (`profiles.first_name`).
- **Rappel de demain** (`TomorrowCard`, entre l'encart du haut et Sommeil/Poids) : visible seulement si un événement du calendrier commence demain (`event_date` = demain), 3 max + « +N autres », clic → `/calendar`.
- **Sommeil** et **Poids** côte à côte, table `health_logs` (une ligne par jour), upsert `onConflict: 'user_id,log_date'`. Clic sur une carte → écran récap plein écran `components/HealthRecap.jsx` : le sommeil s'ouvre sur **Nuit** (`SleepNight.jsx`, la dernière nuit, flèches pour les autres, phases) et ses périodes ont trois vues Durée / Phases / Horaires ; périodes 7 j / 1 m (par jour) et 6 m / 1 an (moyenne par semaine), graphique (barres colorées `sleepTone` ou courbe aurore), chiffres clés, puis le formulaire du jour (`SleepSheet` / `WeightSheet` avec `embedded`) pour corriger la saisie. Les boutons « Me peser » et « Je me couche » ont été retirés de l'accueil et de Santé (demande utilisateur 2026-12-23) : la saisie se fait dans le récap, et la modale du matin demande l'heure de coucher. Utilitaires communs dans `lib/health.js`. Carte Poids = moyenne 7 jours + écart avec les 7 jours d'avant + courbe 14 jours (muscle et graisse seulement dans le récap).
- **Sommeil** : couleur de la nuit (`sleepTone`) : ≥ 8 h dégradé aurore, 6–8 h blanc, < 6 h corail critique `#FF5A5F`. Une heure de coucher hors 18 h – 6 h (`isNightTime`) est ignorée. Modale du matin (`MorningSheet`) à la première ouverture entre 4 h et 14 h si la nuit n'est pas renseignée (une fois par jour, `localStorage('home_morning_prompt')`) : heure de réveil = maintenant, récap durée + écart à la moyenne des 7 nuits.
- **Sport** : une séance n'est « faite » que si **chaque exercice a au moins une série** (sinon « En cours · N/M exercices » + bouton « Continuer ») ; même règle pour l'icône sport du Calendrier. Streak = **nombre de jours de séance** de la série en cours, affiché « N séances d'affilée » (les jours vides ou de récup entre deux séances ne comptent pas, demande utilisateur 2026-12-20 ; aujourd'hui ne compte qu'une fois fait) ; un jour de récup (`health_logs.is_recovery`) n'est **pas** un jour de sport et ne fait pas monter le compteur (demandes utilisateur 2026-12-20) : il compte comme un jour vide, 3 jours d'affilée sans séance → 0, mais la journée en cours ne compte pas encore comme vide : au 3e jour sans sport la série tient et une alerte orange (`StreakAlert`, `streakAtRisk` dans lib/streak.js) s'affiche sur la carte Sport de l'accueil et en haut de l'onglet Sport (aujourd'hui sélectionné) ; elle tombe à 0 le lendemain (demande utilisateur 2026-12-20). Pastilles de la semaine, état du jour, boutons « J'y vais » (→ `/sport`) et « Récup » si pas de séance aujourd'hui.
- **Objectifs** (`components/GoalsCard.jsx`, sous Sport) : carrousel horizontal (scroll-snap, points de pagination) de cartes visuelles `GoalTile` (Master TFT : LP restants + emblème et rang actuel + barre par rang, rien d'autre) + carte « Nouvel objectif » ; « Tout voir » → `/goals` (`pages/Goals.jsx`, aussi dans le menu). **Un seul objectif par type, sauf Play Together : un avec chaque personne** (`availableTypes`, tuiles déjà créées désactivées ; index unique dans `goals_sets_champions.sql`). Chaque type a son écran `/goals/:id` (`pages/Goal.jsx`).
  - **Désactiver / réactiver** (demande utilisateur 2026-12-24) : Réglages de l'objectif → « Désactiver l'objectif » (`DisableGoal`, à mettre dans les réglages de tout nouveau type). La carte reste en dernier (liste et accueil), grisée et transparente, étiquette « Désactivé », non cliquable ; seul « Réactiver » marche. `/goals/:id` et le guide sont fermés aussi, sans synchro Riot. `lib/goalsOff.js` + `components/GoalOff.jsx` : ids dans le compte (`user_metadata.goals_off`, pas de SQL), jamais dans `goals.config` (réécrit en entier par la synchro). Objectif à deux : désactivé seulement chez soi.
  - **Ne jamais traduire « Master »** (ni Grandmaster) : demande de l'utilisateur. Les autres tiers restent en français.
  - **Reset à chaque set** : `config.set_start` / `set_number` / `past_sets [{number, from, to, final}]`. Stats, courbe et LP ne comptent que les parties du set en cours (`currentSetGames`) ; rang de départ d'un nouveau set = Fer IV. Réglages → « Commencer un nouveau set », et `tft-sync` le fait tout seul quand une partie a un `tft_set_number` plus grand. Carte repliable « Sets précédents ».
  - **Repartir de maintenant** (Réglages) : supprime les `tft_games` de l'objectif, `config.history_from = set_start = maintenant`, rang de départ = rang actuel, `past_sets` vidé ; `tft-sync` n'importe plus que depuis `history_from`.
  - **Champions** : `tft-sync` enregistre `units` ([{id, tier, rarity, items}]) ; icônes via Data Dragon (`lib/tftChampions.js`, `tft-champion.json` mis en cache 1 jour, initiales si absent). Icônes sur chaque partie importée et, avec leur nom, dans la fiche de review au-dessus du titre de la compo (demande utilisateur) (la carte « Champions les plus joués » a été retirée à la demande de l’utilisateur, ne pas la remettre). Les parties importées sans `units` sont complétées par la synchro (10 par appel).
  - Barre de progression (`RankProgressBar` dans TftParts, utilisée sur l'écran ET la carte de l'accueil) : part TOUJOURS de Fer (Fer → Diamant + emblème Master, un segment par tier, couleurs `TIER_COLORS`, libellés 9px nowrap, point = rang actuel ; animation en UN balayage continu de Fer jusqu’au rang actuel (délai/durée par segment proportionnels, ~1,5 s), puis le point apparaît (`.bar-dot`) ; demandé par l'utilisateur, ne pas repartir du rang de départ). 10 dernières places en `grid-cols-10` (`PlacementBadge fluid`).
  - Statistique « Série » : « N de suite · dans le top 4 / hors du top 4 ».
  - **Challenge TFT** (ex-« Master TFT », renommé à la demande de l'utilisateur ; `kind = 'tft_master'` inchangé en base, `goalTitle()` affiche « Challenge TFT » pour un ancien titre « Master TFT »). `config = { riot_name, region, target: { tier, division, lp }, start: { tier, division, lp } }`. **Rang visé au choix** (`TargetPicker`, à la création et dans Réglages) : `targetOf(goal)` lit `config.target` (ancien format chaîne `'MASTER'` accepté), `targetValue`/`targetLabel` dans `lib/tft.js` ; Grandmaster/Challenger n'ont pas de seuil fixe → LP visés au-dessus de Master (`APEX_TARGET_LP`, 600/1000 par défaut). **Rang visé toujours au-dessus du départ** (demande utilisateur, TFT/LoL/Valorant) : `targetRules` + `useTargetAboveStart` dans `components/RankSelect.jsx` grisent les tiers/divisions ≤ départ, fixent le minimum de LP des apex sans seuil et remontent le rang visé si le départ change (prop `start` de `TargetPicker` / `RankChooser mode="target"`). Textes « LP avant <rang visé> », barre `RankProgressBar` jusqu'au rang visé (trait blanc si le rang visé est en II/I), célébration renforcée quand le rang visé est atteint. écran inspiré de dpm.lol/rush-master. Encart « N LP avant Maître » + rang actuel (l'estimation du nombre de parties restantes a été retirée à la demande de l'utilisateur, ne pas la remettre) + barre de progression, 6 chiffres (parties, top 4 %, place moyenne, top 1, LP gagnés, série top 4/bot 4), 10 dernières places, courbe du rang (lignes de tier, toucher = date/place/rang), puis la liste des parties avec leur review. Table `tft_games` (place 1–8, rang APRÈS la partie, compo facultative, `comment` **obligatoire**, `match_id` réservé à un futur import). Les écarts de LP sont recalculés à partir des rangs (`lib/tft.js` : échelle 400 LP par tier, Maître = 2800). Passage de palier (demande utilisateur) : `RankUpModal` (emblème qui tourne, halo, éclats ; Master = version renforcée avec rayons, confettis, titre en dégradé). Détection dans Goal.jsx : palier actuel comparé au dernier vu sur l'appareil (localStorage `tft_seen_tier_<goalId>`), seulement à la hausse. Aperçu : Réglages de l'objectif → « Aperçu des animations », ou `?demo=rankup` / `?demo=master`. Courbe du rang (`LadderChart`) : lignes pleines aux paliers (Diamant, Master…), pointillés + chiffre romain (III, II, I) aux rangs intermédiaires (demande utilisateur). Message de synchro Riot = bulle flottante au-dessus du bouton du bas, qui disparaît seule (~4,5 s, 7 s pour une erreur ; `.sync-toast` dans styles/index.css, demande utilisateur). Barre de progression `RankProgressBar` (Fer → rang visé) : seul le palier actuel est nommé sous la barre et plus de texte « Master » (l'emblème suffit) — les 7 noms se chevauchaient (demande utilisateur). Problème pendant une partie (demande utilisateur) : `tft_games.incident` = `crash` | `afk` | `other` | null (`supabase/tft_games_incident.sql`), choisi dans `GameSheet` (« Un problème pendant la partie ? »), `IncidentChip` corail à côté de la compo dans la liste ; n'entre pas dans les stats. La colonne n'est envoyée que si un problème est coché (ou l'était). Champ « Compo jouée » : autocomplétion avec les compos déjà saisies (chips sous le champ, filtrées par la saisie, les plus jouées d'abord, max 6 ; `pastComps` dans Goal.jsx).
  - Saisie manuelle toujours possible (review obligatoire). Import automatique via l'API Riot : Edge Function `supabase/functions/tft-sync/index.ts` (secret Supabase `RIOT_API_KEY`, clé de développeur à renouveler toutes les 24 h ; jamais de clé dans le code). Appel `supabase.functions.invoke('tft-sync', { body: { goal_id } })` au chargement de la page et via « Synchroniser avec Riot ». Riot ID = `config.riot_name` + `config.riot_tag`. Importe les parties classées (queue 1100) depuis la création de l'objectif ; seul le rang ACTUEL est connu (`config.live`), donc seule la partie importée la plus récente reçoit un rang ; les autres ont `tier` null et sont ignorées par la courbe. Parties importées sans review (« Review à écrire ») : migration `supabase/goals_riot_sync.sql` (comment/tier/lp nullables, review obligatoire si `match_id` null). Clé expirée (`key_invalid`) → `RiotKeyModal` (visuel animé clé + anneau 24 h qui se vide, étapes, liens portail Riot / secrets Supabase, « Réessayer ») : à l'ouverture une fois par session (`sessionStorage riot_key_modal`), à chaque synchro manuelle. Réponses de la fonction toujours en 200 avec `{ error }` (`no_key`, `key_invalid`, `account_not_found`, `missing_riot_id`, `rate_limited`). tactics.tools n'a pas d'API publique (simple lien).
- L'ancien « Plat du jour » a été retiré (voir l'historique git).

- Récap Poids (`HealthRecap.jsx`, `WeightRecap`) : poids, masse musculaire et masse grasse sur le **même graphique** (demande utilisateur), chacune masquable via des pastilles (Poids / Muscle / Graisse, choix gardé dans localStorage `weight_series`, au moins une visible ; une pastille n'apparaît que si la donnée existe). **Échelle commune** (demande utilisateur : une valeur plus haute est plus haut ; d'abord testé en échelles séparées, refusé), repères en kg à gauche quand plusieurs courbes ; la bulle donne les valeurs. Poids seul = courbe en dégradé + aire comme avant.
- Muscle / graisse **optionnels** : dans `WeightSheet` (Home.jsx) ils sont repliés derrière « + Masse musculaire / grasse (optionnel) », dépliés si déjà remplis ; les tuiles du récap n'apparaissent que s'il y a des valeurs.

## Page Cuisine (`/kitchen`)

Ajoutée 2026-12. Tables `pantry_items` (stock du frigo : `name`, `quantity` numeric, `unit` pcs|g|kg|ml|L, `expires_on`), `shopping_items` (`name`, `quantity` nullable, `unit`, `checked`, `pantry_item_id` → pantry, `on delete set null`), `meals` (`name`, `meal_date`, `meal_type` petit_dej|dejeuner|diner|collation, `ingredients` jsonb `[{pantry_item_id,name,quantity,unit}]`). Migration `supabase/kitchen_migration.sql` ; si les tables manquent, la page affiche une carte « Tables à créer ». Onglet mémorisé dans `localStorage('kitchen_tab')`.
- **Frigo** : 3 chiffres (en stock, à consommer, épuisés), sections « À consommer vite » (périme dans ≤ 3 j ou périmé, corail `#FF5A5F` si périmé), « Dans le frigo », « Épuisés » (quantité 0, gardés pour pouvoir les racheter). Caddie par ligne = ajout à la liste de courses (coche si déjà dedans). Clic = feuille d'édition (quantité ±, unité, péremption, supprimer). Ajouter un produit au même nom + unité additionne au stock existant.
- **Courses** : ajout rapide (suggestions depuis le frigo), coches = « dans le panier ». « Valider les courses (N) » → feuille quantité / unité / péremption par produit coché → ajouté au stock du même produit (pantry_item_id ou même nom + unité ; on garde la péremption la plus proche) sinon nouveau produit, puis les lignes validées sont supprimées et on bascule sur Frigo.
- **Portions par repas** (carte repliable en haut de Repas, `PORTIONS`) : repères féculents / protéines, déplacés depuis Sport (le « i » du header Sport a été retiré).
- **Repas** : groupés par jour (30 derniers jours). Feuille « Nouveau repas » : nom, date, type, ingrédients du frigo (pas selon l'unité, plafonnés au stock, triés par péremption). Enregistrer retire les quantités du stock ; un produit qui tombe à 0 est ajouté automatiquement à la liste de courses. Supprimer un repas : « remettre au frigo » (restaure les quantités) ou non.

## Page Impression 3D (`/impression-3d`, `pages/Print3D.jsx`, demande utilisateur 2026-12-23)

Imprimante de l'utilisateur : **P1S avec AMS 2**. Trois onglets (`components/print3d/`), calculs dans `lib/print3d.js`, migration `supabase/print3d.sql`.
- **Rien de calculé n'est stocké** : reste d'une bobine = `start_grams` − grammes des `print_jobs.filaments` qui la citent ; corriger le reste à la main recale `start_grams`. Modifier ou supprimer une impression remet donc le stock et les entretiens d'aplomb. Il faut toutes les impressions pour calculer (lues par pages de 1000, sans `photo`).
- `filaments` recopie type et couleur : l'historique et la consommation survivent à la suppression d'une bobine. `spool_id` null = hors stock.
- **Import .3mf** (`lib/threemf.js`) : lu sur l'appareil, seulement `Metadata/slice_info.config` (durée, grammes par filament, en estimation de découpe) et `plate_N.png`. Le fichier lui-même n'est pas gardé. Plusieurs fichiers d'un coup = reprise d'historique, par défaut sans toucher au stock. Pas d'`accept` sur le champ : Android grise les .3mf.
- **Entretien** : jamais noté comme fait = compté depuis la **première impression**, historique importé compris (demande utilisateur 2026-12-23), sinon depuis la dernière fois. Seuils en heures, grammes et jours, le premier atteint compte ; date estimée au rythme des 30 derniers jours ; filaments CF / GF comptés double. `DEFAULT_TASKS` créés à la première ouverture ; retirer = `active: false` (sinon ils reviendraient). Les heures sont une conversion à nous (150 h par mois) des fréquences de Bambu Lab, qui sont en mois et en bobines.
- **Guides d'entretien** (demande 2026-12-23) : toucher un entretien proposé par l'app ouvre `GuideSheet` (étapes illustrées, plus aucun champ) ; textes dans `lib/print3dGuides.js` (clés de `DEFAULT_TASKS`), dessins SVG originaux dans `components/print3d/Drawings.jsx`. Un entretien ajouté à la main n'a pas de guide : il garde son formulaire (`TaskSheet`).
- **Rappel dans la cloche** (`lib/printCare.js`, `usePrintCare` dans `AppHeader`) : une ligne tant qu'un entretien est à faire, calculée, jamais écrite dans `notifications`, donc ni lue ni supprimable. Lue toutes les 15 min au plus, et mise à jour aussitôt par la page.
- **Compte Bambu Lab** (demande 2026-12-23) : Edge Function `supabase/functions/bambu-sync` (aucun secret), API **non officielle**, connexion par e-mail + code reçu par e-mail, jamais de mot de passe. Le jeton (~3 mois) est dans `bambu_accounts`, lisible seulement par la fonction (RLS sans policy).
  - Import à l'ouverture de l'onglet (2 min mini entre deux) : la fonction renvoie l'historique, `planImport` (`lib/bambu.js`) décide. Une bobine n'est débitée que si elle existait déjà au début de l'impression ; une impression déjà ajoutée à la main est reliée, pas doublée. Une impression ratée compte au prorata du temps écoulé.
  - `print_jobs.external_id` = id Bambu Lab ; supprimer une impression importée la met en `hidden: true` (sinon elle reviendrait). Toujours filtrer `hidden`.
  - Demandes utilisateur 2026-12-23 : bouton **Synchroniser** façon Challenge TFT (`PrinterCard`, résultat dans `SyncToast`) ; compte relié = **pas de bouton « Ajouter une impression »** (il reste sans compte) ; impression importée = fiche en lecture seule (`ImportedSheet`), **seuls le nom et la bobine se modifient**.
  - **Choix de la bobine** (demande 2026-12-23, `assignSpools` dans `lib/print3d.js`) : d'abord celle rangée dans l'app à l'emplacement AMS donné par Bambu Lab (`amsDetailMapping[].ams`, numéro à plat ; `amsId`/`slotId` restent à 0), si type et couleur collent ; sinon même type et couleur la plus proche. Bobine finie en route : le surplus passe sur la suivante de même type et couleur (Bambu Lab n'indique pas ce changement).
  - État et lumière en MQTT (cloud, port 8883). État demandé au plus toutes les 5 min (`pushall` ralentit la P1S), gardé dans `bambu_accounts.printer`. Seule commande envoyée : la lumière. Ne pas ajouter de commande de mouvement ou de chauffe.
  - SQL pas relancé (colonnes absentes, 42703) : l'onglet marche comme avant, sans import.
- **AMS ou stock** (demande utilisateur 2026-12-25) : une bobine placée dans l'AMS n'apparaît que dans l'encart de l'AMS ; la liste et le total « Stock » ne comptent que la réserve.
- **« + 1 kg »** (demande utilisateur 2026-12-25) : sur chaque ligne du stock et dans la fiche d'une bobine, ajoute aussitôt une bobine pleine identique (`addKilo`), avec « Annuler » dans la bulle.
- **Bobines identiques** (même type, finition et couleur) : une ligne « ×2 » qui se déplie (`groupSpools`, demande utilisateur 2026-12-24). Affichage seulement : chaque bobine garde son poids et son emplacement AMS. « Bientôt vide » ne compte un groupe que si toutes ses bobines le sont.
- Dessin des bobines : `Spool` (`components/print3d/Parts.jsx`), l'épaisseur du fil suit le reste (redessiné à la demande de l'utilisateur).

## Page Langues (`/langues`, `pages/Languages.jsx`, demande utilisateur 2026-12-24)

Choisir une langue (coréen ; japonais ajouté le 2026-12-25 à la demande de l'utilisateur ; les autres sont affichées « Bientôt »), puis un mot par jour avec sa prononciation et une phrase.
- **Listes** : `data/langues/<langue>.txt`, « # Thème » puis `mot|sens|phrase|traduction`. L'ordre du fichier = l'ordre des jours : **ajouter à la fin, ne jamais déplacer ni insérer**, sinon les mots déjà vus changent. Coréen : 377 mots, puis on recommence.
- **Prononciation calculée** (`lib/hangul.js`), à la française (« an-nyong-ha-sé-yô ») avec les liaisons du coréen. Exceptions entre accolades dans la liste : `물고기{물꼬기}` (affiché 물고기, prononcé 물꼬기).
- **Japonais** (`lib/kana.js`, 389 mots) : dans la liste, la lecture des kanjis est entre accolades (`食{た}べる`, affichée au-dessus en `<ruby>`) et les mots sont séparés par des espaces, non affichés, qui isolent les particules (は dit « wa », へ dit « é »). Voyelle longue = accent circonflexe.
- **Son** : voix de l'appareil (`lib/speech.js`, `speechSynthesis`), pas de fichier audio. Sans voix coréenne, un message le dit.
- **Pas de table** : `user_metadata.languages = { current, start: { ko: 'AAAA-MM-JJ' } }` dans le compte Supabase, donc le même mot sur tous les appareils. Ne rien y ajouter qui grossit (ça voyage dans le jeton de connexion) ; un suivi mot par mot demanderait une table.
- Nouvelle langue : une liste, une ligne dans `LANGUAGES` (`lib/languages.js`) avec `words`, `voice` et `sounds` (aide à la lecture), et sa règle de prononciation.

## Fusion Calendrier + Timeline (test du 2026-12-18)

Version d'avant sauvegardée sur la branche `claude/avant-fusion-calendrier-timeline` (pour revenir en arrière).
- Un seul onglet dans le menu (« Calendrier », actif aussi sur /timeline). Les routes /calendar et /timeline restent ; le titre du header est un sélecteur `AgendaSwitch` « Calendrier | Timeline » (navigate replace).
- Un événement passé (`isPastEvent` : fin ou jour unique avant aujourd'hui), à moi ou où je participe, **devient une activité** : dans le panneau du jour, kicker « Activité · thème » + bouton « Compléter l'activité » → `/timeline?from=<id>` ouvre `MomentSheet` pré-rempli (activité, titre, date). Dans la Timeline il apparaît comme activité virtuelle (chip « Du calendrier · à compléter », toucher = compléter).
- Navigation : header « Agenda » (menu : « Agenda ») + **barre d'onglets fixée sous le header** (`components/AgendaSwitch.jsx`, `AGENDA_TABS`, h-12 à top 76 px, soulignement aurore, défilable). Ajouter un onglet (ex. Voyage, prévu) = une ligne dans `AGENDA_TABS` + la page met `<AgendaTabs current=…/>` et décale son contenu de 48 px. Bouton Partager (icône) à droite du header sur Calendrier. Chip des événements passés : « À compléter » (plus de mention « du calendrier », demande utilisateur).
- Ajout fusionné (bouton « Ajouter ») : une grille de 6 types, Activité / Film / Série / Jeu vidéo / Livre / Anniversaire (`ADD_KINDS`). Activité = événement du calendrier, **seul type avec thème de couleur et seul affiché en barre sous les dates**. Film/Série/Jeu/Livre = `MomentSheet` (Timeline.jsx) en mode `embedded` avec un seul type (grille de types masquée).
- Les **activités de la Timeline** (`kind = 'activite'`, y compris les anciennes) s'affichent aussi dans le calendrier (`calEvents` : barre Neutre sous la date). Dans le panneau du jour, **toute activité** (activité de la Timeline ou événement passé) est affichée avec la carte de la Timeline (`MomentCard` exportée, `noDot`) — pas de bouton « Voir dans la Timeline » (demande utilisateur). Toucher = `MomentDetail` sur place (moment réel) ou `MomentSheet` « Compléter l'activité » (événement passé sans moment, chip « Du calendrier · à compléter »). Événement + moment de même titre + même date = une seule entrée. `fetchTimeline` charge `*` (photo comprise). La ligne « Timeline » du jour ne liste plus que films/séries/jeux/livres.
- Thème d'une activité de la Timeline : `ThemePicker` dans `MomentSheet` quand le type est Activité, clé stockée dans `timeline_moments.detail` (pas de migration) ; la barre du calendrier prend cette couleur (`themeKey`). Thèmes partagés dans `lib/eventThemes.jsx` (EVENT_COLORS, ThemePicker, ThemeIcon, getEventColor).

## Page Timeline (`/timeline`)

Ajoutée 2026-12-16 d'après la maquette Figma de l'utilisateur « timelife » (fichier XAKaUmVpNmLPE4bcTP8ETn, nœud 8:102), **adaptée au style Kaizen** (consigne : s'inspirer du Figma mais garder le design actuel de l'app). Photo : seulement pour une **activité** (`photo` text = JPEG base64 réduit à 1000 px, `resizePhoto`) ; `<input type=file accept=image/*>` (galerie ou appareil photo du téléphone). Affichée en fondu à droite de la carte + en grand dans la vue partagée. Colonne ajoutée par `supabase/timeline_photo.sql` ; le front n'envoie `photo` que si nécessaire.
- Table `timeline_moments` (`kind` film|serie|activite|jeu|livre, `title`, `moment_date`, `rating` 0–10 nullable, `detail` ex. « Saison 2 », `platform`, `location`, `comment`, `loved`, `shared_with uuid[]`). RLS : lecture si créateur ou dans `shared_with`, écriture créateur seul. Migration `supabase/timeline_migration.sql` ; si absente, carte « Table à créer ».
- Encart de l'année : nombre de moments, compteurs par type (touche = filtre), heatmap façon GitHub (semaines en colonnes, toucher un jour = filtre par jour ; libellés des mois en `grid-cols-12` fixes pour ne pas bouger selon l’année), flèches d'année.
- Recherche collante seule (titre, plateforme, lieu, commentaire, type, personnes) ; les chips de type sous la recherche ont été retirées (le filtre par type se fait via les compteurs de l’encart). La frise ne montre que l’année sélectionnée dans l’encart (changer d’année efface le filtre de jour). Frise (pilule année + trait vertical + point couleur du type centré verticalement sur la carte).
- Frise : trait vertical + point à la couleur du type. Une version « graduée » (règle façon Figma) a été testée puis abandonnée par l'utilisateur (prenait trop de place) : ne pas la remettre.
- `MomentCard` : bloc date à gauche (jour en grand + mois, demandé : la date doit être bien visible), kicker (type seul) à la couleur du type, sans liseré à gauche (retiré à la demande) (`KINDS`), chips note / Love / plateforme / lieu / « avec X » ou « par X », pas de commentaire dans la frise (demande utilisateur). Toucher = `MomentDetail` (photo, note en grand + barre, chips, commentaire, bouton « Modifier » si c'est le mien) → `MomentSheet` (édition).
- Champ « Précision » supprimé du formulaire. Jeu vidéo : coche « Platiné » stockée dans `detail = 'Platine'` (pas de colonne en plus), chip trophée ; cochée, la plateforme est imposée à « PlayStation » et non modifiable (`lockPlatform`, demande utilisateur). Note 0–10 en dégradé de la palette de l’app (`RATING_STOPS` : corail #FF5A5F → #FF8A4C → #F3A6C8 → #B7A9F7 → #7FD4F0, `ratingColor` ; pas de vert/rouge génériques, jugés hors palette) dans le sélecteur, le chip et le détail. Photo du détail : toucher → `PhotoViewer` plein écran (portal, fond noir, pinch-zoom) avec bouton « Télécharger » (lien `download` sur la data URL, nom = titre-date.jpg). **Pas de note pour une activité** (demande utilisateur) : champ masqué, `rating` enregistré à null, jamais affichée.
- Partage : icône dans `MomentDetail` (ou `ShareRow` à la création), notification `timeline_shared` aux nouvelles personnes. Voir « Partage : une seule icône ».
- Calendrier : plus de point sur la grille pour les moments (retiré à la demande, 2026-12-18), seulement une ligne grise « TIMELINE · titres » sous le jour sélectionné (→ /timeline). Types/couleurs partagés dans `lib/timeline.js`.

## Page Voyage (`/travel`, 3e onglet de l'Agenda)

Ajoutée 2026-12-18 à la demande de l'utilisateur (il donnera d'autres éléments ensuite).
- **Globe** `components/Globe.jsx` (style Kaizen, demande utilisateur : sphère noire, continents en points, contour et halo aurore, pays visités en dégradé aurore, frontières visibles seulement de près) : canvas + `d3-geo` (projection orthographique) + `world-atlas/countries-110m.json` (chargé en lazy, pays identifiés par code ISO numérique → alpha-2 via `i18n-iso-countries`). Glisser = tourner (inertie), pincer / molette / boutons +/− = zoomer, toucher un pays = `onPick(code)`, `focus` = pivote et zoome sur des pays, rotation lente au repos (`autoSpin`). Couleurs = `--color-dark` du thème. Les très petits pays (Singapour, Malte…) n'existent pas à l'échelle 110m : ils ne se colorent pas.
- Couleur d'un pays = statut de ses voyages (`STATUS` dans `lib/travel.js`) : en cours `#FF8A4C` > visité `#B7A9F7` > prévu `#7FD4F0`. Toucher un pays coloré = filtre la frise (chip pour effacer).
- Frise : voyages par année, ordre **chronologique** (plus ancien en haut), `TripCard` (statut, « Dans N jours » / « Jour 3 / 8 », drapeaux, couverture en fondu).
- Détail `/travel/:id` (`pages/Trip.jsx`) : en-tête (couverture, statut, pays, partage, nb de photos), petit globe centré sur les pays, bande des jours J1…Jn collante, puis pour le jour : logement (peut couvrir plusieurs nuits : `day` → `end_day`), activités et trajets triés par heure puis ordre d'ajout. Trajet = ligne pointillée + mode (`MODES`), départ proposé = dernier lieu du jour. Photos multiples sur chaque élément (`photos text[]`, JPEG base64 réduits par `resizePhoto`), visionneuse `PhotoViewer` (exportée de Timeline.jsx).
- **Nouvelle activité : lieu et date depuis la photo** (demande 2026-12-19, nom laissé libre) : `lib/photoMeta.js` lit l'EXIF du fichier d'origine (`exifr` lite, chargé à la demande) → GPS + `DateTimeOriginal` ; lieu en français via Nominatim (OpenStreetMap) ; jour + heure appliqués seulement si la date tombe dans le voyage. Une seule fois par nouvelle activité (première photo qui a des infos), lieu rempli seulement s'il est vide. Android retire souvent le GPS des photos de la galerie.
- Tables : `trips` (`title`, `countries text[]` alpha-2, `start_date`, `end_date`, `cover`, `note`, `shared_with uuid[]`) et `trip_items` (`kind` logement|activite|trajet, `day`, `end_day`, `time` texte « 14:30 », `title`, `place`, `to_place`, `mode`, `duration`, `note`, `photos`, `position`). RLS : voyage modifiable par son créateur seul, lisible par `shared_with` ; éléments modifiables par le créateur ET les personnes avec qui il est partagé (`can_access_trip`). Notification `trip_shared` (message simple). Migration `supabase/travel_migration.sql` ; si absente, carte « Tables à créer ».
- Composants communs (TripSheet, CountryPicker, TripCard, icônes) : `components/TravelParts.jsx`.
- **Vols** (demande utilisateur : c'est la 1re chose à remplir après la création) : `trips.flights` jsonb `[{ label, segments: [{ from, to, date, dep, arr_date, arr, number }] }]`, une escale = un segment de plus dans un vol ; les vols entre l'aller et le retour s'appellent « Correspondance » (vols entre pays du voyage, bouton « Ajouter une correspondance ») — vocabulaire voulu par l'utilisateur. Nom du trajet selon sa place, sans choix manuel (1er = Aller, dernier = Retour, entre = Correspondance ; le sélecteur Aller/Retour/Vol a été retiré, jugé incompréhensible). Aller et Retour ne peuvent pas être retirés (demande utilisateur, « pour le moment ») : seuls les vols du milieu ont « Retirer ». Icône avion = dessin Lucide « plane ». Après la création, `TripSheet` ouvre `/travel/:id?vols=1` → `FlightsSheet` s'ouvre. `FlightsCard` (sous l'en-tête) : « Étape 1 · Ajoute tes vols » si vide, sinon horaires, durées et escales (`layoverMinutes`). Chaque segment apparaît aussi dans son jour comme trajet en avion (`flightItemsOfDay`, toucher = modifier les vols). Vols modifiables par le créateur seul.
- **Déplacements** (demande utilisateur : « juste déplacement car plus tard il y a train / voiture / bateau ») : la carte et la fenêtre s'appellent « Déplacements » (« Étape 1 · Ajoute tes déplacements »). Chaque trajet a un `mode` (`JOURNEY_MODES` dans `lib/travel.js` : avion par défaut, train, bus, voiture, bateau) qui change l'icône, le nom des segments (Vol / Train / Route…), des arrêts (Escale / Changement / Pause) et le placeholder du numéro. Données toujours dans `trips.flights` (pas de nouvelle colonne). Dès 2 pays, `FlightsSheet` met d'office une correspondance par changement de pays (demande utilisateur), datée à la fin du pays quitté, avec « 🇵🇹 Portugal → 🇪🇸 Espagne » ; elles ne se retirent pas et restent à leur place même vides (seules les correspondances en plus ont « Retirer »). Aller, retour et correspondances s'affichent en **carrousel** (demande utilisateur) : onglets + balayage scroll-snap (`Carousel` dans Trip.jsx), dans la carte (ouvre sur le prochain trajet) et dans `FlightsSheet`.
- **Trajets sur le globe** (demande utilisateur : « petits traits en pointillé des lieux de départ et d'arrivée ») : le globe du détail trace chaque segment en arc pointillé (grand cercle, point à chaque bout) via la prop `routes` de `Globe` ; le cadrage inclut ces arcs. Lieux trouvés par `lib/geoPlaces.js` (`locate` : code IATA en majuscules, sinon nom de ville anglais/français) dans `lib/geoPlaces.txt` (OurAirports, domaine public, ~4 000 aéroports + villes + alias français ; chargé à la demande). Lieu inconnu = pas de trait. Dans la carte Déplacements, le trait entre départ et arrivée est aussi en pointillé.
- **Bande des jours fixée en bas** (demande utilisateur) : `<nav>` fixe en bas avec « Tout » (sélectionné par défaut, `day = null`) puis J1…Jn ; retoucher le jour actif revient à « Tout ». « Tout » = tous les jours listés à la suite et tous les déplacements sur le globe ; un jour = seulement ce jour dans la liste, et sur le globe ses segments de déplacement, ses trajets et ses activités (points turquoise), via `tripGeo` (`lib/geoPlaces.js`). Activités et trajets du jour ne sont placés que s'ils tombent dans les pays du voyage (`locate(..., strict)`, sinon « Belém » partirait au Brésil). Le globe cadre ces éléments (zoom max 5 sans pays, 3,2 avec).
- **Voyages dans le Calendrier et la Timeline** (demande utilisateur : « juste le gros bloc du voyage », pas ses activités) : Calendar.jsx charge les `trips` du mois (`fetchTrips`) et les ajoute à `calEvents` comme une barre « Voyage » (thème `teal`) du départ au retour, `isTrip` (jamais une activité) ; au jour choisi, carte « Voyage · dates » qui ouvre `/travel/:id`. Timeline.jsx ajoute chaque voyage comme un moment `isTrip` à sa date de départ, affiché avec `TripCard` ; il compte pour chaque année et chaque jour qu'il touche, n'apparaît qu'avec le filtre « tous », pas dans la heatmap ni les compteurs.
- **Billets PDF** (demande utilisateur, « que ce soit sécurisé ») : bouton « Importer le billet (PDF) » par trajet. Lecture **sur l'appareil** avec `pdfjs-dist` (`lib/tripDocs.js` → `pdfLines`) puis `lib/ticketParse.js` (`parseTicket`, dates FR/EN/ES/PT/DE/IT, codes aéroport, n° de vol, heures, arrivée +1 j) remplit les segments ; s'il y a plus de 24 h entre deux vols, le billet est découpé (2 groupes depuis l'aller = aller + retour) et joint aux deux. Aucun service tiers. Envoi seulement à l'enregistrement, dans le bucket Supabase **privé** `trip-docs` (`supabase/travel_docs.sql` : PDF seul, 10 Mo, chemin `<id voyage>/<uuid>.pdf`, lecture = personnes du voyage via `can_access_trip`, ajout/suppression = créateur via `is_trip_owner`), référencé dans `flights[].docs = [{ path, name }]`. Lecture par lien signé de 60 s (`getDoc`). Hors ligne : `syncOfflineDocs` (à l'ouverture du voyage) garde dans Cache Storage `trip-docs-v1` les billets des trajets de la veille à J+2 et efface ceux de plus de 2 jours ; `sw.js` ne supprime plus que ses propres caches `hadetools-*`. Le jour J, gros bouton aurore « Montrer le billet » dans la carte ; bouton billet aussi sur le trajet du jour. `DocViewer` = plein écran, pages rendues en canvas, Télécharger. Worker pdf.js = `.mjs` (`AddType text/javascript .mjs` dans `public/.htaccess`).
- **Logements = étape 2** (demande utilisateur : sortis des jours comme les vols) : `LodgingsCard` sous `FlightsCard` (« Étape 2 · Ajoute tes logements · N nuits à couvrir » si vide, sinon liste avec dates d'arrivée → départ, nb de nuits, photos, « N nuits sans logement », « Ajouter un logement » sur la 1re nuit libre). Nuits = tous les jours sauf le dernier. Dans un jour, seulement une pastille « Nuit à … ». Saisie = `LodgingsSheet` : tous les logements dans la même fenêtre (comme les vols, demande utilisateur), « Ajouter un logement » commence à la nuit qui suit le dernier, enregistrement = mises à jour + ajouts + suppressions de `trip_items`.
- **Dates par pays** (demande utilisateur, obligatoires dès 2 pays) : `trips.country_dates` jsonb `{ PT: { start, end } }`, proposées en répartissant le voyage (`splitDates`) puis ajustables ; drapeau du pays sur chaque jour (`countriesOfDay`). Colonnes ajoutées par `supabase/travel_flights.sql` (aussi en fin de travel_migration.sql) ; le front n'envoie `country_dates` que si utile.

## Page Jeux (`/games`)

- `pages/Games.jsx` : liste des jeux (carte « Le Grand Sondage » sur fond chrome liquide) + emplacement « Bientôt » en pointillés sans image (demande de l’utilisateur : il ne doit pas ressembler à un jeu ; exception à la règle des états vides).
- `/games/sondage` → `pages/SurveyGame.jsx` : jeu de sondage (mécanique générique « on a demandé à 100 personnes »). Ne pas reprendre le nom, le visuel ni les questions d'une émission TV existante.
  - Setup : 2 à 6 équipes (joueurs optionnels), nombre de manches, gestion des questions.
  - Manche en **mode animateur** (demande de l'utilisateur) : le téléphone est tenu par l'animateur qui voit toutes les réponses ; les équipes répondent à l'oral **à tour de rôle**. Tap sur une réponse = attribuée à l'équipe dont c'est le tour (+ points), « Faute » = une croix pour cette équipe ; dans les deux cas le tour passe à l'équipe suivante non éliminée. 3 fautes = éliminée de la manche. Tap sur une équipe du tableau des scores = lui donner la main. Annuler, Terminer la manche. Pas de saisie clavier.
  - État de manche = journal `log` d'actions (`ans` / `ko` / `turn`) rejoué par `deriveRound` (annulation simple) ; les scores sont validés à « Manche suivante ».
  - Tout est en localStorage (pas de table) : `survey_game` (partie en cours), `survey_game_teams`, `survey_questions` (questions importées), `survey_questions_samples` (exemples on/off).
- `lib/surveyQuestions.js` : `SAMPLE_QUESTIONS` = 8 questions de base + `lib/surveyBank.txt` (98 questions originales écrites pour l'app, chiffres plausibles mais inventés, importées en `?raw`) ; les questions déjà jouées sont évitées (`survey_played`) jusqu'à épuisement, `parseQuestions(text)` (format `? Question` puis une ligne par réponse `Réponse | points | alias1, alias2`, ou JSON), `questionsToText`.

- `/games/flags` → `pages/FlagGame.jsx` : « Red flag ou Green flag ? », jeu de groupe sur un téléphone. Une situation s'affiche, le groupe vote en même temps (pouce bas/haut), l'animateur compte avec −/+1, « Révéler le verdict » (red / green / divisé, barre de répartition), carte suivante ; bilan final (nb de red/green, carte la plus débattue, plus gros red flag). Thèmes filtrables, nombre de cartes réglable.
  - Cartes : `lib/flagCards.txt` (125 situations originales, 5 thèmes : Amour, Amitié, Quotidien, Soirée, Travail ; format « # Thème » puis une ligne par carte) parsé par `lib/flagCards.js`. localStorage : `flags_game`, `flags_game_cats`, `flags_played` (pas de répétition jusqu'à épuisement).
  - Carte de la liste Jeux : fond chrome teinté rouge/vert (`tint`, mix-blend-color) pour la distinguer du Grand Sondage.

## Page Checklist (`/checklist`)

### Switch Checklist / Worklist
Switch compact pleine largeur (`h-8`, `bg-soft`, `rounded-[8px]`) persisté dans `localStorage('ck_viewMode')`.
- `viewMode` state : `'checklist'` | `'worklist'`

### Mode Worklist
- Stats (Total / Faites / En retard), navigation par jour, filtres, tags, liens Jira/Figma, DnD
- Barre de recherche + filtre visible
- Tâches du jour courant uniquement ; les non-faites restent sur today
- `top-[248px]` pour le contenu (header 76px + switch + search + date nav)

### Mode Checklist
- Pas de stats, pas de date, pas de tags ni liens
- Organisé par **groupes** (ex : Courses, Ménage) — le bouton `+` crée un groupe, les tâches s'ajoutent à la volée inline dans chaque groupe
- Groupes persistés dans `localStorage('ck_groups')` — existent même vides
- Tâches persistantes sans filtre de date — supprimées uniquement manuellement
- Ajout à la volée inline par groupe (Entrée = valider et rester ouvert, Échap/blur = fermer)
- Suppression individuelle de tâche possible même si cochée
- `top-[188px]` pour le contenu (header 76px + switch + search, sans date nav)
- La navigation de jour est masquée (`hidden`) en mode checklist
- Empty state : "Aucun groupe" si `ckGroups.length === 0` et pas d'items

### Actions sur les groupes (header de groupe)
Tous les boutons sont dans un seul `div` flex à droite. Les actions disponibles dépendent du rôle :
- **Owner du groupe** (`ckGroups.includes(group)`) : icône partage · icône réinitialiser · icône supprimer groupe
- **Visiteur d'un groupe partagé** : aucun de ces boutons
- **Tous** (si groupe partagé) : icône coches séparées · icône départager (share barré)

Un groupe est considéré "own" uniquement s'il est dans `ckGroups` (localStorage) — même si l'utilisateur a des items dedans après avoir rejoint un groupe partagé.

### Inline edit de tâche
- Cliquer sur le texte d'une tâche non cochée → input inline avec `ckEditingId` / `ckEditLabel`
- Entrée ou blur → `saveCkItemLabel()` → UPDATE label en DB + toast "Tâche modifiée"
- Seuls les items créés par l'utilisateur courant sont éditables

### Toast notifications
- `ckToast` state + `ckToastRef` (setTimeout 2000ms)
- `showCkToast(msg)` appelé sur toggle coche et édition label
- Affiché `fixed top-4 right-4`, `bg-primary text-white`, disparaît automatiquement

### Partage checklist
- `ckGroupShares` : `{ groupName: [{ id, name }] }` — persisté dans `localStorage('ck_group_shares')`
- `is_shared = true` sur les items si le groupe a des utilisateurs dans `ckGroupShares`
- Le partenaire peut ajouter des items dans un groupe partagé — ses items ont son propre `user_id`
- Quand le partenaire ajoute à un groupe partagé, `addCkGroup` n'est PAS appelé (évite de lui donner les droits de gestion)
- `ck_hidden_partner_groups` (localStorage) : liste des groupes partagés masqués par le partenaire — bouton "Réafficher" disponible en bas de liste

### Coches séparées
- `ckSeparateChecks` : `{ groupName: boolean }` — persisté dans `localStorage('ck_separate_checks')` sur chaque appareil
- Activé via icône dans le header de groupe (visible si `groupIsShared || hasPartnerItems`)
- En mode séparé : chaque utilisateur a ses propres coches (`done` = créateur item, `done_shared` = autre)
- Affichage : deux mini-coches colorées (violette "Moi" + amber partenaire) par tâche
- `is_linked` par tâche : icône chaîne entre texte et bouton supprimer — une seule coche pour les deux
- Coche liée : `toggleCkItemLinked` met `done` ET `done_shared` à la même valeur

### Création de groupe (`showCkModal`)
- Champ nom du groupe uniquement (requis)
- `ckForm` : `{ group: '', sharedWith: [] }`

### Décorations cottagecore (tâches checklist)
- 8 patterns, hash = `(parseInt(uuid.slice(-3,-1), 16) + itemIdx * 3) % 8`
- 3 décos par tâche, positions alternées haut/bas avec positions horizontales variées

## Page Collection

Séries triées par ordre alphabétique (`localeCompare` fr, numérique). La ligne recherche + catégorie est `sticky` sous le sélecteur Collection / Envies (`UNDER_TOP_TABS`, pilules opaques `bg-elevated`) pour rester accessible en défilant ; le conteneur racine est en `overflow-x-clip` (un `overflow-hidden` casserait le sticky). Refonte 2026-12 (style de l'accueil) : encart résumé en haut (`CollectionHero` : tomes, séries, terminées, envies — compte aussi les tomes de la personne avec qui la collection est partagée ; fond chrome liquide en Kaizen), onglets Collection / Envies en pilule, recherche + catégorie sur une ligne, cartes `rounded-[24px]` avec « N / total tomes » + barre de progression aurore. Le bouton filtre (sans effet) a été retiré.

### Vues
Switch compact pleine largeur (`h-8`, `bg-soft`) **Collection / Envies** au-dessus du sélecteur de catégorie.
- `viewMode` state : `'collection'` | `'envies'`
- Le sélecteur Mangas/Comics s'applique aux deux vues

### Vue Collection
Affichage des `manga_collection` avec volumes, partage, etc.

#### Catégories
`Mangas` (AniList) · `Comics` (Open Library API). Stockées dans `manga_collection.category`.

#### Vignettes et écran détail (refonte 2026-12)
- Liste = vignettes (`MangaCard`) : pochette (ou initiale), titre, « tomes possédés / total » + barre de progression aurore (union de mes tomes et de ceux de la personne qui partage), pastilles propriétaires « Moi » / prénom (amber). Clic → écran plein écran de la série.
- Écran détail (dans `MangaCard`, état `open`) : résumé tout en haut, avec le bouton « ⋯ » qui ouvre le menu des actions (`components/MoreMenu.jsx`, à réutiliser ; demande utilisateur 2026-12-24), grille de tous les tomes (6 colonnes, clic = cocher/décocher, ou choisir à qui il est si la collection est partagée, `+` si en cours), légende des couleurs, actions : Modifier le titre · Modifier la pochette · Marquer terminée / en cours · Retirer le dernier tome · Supprimer la série (seules celles autorisées s'affichent pour une série du partenaire).

- **Modifier la pochette** (demande utilisateur 2026-12-24, `components/CoverSheet.jsx`) : toucher la pochette de la fiche, ou l'action du même nom. Image de l'appareil (`lib/coverImage.js`, 200×280 en base64) ou pochette trouvée par la recherche (AniList / Open Library), aperçu puis Enregistrer. La pochette change pour les deux personnes (demande utilisateur 2026-12-24), aussi sur une série que seul le partenaire possède : fonction SQL `set_collection_cover(p_mal_id, p_cover)` (`manga_collection_cover.sql`). Sans elle, seule ma ligne change et la fenêtre le dit.

#### Filtres (demande utilisateur 2026-12-24)
Bouton rond en bas, à droite de « Ajouter un manga » (demande utilisateur 2026-12-24, comme dans Photos) → `FilterSheet`, règles dans `matchesFilter` :
- **À qui ?** (seulement si partagée) : Tous / Moi / prénom / Les deux. « Moi » = moi seul y ai des tomes ; « Les deux » = chacun y a au moins un tome (`seriesOwners`, utilisé aussi par les pastilles de la vignette).
- **État** : Tomes à acheter (il manque un tome dans la collection commune, comme la barre de la vignette ; une série en cours y est donc toujours, l'app ne connaît pas le dernier tome paru) / Terminées (parution finie, `ongoing = false`, même s'il manque des tomes).
- Les filtres actifs s'affichent au-dessus de la liste (toucher = retirer). La série dont la fiche est ouverte (`openId`) reste dans la liste même si elle sort du filtre, sinon sa fiche se fermerait. Ouvrir une série depuis la fenêtre d'ajout retire les filtres.

#### Confirmation de suppression (`ConfirmSheet`, dans `Collection.jsx`)
BottomSheet avec titre, message, boutons **Annuler** (`bg-soft text-primary`) / **Supprimer** (`bg-[#ef4444]`).
- Décocher un tome que je possède (chip de volume) → « Supprimer le tome N ? » avant `toggleVolume(n, true)`
- Cocher un tome reste immédiat (pas de confirmation)
- **Collection partagée** (demande utilisateur 2026-12-24) : toucher un tome ouvre `VolumeSheet`, « Moi / prénom / Les deux » + « Retirer le tome ». Un ajout est immédiat ; un choix qui retire le tome à quelqu'un demande confirmation. Écriture par `handleVolumes` (une à la fois, ma liste est relue avant d'écrire car l'autre peut la modifier) ; la ligne de l'autre passe par la fonction SQL `set_partner_volume` (migration `manga_collection_volume_owner.sql`), qui crée la série chez elle si besoin. `item.partner` = `{ id, name }`, null si pas de partage.
- **Dès l'ajout d'une série** (demande utilisateur 2026-12-24) : « Pour qui ? » dans `AddMangaSheet` (`OwnerChoice`, « Moi » par défaut, masqué sans partage), écrit par `handleAdd`. Pour l'autre seul, une ligne vide chez moi sert de modèle à `set_partner_volume`, puis est supprimée.
- **Plusieurs tomes d'un coup** (demande utilisateur 2026-12-24) : « Sélectionner » dans la carte Tomes (`picked`), raccourci « Tous les manquants », bouton fixe « Ajouter N tomes », puis le même choix de personne (sans partage : ajout direct). Le choix dit à qui sont tous les tomes sélectionnés (« Camille » = à elle seule, donc retirés chez moi, avec confirmation ; correction utilisateur 2026-12-24). Sans partage : ajout seulement. Pour l'autre : un appel `set_partner_volume` par tome.
- Menu ⋮ → Supprimer → confirmation avant `onDelete`

#### Couleurs des chips de volumes (partage)
- `#6c63ff` (violet foncé) — possédé par les deux
- `#ada7fd` (violet clair) — possédé uniquement par moi
- `#fbbf24` (amber) — possédé uniquement par l'autre
- `#d5d3dc` (gris) — non possédé

#### Partage de collection
- Bidirectionnel : à l'acceptation, un partage inverse est créé automatiquement
- `fetchCollection` fusionne `my items` + `shared items` par `mal_id`
- Temps réel : abonnement sur `collection_shares` pour refetch auto
- Fenêtre commune (`CollectionShareSheet` → `ShareSheet`), arrêt dans les deux sens

#### Recherche / ajout
- Mangas : `useMangaSearch` → AniList (GraphQL), 10 s max puis message d'erreur
- Comics : `useComicsSearch` → Open Library `/search.json?q=&limit=5&fields=key,title,cover_i,author_name`
- Création manuelle disponible dès qu'il y a du texte (même pendant la recherche)
- **Jamais deux fois la même série** (demande utilisateur 2026-12-24) : `findSame` (`lib/seriesMatch.js`) compare l'identifiant puis tous les noms connus (français, anglais, japonais) avec la collection commune. Résultat déjà présent = pastille « Déjà ajouté », le toucher ouvre sa fiche ; même contrôle pour la création manuelle et le titre modifié avant l'ajout. Un manga et son roman du même nom restent deux séries.
- Titre éditable dans la vue de confirmation
- Image cliquable → picker fichier → resize canvas → base64

### Vue Envies (`collection_wishlist`)
Liste de souhaits sans notion de tomes ni de partage.
- `WishlistCard` : titre + bouton supprimer uniquement
- `AddWishlistSheet` : BottomSheet avec un seul champ titre
- Migration : `supabase/collection_wishlist_migration.sql`

## Page Sport

- Exercices en **carrousel** (scroll-snap horizontal, un exercice par écran, points sous le carrousel, `activeExo`) : en-tête (nom + Conseils, modifier/supprimer), **visuel** au milieu (`MuscleFigure full`, corps entier avec le muscle en aurore, cœur pour le cardio ; toucher = conseils), puis les séries (modifier/ajouter). Demande utilisateur 2026-12-18. Le bouton « Lancer le repos » a été retiré à sa demande le 2026-12-23 ; le repos démarre toujours tout seul après une série validée.
- **Chrono de séance** (demande utilisateur 2026-12-23) : le grand bouton du bas vaut « Ajouter une séance » (jour vide) → « Commencer la séance » (exercices présents) → chrono + « Terminer » (`SessionRunningBar`, 2e toucher s'il reste des séries) → « Reprendre la séance » si arrêtée avant la fin. La dernière série validée arrête le chrono. Heures en base (`sport_sessions.started_at` / `ended_at`), donc il survit à la fermeture de l'app. Oubli (8 h sans activité) : fermé à la dernière série, ou remis à zéro sans série (`closeForgottenSessions`, `lib/sessionTime.js`). Durée et pouls affichés sur la séance du jour (`SessionTimeRow`).
- Séance terminée (`sessionDone` : chaque exercice a au moins une série, rien en attente) = **verrouillée** : pas de modifier/supprimer d'exercice, pas d'« Ajouter une série », séries non modifiables, boutons d'ajout du bas masqués (demande utilisateur).
- Création/modification de séance type = **page plein écran** (`TemplateEditor`, retour du téléphone = fermer via `useBackClose`, bouton Enregistrer fixé en bas). Filtre par muscle (chips Tous / muscles / Cardio, seulement ceux qui ont des exercices). Liste = exercices déjà faits + catalogue `CATALOG` de `lib/exerciseGuide.js`.
- Séries : plus de croix, **glisser une ligne vers la gauche révèle un bouton corail « Supprimer », seul son toucher supprime** (`SwipeToDelete`, demande utilisateur 2026-12-22 ; glisser à droite ou toucher la ligne referme ; **seulement les lignes en attente : une série validée ne se supprime jamais**, demande utilisateur 2026-12-21, elle reste modifiable ; `touch-action: pan-y` sur la ligne pour ne pas faire défiler le carrousel). Séance terminée : pas de coche à droite des séries, pas de swipe. Numéro affiché = position (idx+1) ; nouvelle série = max(set_number)+1.
- Jour de récupération déclaré (`health_logs.is_recovery`) sans exercice → `RecoveryCard` (lune, « Récupération · Jour de repos »), différent de la journée vide (état vide chrome « Rien de prévu · Aucun exercice »).

- Jour vide passé (demande utilisateur 2026-12-20) : bouton « C'était un jour de repos » sous l'état vide → `health_logs.is_recovery = true` (upsert, même champ que « Récup » de l'accueil ; ne remplace pas une séance pour la série) ; sur un jour passé, `RecoveryCard` propose « Ce n'était pas un jour de repos » pour annuler.
- Jour passé sélectionné : les boutons « Ajouter une séance » et « Exercice » sont masqués (on ne peut plus ajouter de séance type ni d'exercice dans le passé ; les séries restent modifiables).

- Fin du minuteur de repos app en arrière-plan (demande utilisateur, Android) : **notification push** programmée côté serveur. `startRest()` → `scheduleRemote()` insère une ligne `rest_alarms` (fire_at) puis appelle la fonction `supabase/functions/rest-alarm` qui attend en tâche de fond (`EdgeRuntime.waitUntil`, max 140 s) puis envoie un push à tous les `push_subscriptions` de l'utilisateur (`npm:web-push`, secrets VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY / VAPID_SUBJECT). « Passer » supprime la ligne = pas de notification. `sw.js` : push `kind: 'rest'` → si l'app est à l'écran, pas de notification (l'app bipe elle-même), sinon notification avec vibration. Autorisation demandée au 1er toucher de validation de série (`primeRestAudio` → `askPushPermission`, `lib/push.js`, clé VAPID publique dans le code). Bip in-app plus fort (carré + compresseur, 3 salves) seulement si l'app est à l'écran à la fin. L'ancienne piste audio silencieuse a été retirée (elle coupait la musique). SQL : `supabase/push_rest_alarm.sql`. **Diagnostic** : Paramètres → Notifications (`components/PushCheck.jsx`, `diagnosePush` dans lib/push.js) teste chaque maillon (support, autorisation, service worker, abonnement, tables, fonction, secrets VAPID) et envoie une notification de test dans 8 s (`rest-alarm` avec `test: true` → `kind: 'test'`, affichée même app ouverte). La fonction renvoie aussi `devices` (nb d'abonnements) et logge les envois en échec.

- Fiche d'aide d'exercice (demande utilisateur) : toucher l'icône ou le nom d'un exercice (sous-titre « Muscle · Conseils › ») ouvre `ExerciseInfoSheet` : « Bien l'exécuter » (étapes numérotées), « Erreurs à éviter », « Équipement adapté ». Contenu dans `lib/exerciseGuide.js` (~35 exercices courants écrits pour l'app, recherche par mots-clés dans le nom libre, le plus long gagne ; sinon fiche générique selon le muscle ou cardio). Pour enrichir : ajouter une entrée dans `EXERCISES`.
- La mention « Terminé · N séries » sous le nom d'exercice a été retirée (jugée inutile).

Refonte 2026-12 (style de l'accueil) : semaine dans une carte arrondie (n'est plus sticky ; boutons jours `min-w-0` sinon la semaine déborde sur petits écrans), cartes exercice `rounded-[24px]` avec boutons ronds, champs de séries plus grands (h-9, sans flèches), « Ajouter une série » en pilule pointillée. L'encart résumé du haut a été retiré (jugé inutile). Jours de récup (`health_logs.is_recovery`) : petite lune dans la semaine si pas de séance ce jour-là.

### Séances types (`components/SportTemplates.jsx`, table `sport_templates`)
- Chaque exercice d'une séance type a `sets` / `reps` (stepper dans l'éditeur, 3 × 10 par défaut, cardio 1 série). Copier la séance ouvre directement ces séries (`plannedRows` dans Sport.jsx) avec le poids de la dernière fois. Un exercice sans série (ajout seul ou rechargement du jour) ouvre aussi ses séries : nombre et valeurs de la dernière fois.
- Choix d'exercice (éditeur et ajout seul) : `components/ExerciseSuggestions.jsx`, liste **visible** des exercices déjà faits filtrée en tapant (pas de `<datalist>` ni de menu flottant : invisibles sur iPhone). Lignes hautes (≥ 60 px, nom + muscle). Un toucher **sélectionne** l'exercice (bordure + coche aurore, champ rempli, re-toucher = désélectionner), puis on valide avec « Ajouter » (demande de l'utilisateur).
- Noms d'exercice affichés en entier (pas de `truncate`).
- « Séance validée » (carte aurore en haut) quand chaque exercice a ≥ 1 série et plus aucune ligne en attente ; « Terminé · N séries » sous le nom. × sur les lignes en attente pour retirer une série prévue.
- En bas : grand bouton « Ajouter une séance » (→ `TemplatesSheet`, puis chrono, voir plus haut) + bouton rond haltère avec pastille « + » aurore (ajout d'un seul exercice, ancien flux).
- Glisser une séance type vers la gauche (`SwipeRow`, pointer events, `touch-action: pan-y`) révèle « Supprimer » (une seule ligne ouverte à la fois).
- `TemplatesSheet` : liste des séances types, clic = copie leurs exercices dans le jour sélectionné (`ensureSession`, saute les exercices déjà présents par nom, puis `reloadKey` relance le chargement du jour). Crayon → `TemplateEditor` (nom, liste d'exercices, ajout nom + muscu/cardio + muscle, suppression). Un seul bouton en bas : « Nouvelle séance type » (pilule primaire, sans icône) ; les boutons « Créer depuis mes séances passées » / « Enregistrer la séance du jour » ont été retirés à la demande de l'utilisateur.
- Première ouverture avec une table vide : séances types créées **d'après les séances passées** (`templatesFromHistory` : séances regroupées par ensemble de muscles travaillés, ex. « Pectoraux · Triceps », exercices les plus fréquents, 8 max), sinon `DEFAULT_TEMPLATES`. Une seule fois (`localStorage('sport_templates_seeded_<uid>')`). Bouton « Créer depuis mes séances passées » pour relancer (même nom = exercices mis à jour).

### Progression (`components/SportProgress.jsx`)
- Petite carte sous la semaine (« N en hausse sur M exercices ce mois-ci »). Clic → écran plein écran : périodes 7 j / 1 m / 6 m / 1 an, 2 chiffres clés, puis une carte par exercice (ceux de la séance du jour d'abord) avec dernière perf., record, écart sur la période et courbe aurore. Mesure par séance : charge max (kg), sinon reps max (poids du corps), minutes totales en cardio. Données : 1 requête sur 365 jours jusqu'au jour affiché.
- État vide du jour : comme le calendrier (carte chrome liquide « Jour de repos / Aucun exercice » en Kaizen).
- **Charges moyennes** (demande utilisateur 2026-12-18) : `lib/strengthStandards.js` (`STANDARDS` = charge de série en multiple du poids de corps pour ~28 exercices du guide, ou reps moyennes au poids du corps ; niveau Débutant/Moyen/Avancé, repères Homme/Femme, gardés dans localStorage `sport_profile`). Poids de corps = dernier `health_logs.weight_kg`. Chaque carte de la progression montre « Moyenne : X kg × reps » + écart avec la dernière perf., et une ligne pointillée sur la courbe.
- **Générer une séance** (en haut de `TemplatesSheet`) → `components/SessionGenerator.jsx` : parties du corps (multi), poids, nombre d'exercices, niveau ; exercices du `CATALOG` alternant base / isolation, base en premier (4 séries), charges moyennes. « Lancer » passe par `applyTemplate` ; `plans` porte `weight`, utilisé par `plannedRows` seulement si l'exercice n'a pas d'historique.
- Migration : `supabase/sport_templates_migration.sql` (`id`, `user_id`, `name`, `exercises` jsonb `[{name,type,muscle}]`, `position`, `created_at`, RLS par `user_id`). Si la table manque, la feuille affiche un message.

### Calendrier semaine
- Sous-header `sticky top-[76px]` (dans `pt-[76px]` wrapper, même pattern que Collection)
- Navigation semaine passée/courante uniquement (pas de futur)
- Cellules : lettre du jour + icône selon majorité des exercices du jour (altère musculation, coureur cardio)
- Icône calendrier : `sport_exercises(type)` chargé → si `cardioCount > total/2` → `CardioIcon`, sinon `DumbbellIcon`
- Jour sélectionné : `bg-[#6c63ff] rounded-[4px]` · Jour actuel : `border border-[#6c63ff]`
- L'icône ne s'affiche que si au moins 1 exercice (pas de session vide)
- `toDateStr()` définie dans `src/lib/date.js`, importée par Sport et Checklist — utilise `getFullYear/Month/Date` (pas `toISOString`) pour éviter le décalage timezone
- Les perfs précédentes sont chargées en parallèle (`Promise.all`) au lieu de séquentiellement
- Autocomplete exercices : 1 seule requête via join `!inner` sur `sport_sessions`, s'ouvre vers le haut (`bottom-full`)

### Cartes exercice
- Header : icône du **muscle ciblé** (stroke SVG) sur fond violet `rounded-[4px]` (37×36px) + nom + muscle label + crayon édition + × supprimer
- Colonnes **PREC / KG / REPS** (musculation) ou **PREC / Kcal / Durée** (cardio)
- Durée cardio : format `M` (minutes entières) ou `M,SS` (ex: `60` = 60min, `1,30` = 1min30) — `parseDuration()` / `formatDuration()` dans Sport.jsx
- PREC = données de la session précédente pour ce numéro de série exact
- Toutes les séries validées : `bg-[rgba(108,99,255,0.08)]`
- ✓ rempli cliquable → remet la série en édition inline (UPDATE en DB à la revalidation)
- ✓ outline sur lignes en attente (disabled si champs vides) · × pour retirer une ligne en attente
- Saisir le poids sur la première ligne le propage à toutes les lignes en attente
- Valeurs min="0" sur tous les champs numériques

### Muscles (`sport_exercises.muscle`)
- 7 groupes : `pectoraux` · `biceps` · `triceps` · `dos` · `jambes` · `epaules` · `abdos`
- Icônes = silhouettes musculaires `components/MuscleFigure.jsx` (polygones de react-body-highlighter, MIT) : vue face/dos recadrée, muscle travaillé en dégradé aurore, reste du corps atténué. Cadrage par muscle dans `MUSCLE_FIGURES` ; cardio = buste atténué + cœur en dégradé. Pastilles d'icône sur `bg-soft`. (Les anciennes icônes `MUSCLES[].icon` ne sont plus affichées.)
- Migration : `supabase/sport_add_muscle.sql` (ALTER TABLE sport_exercises ADD COLUMN muscle text)
- Chips sur **une seule ligne scrollable horizontalement** (`overflow-x-auto`, `shrink-0` sur chaque chip)
- Chips masquées si type `cardio` sélectionné dans la modal
- Sélectionner un chip pré-sélectionne aussi `newExerciseMuscle`
- Choisir une suggestion autocomplete hérite du muscle de l'exercice existant

### Flow d'ajout exercice
- BottomSheet avec `innerClassName="overflow-visible"` pour que l'autocomplete ne soit pas clippé
- Formulaire : input nom (autocomplete) → chips muscle (masquées si cardio) → toggle muscu/cardio → bouton Ajouter
- Toggle Musculation / Cardio en pilule avec les silhouettes `MuscleFigure` (biceps / cardio). Les suggestions d'autocomplete aussi (type cardio → cœur) et choisir une suggestion reprend son type.
- Session auto-créée au premier `handleAddSet` via `ensureSession()`
- Exercice ajouté → ligne de saisie ouverte automatiquement
- Plusieurs lignes en attente simultanées possibles ("Ajouter une serie" toujours visible)
- Validation d'une série musculation → suppression de la ligne + déclenchement du `RestTimer`
- Validation d'une série cardio → suppression de la ligne uniquement (pas de RestTimer)

### Édition exercice
- Bouton crayon dans le header de la carte → BottomSheet avec nom pré-rempli + chips muscle
- `handleSaveExercise` → UPDATE `name` + `muscle` en DB

### RestTimer (`src/components/RestTimer.jsx`)
- Overlay fixe en **haut** de l'écran (`fixed top-6`), z-50
- 90 secondes, cercle SVG progressif, bouton "Passer"
- Bip sonore à la fin via Web Audio API (2 bips courts + 1 long)
- Se ferme automatiquement 1,2s après le bip

- Séries non validées (`addingSet`) sauvegardées dans localStorage `sport_pending_<date>` (par id d'exercice) et restaurées au chargement du jour : on les retrouve après avoir quitté l'app.
- Progression (`SportProgress embedded`) affichée seulement dans la carte « Séance validée » (`SessionDoneCard` children), plus en carte séparée (demande utilisateur).
- Dernière série du jour (tous les exercices ont une série, plus rien en attente) : pas de minuteur de récup ; si c'est aujourd'hui, `StreakModal` montre les jours d'affilée qui défilent de l'ancien au nouveau chiffre (`fetchStreakChange` dans lib/streak.js, même calcul que l'accueil via `computeDayStreak`).
- Minuteur de récup global : `RestTimerHost` monté dans App.jsx, lancé par `startRest()` (components/RestTimer.jsx). Heure de fin dans localStorage `rest_timer_end` → suit les changements d'onglet et les rechargements. Affiché sous l'en-tête (top 84px, z-[29]) pour ne pas bloquer le menu.

## Page Calendrier (`/calendar`)

### Vue mensuelle
- Swipe horizontal sur la grille (≥ 50 px, plus horizontal que vertical) = mois suivant/précédent ; la grille glisse (`.cal-slide-next/prev` dans styles/index.css)
- Navigation `< Mois Année >` sticky sous le header (`top-[76px]`) — flèches simples sans fond rond ; toucher « Mois Année » ouvre `MonthPicker` (feuille : année ± + grille des 12 mois + « Aujourd’hui »)
- Grille `grid-cols-7`, en-têtes L M M J V S D
- Jour sélectionné : `bg-primary rounded-full text-white` · Aujourd'hui : `border border-primary rounded-full`
- Barres d'événements sous les numéros (pas de dots) — span multi-jours entre colonnes
- `toDateStr()` importé depuis `src/lib/date.js`
- Icône sport (haltère ou coureur) en fond des numéros de jours à `opacity: 0.45` si une séance existe ce jour — type majoritaire parmi les exercices de la séance (cardio si `cardioCount > total/2`, sinon strength)

### Barres d'événements
- Approche `allBars` : tous les events traités uniformément, qu'ils durent 1 jour ou plusieurs
- `endDs = e.end_date ?? e.event_date` → single-day = barre dans une seule cellule
- Positionnement : `left: calc(startCol/7 * 100% + inset)` / `right: calc((6-endCol)/7 * 100% + inset)`
- Border-radius : arrondi uniquement du côté où l'event commence/finit dans la semaine (plat si coupe la ligne)
- Couleurs : mes events → selon `color` stockée + thème · partner → amber (`rgba(251,191,36,0.85)`)
- Clic sur une barre → sélectionne le premier jour couvert dans la semaine
- **Lane packing** : events non-chevauchants partagent la même ligne — algorithme d'assignation par lane, hauteur du bloc = `maxLane * 20px`

### Panel événements du jour
- S'affiche sous la grille quand un jour est sélectionné
- Empty state : `bg-white/60 border rounded-[12px] h-[64px]` avec titre bold primary + sous-titre accent (même pattern que les autres écrans)
- EventCard : fond `bg-soft` (violet) si mes events ou si je participe · fond `rgba(251,191,36,0.10)` (amber) si event partenaire sans participation
- Badges : amber "Prénom participe" sur mes events `is_shared=true` · violet "Je participe" sur events partenaire `is_shared=true` · amber "Prénom" sur events partenaire `is_shared=false`
- Boutons crayon + × uniquement sur mes propres events (pattern `style={{ minWidth:0, minHeight:0 }}`)

### Partage (`CalendarShareSheet`)
- Fenêtre commune (`ShareSheet` + `useTabShares`), icône dans `right` du header ; invitation → notification `calendar_share_request`
- Dans les deux sens : le partage inverse est créé à l'acceptation (`acceptTabShare`), l'arrêt supprime les deux

### Thèmes d'événements (couleur liée au thème)
- La couleur n'est plus choisie librement : on choisit un **thème** (`ThemePicker`, grille 3×2 dans le formulaire) et la couleur en découle. Clé stockée dans `calendar_events.color` (pas de migration) :
  `violet` Neutre · `blue` Travail · `rose` Couple · `orange` Concert / festival · `teal` Voyage · `red` Médical. `green` = ancienne couleur sans thème (« Autre »), gardée pour l'existant mais plus proposée.
- `EVENT_COLORS` porte `label`/`icon` ; `ThemeIcon` dessine l'icône (calendrier, mallette, cœur, note, avion en papier, croix). EventCard : pastille = icône du thème, kicker = thème (sauf Neutre) · heure · période.
- Variantes `bar`/`card` (Kaizen/violet) et `barCC`/`cardCC` (cottagecore) ; `getEventColor(colorKey, isMine, isCottagecore)` → `{ bar, card, text }` — events partenaire toujours amber.

### Formulaire ajout/édition
- Titre (requis) · Thème · Date début · Date de fin (optionnelle) · Heure (optionnelle) · Toggle "[Prénom] participe" (visible si partage accepté)
- `end_date` ignorée si ≤ `event_date` (stocké null)
- `fetchEvents()` appelé directement après INSERT (pas de dépendance au temps réel pour le rafraîchissement immédiat)

### Notifications
- `calendar_share_request` : envoyé à l'invitation de partage
- `calendar_share_accepted` : envoyé à l'acceptation (géré par `useNotifications.js`)
- `calendar_event_shared` : envoyé au partenaire quand `is_shared=true` (ajout ou modif)
- **Rappel la veille** (demande utilisateur 2026-12-26) : fonction `supabase/functions/event-reminder`, lancée par pg_cron (`supabase/event_reminder.sql`), à 19 h heure de Paris (2e passage à 20 h pour les ajouts tardifs). Push + ligne `calendar_reminder` dans la cloche pour l'auteur et, si `is_shared`, les personnes au partage accepté. Une seule notification par personne, jour de début seulement, jamais deux fois (`calendar_reminders`). Anniversaires et voyages non compris.

### Présentiel
- Toggle discret à droite du label de date dans le panel du jour — icône maison + texte "Présentiel"
- Inactif : opacité 0.4 · Actif : opacité 1, icône remplie
- Petit point (w-1 h-1) sous le numéro de jour sur la grille, opacité ~0.45
- Table `presentiel_days` : `user_id` + `day_date` (unique), RLS CRUD par `user_id`
- Migration : `supabase/presentiel_migration.sql`
- Toggle optimiste (state local mis à jour avant confirmation Supabase)

### Icône sport sur le calendrier
- Icône haltère (strength) ou coureur (cardio) à `opacity: 0.45` dans le fond du numéro de jour
- Couleur : `white` si jour sélectionné · cottagecore `#a36252` · violet `rgb(var(--color-primary))`
- Visible uniquement si la séance a au moins 1 exercice (sessions vides ignorées)
- Type = majoritaire parmi les exercices (`cardioCount > total/2` → cardio, sinon strength)

### Anniversaires (récurrence annuelle)
- Table `calendar_birthdays` (`name`, `day`, `month`, `birth_year` optionnel) : `supabase/calendar_birthdays_migration.sql` (RLS : propriétaire + lecture par les partages de calendrier acceptés, comme `calendar_events`). Si la table n'existe pas, le calendrier marche sans.
- Ajout depuis « Ajouter un événement » : sélecteur Événement / Anniversaire en haut de la feuille → `BirthdayForm` (nom, date, « Je connais l'année » pour afficher l'âge). Modif/suppression depuis la carte.
- Grille : petite pastille rose (#F3A6C8, cottagecore #c0707a) avec un gâteau, en haut à gauche du numéro (haut droite = Timeline, bas = présentiel, fond = sport). 29 février → 28 les années non bissextiles.
- Panneau du jour : `BirthdayCard` (« Anniversaire · N ans ») au-dessus des événements ; l'état vide n'apparaît que s'il n'y a ni événement ni anniversaire.

### Cottagecore
- EventCards : 4 variantes, `decoIdx = parseInt(id.replace(/-/g,'').slice(-2), 16) % 4`
- Bouton fixe : 6 décos (même pattern Expenses/Sport)

## Comportements spécifiques Expenses

- **Tags** : saisie libre, majuscules autorisées, Entrée/virgule pour valider. Suggestions issues des tags existants.
- **Dates** : initialisées à aujourd'hui. Format `YYYY-MM-DD`.
- **Groupement par date** : trié par `expense_date ?? created_at` décroissant, séparateur de date par groupe.
- **Notifications** : créées côté client après INSERT expense (→ débiteur) et après INSERT reimbursement (→ payeur).

## Objectifs Challenge LoL / Challenge Valorant (`kind = 'lol_challenge' | 'valorant_challenge'`)

Demande utilisateur (2026-12-19) : « même principe que Challenge TFT ». Saisie manuelle toujours possible. **LoL : import automatique** via l'Edge Function `supabase/functions/lol-sync/index.ts` (même secret `RIOT_API_KEY` que tft-sync ; `RANKED.lol_challenge.sync`), lancée à l'ouverture et par « Synchroniser avec Riot » : parties classées solo/duo (queue 420, remakes ignorés) depuis la création de l'objectif, résultat, champion (`championName` Riot), rôle, KDA ; rang actuel dans `config.live`, donné seulement à la partie la plus récente. Parties importées = `match_id` + `source = 'riot'`, sans review (« Review à écrire ») : migration `supabase/ranked_games_riot_sync.sql`. **Valorant : import automatique** via `supabase/functions/valorant-sync/index.ts` et l'API **non officielle** HenrikDev (`api.henrikdev.xyz`, secret `HENRIKDEV_API_KEY`, choisie par l'utilisateur car l'API Valorant de Riot n'est pas ouverte aux clés de dev ; peut casser sans prévenir) : v3/mmr (rang actuel), v2/mmr-history (rang et RR après chaque partie, donc chaque partie importée a son rang), v4/matches `mode=competitive&size=10` (résultat, agent, carte, KDA). Mêmes colonnes que LoL (`match_id`, `source`).
- Rangs et calculs : `lib/ranked.js` (`RANKED[kind]` = tiers + couleurs, divisions, unité LP/RR, rôles LoL, lien op.gg / tracker.gg). LoL : Fer → Diamant (IV…I) puis Master/Grandmaster/Challenger ; Valorant : Fer → Immortel (1…3) puis Radiant. Grandmaster/Challenger = points visés au-dessus de Master (300/800 par défaut, hypothèse).
- `config = { riot_name, riot_tag, region, start, target }`. Écran, carte d'accueil, fiche de partie, réglages : `components/RankedChallenge.jsx` (emblèmes dessinés, pas les logos des jeux).
- Table `ranked_games` (`supabase/ranked_games.sql`, à lancer par l'utilisateur) : `game`, `result` win|loss|draw (nul = Valorant), `pick` (champion/agent), `role` (LoL), `map` (Valorant), `kills/deaths/assists`, rang APRÈS la partie, `comment` obligatoire, `incident`. Si la table manque : carte « Table à créer ».
- Pas encore : courbe du rang, célébration de palier, reset de saison.

### Challenge Valorant à deux (demande utilisateur 2026-12-27, Valorant seulement pour le moment)
- SQL à lancer : `supabase/valorant_duo.sql`, puis redéployer `valorant-sync`. Sans eux, l'objectif seul marche comme avant et l'app affiche la consigne.
- **Un seul objectif, rang visé commun** : `goals.partner_id` = la 2e personne. Compte du créateur à la racine de `config`, celui de l'autre dans `config.duo = { user_id, riot_name, riot_tag, region, start, live, last_sync }`. `sideOf(goal, personId)` (`lib/rankedDuo.js`) rend l'objectif vu d'un côté : tout le reste (`rankedStats`, écran, carte) marche comme pour un objectif seul. Rejoindre un challenge n'empêche pas d'avoir le sien (`goal.joined`).
- **Quelqu'un de l'appli ou juste un tag Riot** (demande utilisateur 2026-12-28) : la fenêtre « À deux » a la recherche d'une personne et, dessous, un champ `Pseudo#TAG`. Par tag : pas de `partner_id`, `config.duo.guest = true` (RPC `set_valorant_guest`), parties chez le créateur avec `ranked_games.guest = true`, effacées quand on retire la personne. Pas de rang de départ saisi : `rankedStats` part de la première partie connue. Toujours passer par `otherOf` / `playerOf` / `hasGuest`, et ne lire la colonne `guest` que si `hasGuest` (elle vient du SQL).
- Parties : `ranked_games.user_id` = la personne ; unique par (objectif, personne, `guest`, partie), car une partie jouée ensemble a deux lignes. Chacun lit les deux, ne modifie que les siennes (`RankedGameView` = lecture seule).
- Écritures par RPC : `set_valorant_partner` (ajouter, arrêter, quitter), `set_valorant_duo_account` (l'une ou l'autre personne). Ne pas écrire `config.duo` depuis l'app.
- `valorant-sync` : importe les deux comptes à chaque appel (clé de service, après vérification avec le jeton) ; réponse = la personne connectée, l'autre dans `duo`. Jusqu'à 30 parties au premier import. Une erreur sur un compte ne bloque pas l'autre.
- Écran : `TopTabs` Toi / l'autre / Comparer. Encart `Leader` en haut du Face à face (demande utilisateur 2026-12-28) : qui mène, en gros (police Anton), avec son agent le plus joué devant la carte où il gagne le plus, en transparence ; à égalité, les deux agents. Face à face (`Duels`) : formes des visuels « Alpha vs Omega » (pans coupés, deux camps, Anton) mais carte et couleurs du thème ; la version menthe / vert / orange a été refusée, elle « tranche trop » avec le site (demande utilisateur 2026-12-28). Bouton `SyncButton` sur les trois onglets (Comparer : demande utilisateur 2026-12-28). Comparer = `components/RankedVersus.jsx` (rangs, face à face, agents préférés en images, courbes des deux rangs, cartes ; l'encart « Quand vous jouez ensemble » a été retiré, demande utilisateur 2026-12-28) ; calculs `compareSides` / `rankCurves` / `rankAt`. « Vos rangs » : au-dessus des courbes, les deux rangs et les RR gagnés depuis le départ de chacun, maintenant ou au point touché (demande utilisateur 2026-12-28). Les deux courbes commencent par le rang de départ, donc à 0 RR (demande utilisateur 2026-12-28). Une couleur par personne, la même partout.
- L'étendre à LoL : `canDuo`, la condition `kind` des deux RPC, et `lol-sync` à adapter pour deux comptes.

- **Ronds des parties Valorant** (`GameBadge`, demande utilisateur 2026-12-28) : image de la carte jouée (`mini-<carte>.webp`), cercle vert / rouge et lettre V / D. Carte inconnue : rond uni. LoL garde `ResultBadge`. Nouvelle carte : ajouter aussi son `mini-`.

### Line-ups Valorant (demande utilisateur 2026-12-28)
- Carte « Line-ups » du challenge (`def.lineups`, son propre côté seulement) → écran plein `components/ValorantLineups.jsx` (chargé à la demande) : choix en images (`components/LineupPicker.jsx`, demande utilisateur 2026-12-28 : pas de liste déroulante), rappel fixe du choix au défilement, filtre de côté, **carte vue de dessus avec un point par lieu visé** (`components/LineupMap.jsx`, demande utilisateur 2026-12-28 à la place du choix de site) : toucher un point = ses line-ups et des traits depuis les lieux de lancer ; « Tout voir » = tous les lieux. Lecture dans une fenêtre. Agent et carte de départ : dernier choix (`localStorage` `valorant_lineups`), sinon les plus joués.
- Données : `data/valorantLineups.js` (format en tête de fichier) et sa suite `data/valorantLineupsMore.js`, vidéos YouTube publiques lues dans le lecteur YouTube (`youtube-nocookie`) entre deux repères `start` / `end`, tirés des chapitres écrits par les auteurs. Aucune vidéo ni image copiée ; auteur et année toujours affichés. Avant d'ajouter une vidéo : vérifier que `youtube.com/oembed?url=…` répond 200 (existe et lecture intégrée permise).
- Points : `data/valorantMaps.js` (positions en millièmes de `assets/valorant/top-<carte>.webp`, placées à la main) ; `lib/valorantPlaces.js` relie le texte de la zone et du « depuis » à un lieu (nom inconnu avec une lettre = le site ; sans lieu = section « Toute la carte »). Garder ~26 px entre deux points à 358 px de large.
- `old` : vidéo d'avant la refonte de la carte (Breeze, janvier 2026 ; Lotus, site A seulement, mars 2026) → écrit sur la ligne et rangé en dernier.
- « Toutes à la suite » = vidéo sans chapitre par line-up. Côté non précisé par l'auteur : visible dans Attaque et dans Défense, sans étiquette.
- Visuels : `assets/valorant/*.webp` via `lib/valorantVisuals.js` (valorant-api.com, réduits ; © Riot Games affiché en bas). Tout agent ou carte ajouté aux données doit avoir ses fichiers.
- Trous connus : Deadlock (Abyss, Breeze, Icebox, Summit, Sunset), Raze (peu hors de Bind), Vyse, Clove, Veto, Miks, Tejo et Omen (pas toutes les cartes) ; aucun passage pour Sage, Skye, Breach, etc. (vidéos trouvées trop vieilles, 2020). Le lien tracker.gg en bas complète.
- `StatsScreen` (`ChallengeStats.jsx`) sert de cadre ; `escape={false}` dès qu'un écran ouvre une fenêtre par-dessus.

### Liste des parties et « Plus de stats » (TFT, LoL, Valorant ; demande utilisateur 2026-12-23)
- Liste : 10 dernières parties, puis 10 de plus en arrivant en bas (`hooks/useInfiniteList.js`). Les stats comptent toujours toutes les parties (du set en cours pour TFT).
- Bilan = un seul encart « Statistiques » (`StatsCard`) avec le bouton « Plus de stats » à droite du titre et une brique par chiffre (demandes utilisateur) → écran plein `components/ChallengeStats.jsx`, calculs dans `lib/challengeStats.js`. TFT : places 1 à 8 (toucher une place = récap des compos qui y ont fini, demande utilisateur), compos (trait principal, 6 et 8 regroupés), champions, objets terminés. LoL : champions, positions, objets. Valorant : agents, cartes, kills par arme.
- **Pas d'augments** : Riot les a retirés de l'historique TFT en novembre 2024 (set 13). Ne pas afficher de stat vide ; l'utilisateur a renoncé à cette stat (pas de saisie à la main).
- Noms français et images : `lib/ddragon.js` (Data Dragon, `useDdragon([...fichiers])`, cache 1 jour). Depuis le set 19 les identifiants commencent par `DA_` (`DA_Arcanist19`) et non plus `TFT19_` : passer par `shortId`. `compLabel` affiche une compo importée en français.
- `ranked_games.details` (jsonb, `supabase/ranked_games_details.sql`) : `{ items: [ids] }` (LoL) ou `{ weapons: [{ name, kills }] }` (Valorant), rempli par `lol-sync` / `valorant-sync`, qui complètent aussi les anciennes parties (20 / 10 par synchro). Sans la colonne, l'import marche comme avant. TFT n'a besoin d'aucun SQL (`units[].items` existait déjà).

## Guide TFT « Lancer une game » (`pages/GameGuide.jsx`, demande utilisateur 2026-12-23)

Bouton du bas de Challenge TFT (remplace « Ajouter une partie », devenu le lien « Ajouter à la main » au-dessus de la liste). **TFT seulement** : LoL et Valorant gardent « Ajouter une partie » (demande utilisateur, « on verra plus tard »).
- On note ses composants (un toucher = un de plus), objets terminés et augments ; la page donne les objets faisables et trie les compos du moment (`lib/guideTft.js` : objets prêts, puis champions / traits / objets **cités par le texte** de l'augment, puis place moyenne). Partie gardée 2 h dans `localStorage` (`guide_tft_<goal>`).
- **Objets terminés** : normaux, artefacts, radiants, emblèmes, soutien (demande utilisateur 2026-12-23). Les compos d'OP.GG ne citent que des objets normaux : un radiant compte comme sa version normale (`base`), un artefact ou un objet de soutien fait remonter les compos dont un porteur est parmi les 5 champions qui le portent le plus (`useCarriers`), un emblème celles qui jouent son trait à 3 ou plus.
- **Tableau d'un champion** (`UnitSheet`, demande utilisateur 2026-12-23) : toucher un champion dans la fiche d'une compo. Par sorte d'objet : part des parties, place moyenne, top 4 ; colonnes triables, 100 parties au minimum. `action=tft-champ` additionne objet par objet les trios donnés par OP.GG, qui n'ont jamais de radiant : ceux-ci viennent des champions par objet (`load_tft_radiants`, un appel par radiant, en cache 12 h).
- **Recherche en français et en anglais**, sans accents, les deux noms affichés (demande utilisateur) : `matches()` dans `lib/guide.js`.
- **Données** : `server/api/guide.php` lit le serveur MCP public d'OP.GG (`mcp-api.op.gg`, fait pour les outils) et garde la réponse 3 h dans `~/haderos-photos/guide/` ; si OP.GG ne répond pas, dernière version connue + avertissement. Toujours les compos du patch en cours, donc rien à changer au nouveau set. Patch et date affichés en bas. **Ne pas lire tftable.cc par script** : ses conditions l'interdisent (lien retiré du guide, demande utilisateur 2026-12-23).
- **Règles de Riot** (développeurs, TFT) : pas de suivi des adversaires, pas de consigne unique dictée en direct. Garder une saisie à la main et plusieurs choix ; ne pas brancher sur la partie en cours. Pas de taux de victoire par augment (OP.GG n'en donne pas).
- En dev : `VITE_GUIDE_API` vers un serveur PHP (`php -S`).

## Objectif Master Set Pokémon (`kind = 'pokemon_master_set'`)

But : une carte **japonaise** par Pokémon, au choix AR (« Illustration rare »), SAR (« Special illustration rare »), CHR (« Character Rare », ancêtre des AR) ou V full art (« Ultra Rare » / « Character Super Rare » des sets Épée et Bouclier `S…` dont le nom finit par V). Règle dans `RARITIES` (lib/pokemon.js) et dans le script. Classeur des 1025 Pokémon avec cases vides ; la feuille d'une case filtre par rareté (badge sur chaque carte).
- Composant : `components/PokemonSet.jsx` (onglets Classeur / Guide d'achat), branché dans `pages/Goal.jsx`. Tuile accueil : `PokemonTile` dans `GoalsCard.jsx`.
- Guide d'achat : chaque carte a un champ « Où je l'ai vue » (`slot.place`, texte libre). Bouton « Y aller » → Google Maps ; si c'est un lien http(s), « Ouvrir » l'ouvre tel quel. Vidé quand la carte est achetée.
- Guide d'achat : plus de tris (Numéro / Plus chères / Meilleures affaires retirés à la demande de l'utilisateur), seulement une recherche collante (nom, numéro, extension, lieu), cartes triées par numéro.
- Guide d'achat : entre le sélecteur Classeur / Guide et la recherche, il ne reste que la ligne du taux de change (totaux, mention Cardmarket et texte « N Pokémon ont une carte possible… » retirés à la demande de l'utilisateur).
- Pas de table dédiée : tout est dans `goals.config` → `{ slots: { [dex]: { card, owned, price, currency: 'EUR'|'JPY', offer: {price, currency}|null } }, jpy_rate }` (écriture debouncée 500 ms).
- Données : `src/data/pokemon-ar-ja.json` (noms FR 1..1025 + cartes JP avec `r` = AR|SAR|CHR|V, + `skip` = cartes sans Pokémon à ignorer), chargé en lazy. Régénérer quand un set sort : `NODE_USE_ENV_PROXY=1 NODE_EXTRA_CA_CERTS=$HOME/.ccr/ca-bundle.crt node apps/tools/scripts/build-pokemon-ar.mjs`. `usePokemonData()` ajoute aussi à la volée les nouvelles cartes de TCGdex (cache `pkm_cards_extra` 1 j).
- Source : API TCGdex `https://api.tcgdex.net/v2/ja` (`rarity=eq:Illustration rare`). Beaucoup de cartes JP récentes n'ont pas d'image sur TCGdex → `cardImage()` prend alors l'image Limitless TCG (`limitlesstcg.nyc3.cdn.digitaloceanspaces.com/tpc/<SET>/<SET>_<num sans zéros>_R_JP_SM|LG.png`, vérifié : couvre les 456 manquantes au 2026-12-15) ; placeholder nom JP + set/numéro si l'image échoue.
- Raretés manquantes : TCGdex n'a pas la rareté des cartes secrètes de plusieurs sets JP (SV1S, SV1a, SV2P/D, SV3, SV3a, SV4K/M, SV5a, SV7, SV7a, SV8a). Le script la déduit de l'ordre des numéros (AR → SR → SAR → UR, `guessRarities`, 100 % juste sur les sets connus ; sets Épée et Bouclier S… : cartes secrètes en « …V » = V full art) et retrouve le n° de Pokédex des ex par leur nom JP.
- Prix de base = Cardmarket `trend` en € (champ `pricing.cardmarket` de TCGdex), cache localStorage `pkm_price_<id>` 1 j.
- Taux ¥→€ : frankfurter.app (BCE), cache `pkm_jpy_eur`, modifiable dans le guide (`config.jpy_rate`), défaut 0,0058.
- Carte absente de la liste JP (ex. promo FR « Terhal de Pierre » SVP 207) : cartes FR chargées d'office quand le Pokémon n'a aucune carte JP, sinon chip « + Cartes FR » ou bouton « Voir les cartes françaises » dans la feuille d'une case → `fetchOtherCards(dex)` (TCGdex fr, badge FR). Id préfixé `fr:` et carte copiée dans `slot.custom` ; toujours lire une carte de case via `slotCard(slot, data)`.
- Pas de prix pour une carte déjà dans le classeur (demande utilisateur) : pas de « prix payé », pas de total dépensé, pas de prix Cardmarket dans la feuille d'une case possédée.
- Comparaison prix trouvé vs base : vert #3FD68A si moins cher, corail si plus cher.

## Objectif Artiste Pokémon (`kind = 'pokemon_artist'`, demande utilisateur 2027-01-02)

Demande : à la création, on choisit un ou plusieurs artistes et toutes leurs cartes sont ajoutées. Pas de SQL à lancer, un seul objectif de ce type (on y ajoute autant d'artistes qu'on veut).
- Tout est dans `goals.config` → `{ artists: [nom], lang: 'fr'|'ja'|'en', owned: ['fr:sv05-031', …], have, total }`. `owned` est préfixé par la langue : changer de langue ou retirer un artiste ne perd aucune coche. `have` / `total` sont recopiés à l'ouverture pour la carte de l'accueil.
- Les cartes ne sont **pas** enregistrées : relues chez TCGdex (`cards?illustrator=eq:<nom>`) à chaque ouverture, donc une nouvelle carte d'un artiste arrive seule. Cartes de Pokémon TCG Pocket exclues (`isPaperCard`). Un même artiste écrit de plusieurs façons est regroupé (`artistKey`, `ALIASES`).
- Écran : `components/PokemonArtist.jsx` (Toutes / Manquantes / Possédées, recherche, filtre par artiste, cartes par année). Rond = cocher, carte = ouvrir en grand avec le prix Cardmarket (caché si possédée).
- Liste des artistes : `src/data/pokemon-artists.json` (nombre de cartes par langue, image, extensions avec dates), générée par `scripts/build-pokemon-artists.mjs` (10 s). Les artistes et extensions plus récents que le fichier sont trouvés à la volée, sans leur nombre.
- Limites de TCGdex (2027-01-02) : artiste inconnu pour ~3 % des cartes FR/EN et 13 % des japonaises (surtout neo, e-Card, PCG, VS) ; beaucoup de vieilles cartes japonaises sans image. D'où le français par défaut.

## Objectif à deux « Play Together » (`kind = 'duo_games'`)

Demande utilisateur (2026-12-23, nom choisi par lui) : objectif disponible uniquement à deux, en le partageant. On ajoute des jeux, puis une photo des deux dans chaque jeu. 4 polaroids par ligne (téléphone compris), nom dessous, tampon holographique aux initiales de la personne qui a ajouté la photo.
- SQL à lancer : `supabase/duo_goal.sql` → `goals.partner_id`, table `duo_games` (`goal_id`, `name`, `photo`, `photo_by`, `photo_at`, `added_by`), `can_access_duo()`, `leave_duo_goal()`, et `can_read_photo()` redéfinie (la garder à jour avec `photos_storage.sql`). Tant qu'il n'est pas lancé, la création affiche la consigne et le reste de l'app marche.
- Droits : les deux personnes ajoutent, renomment et suppriment jeux et photos ; seul le créateur renomme ou supprime l'objectif, l'autre peut le quitter. Pas d'invitation à accepter (comme les voyages) : notification simple, `duo_goal` puis `duo_photo` à chaque photo.
- **Plusieurs photos par jeu** (demande utilisateur 2026-12-23, `supabase/duo_photos.sql` à lancer) : table `duo_photos` (`game_id`, `photo`, `photo_by`, `photo_at`), lue avec le jeu (`fetchDuoGames` → `game.photos`, de la plus ancienne à la plus récente ; la 1re est la couverture). `duo_games.photo` n'est plus rempli, mais reste lu et sert de repli (une seule photo) tant que le SQL n'est pas lancé. En grand : swipe (`PhotoTrack`, scroll-snap), compteur, points, tampon de la photo affichée. Dans l'album : polaroid derrière + nombre.
- **Date d'une photo modifiable** par les deux personnes (demande utilisateur 2026-12-23) : toucher « Ajoutée par … » sous la photo → `setDuoPhotoDate` change `photo_at` (tampon et ordre suivent). Demande la version du soir de `duo_photos.sql` ; avec l'ancienne, l'app dit de la relancer.
- **Photo ouverte en 3D** (demande utilisateur 2026-12-23) : `useTilt` (`HoloStamp.jsx`) penche le polaroid sous le doigt ou la souris (15° au bord) et un peu à l'inclinaison du téléphone (8°), puis retour à plat ; tampon en relief, reflet et ombre qui suivent. Événements `touch*` car `pointermove` s'arrête pendant le swipe natif. `data-tilt-lock` bloque le geste vertical seulement si l'écran n'a rien à faire défiler. Sinon (petit écran, formulaire ouvert) la photo ne se penche qu'après 30 px de mouvement, sans inclinaison du téléphone : penchée dès le départ, elle empêche Chrome de faire défiler l'écran. Coupé si « réduire les animations ».
- **Plusieurs Play Together, un par personne** (demande utilisateur 2026-12-27, `supabase/duo_plusieurs.sql` à lancer : `goals_one_per_kind` ne compte plus `duo_games`, et `goals_one_duo_per_partner` évite deux albums avec la même personne). `duoTaken` refuse aussi une personne dont on a rejoint l'album. `useGoals` ajoute `goal.partner` (profil) : la carte affiche « Play Together · avec Sam ».
- **Le tampon est posé par la base** (triggers `duo_games_stamp`, `duo_photos_stamp`) : `photo_by` = la personne connectée, et une photo doit être dans son propre dossier. Ne pas l'écrire depuis l'app.
- Code : `lib/duo.js` (données, `DUO_NAME`), `components/DuoAlbum.jsx` (écran, `DuoTile`, `DuoIcon`, `PartnerPicker`), `components/HoloStamp.jsx` (reflets : variable `--holo`, bougée par `useHoloShift` au défilement, au doigt et à l'inclinaison du téléphone).
- Photos : mêmes `hd:` que Timeline ; droit de lecture ajouté dans `photos.php` (`readable_by`), miniatures avec `&d=1&w=512` (`<Img thumb>`), provenance « Play Together » (pastille et filtre) dans l'onglet Photos.
- **Partage d'office dans Photos** (demande utilisateur 2026-12-23) : chaque photo est rangée chez la personne qui l'ajoute (« Mes photos ») et partagée avec l'autre (« Partagées avec moi »), pastille chez les deux. `autoSharePhotos` → `photos.php?a=share`, relancé à l'ouverture de l'album par la personne qui a ajouté les photos. `auto` dans `shares.json` évite de remettre un partage retiré. Effacer le fichier retire son partage.

## API externes

### TCGdex (cartes Pokémon, sans clé)
- `GET https://api.tcgdex.net/v2/ja/cards?rarity=eq:Illustration%20rare`, détail `/v2/ja/cards/{id}`, image `${image}/low.webp`

### AniList (mangas, sans clé)
- `POST https://graphql.anilist.co` (GraphQL, appelé depuis le navigateur). Remplace Jikan, arrêté définitivement le 2026-10-01.
- `mal_id` = `idMal` d'AniList (mêmes identifiants que les séries déjà enregistrées) ; série absente de MyAnimeList : 1 000 000 000 + id AniList.
- `volumes` est vide tant que la série est en cours.
- Titre affiché et enregistré (demande utilisateur 2026-12-24) : le nom connu en France, jamais le japonais s'il en existe un autre. `displayTitle` prend le synonyme qui contient le texte tapé, sinon le titre international. Les romans portent la mention « Roman ».

### Open Library (sans clé)
- Recherche : `GET https://openlibrary.org/search.json?q={query}&limit=5&fields=key,title,cover_i,author_name`
- Cover : `https://covers.openlibrary.org/b/id/{cover_i}-M.jpg`
- Debounce 500ms dans `useComicsSearch`

## Conventions de style

- Hauteur des champs : `h-12` (44px)
- Champs date / heure / `<select>` écrits à la main (hors `DateField` / `SelectField`) : ajouter la classe `field-picker` (`field-picker-sm` en plus pour les petits champs) → chevron maison avec 16 px d'air à droite, toute la zone ouvre le sélecteur. Le chevron natif est collé au bord.
- Bordures : `rounded-[10px]` pour les inputs, `rounded-[12px]` pour les cards/sheets
- Fond des champs : `bg-[#f2edfa]`
- Bouton primaire : `bg-[#6c63ff] text-white font-semibold rounded-[12px]`
- Blobs décoratifs en fond de page : `absolute rounded-full blur-3xl opacity-20 pointer-events-none`
- Hauteur viewport : `min-h-dvh` (dynamic viewport height pour mobile)
- Padding top des pages (sous le header fixe) : `pt-[76px]`
- **AppHeader** : `h-[76px]`, `items-center` — burger et titre centrés verticalement. Ne pas utiliser `items-end pb-4`.
- **Switch de vue** (Checklist/Worklist, Collection/Envies) : `flex bg-soft rounded-[8px] p-[3px] h-8`, boutons avec `flex-1 text-[12px] font-semibold rounded-[6px]`, actif = `bg-white text-primary shadow-sm`, inactif = `text-muted`. Toujours pleine largeur.
- **Version dans le Drawer** : "HadeTools v0.1"
- iOS tap targets : utiliser `<div onClick>` (pas `<button>` ni `role="button"`) pour les chips décoratifs. Ajouter `min-w-0 min-h-0` aux boutons utilitaires à l'intérieur des chips.

## Système de thèmes

### Thèmes au choix : `kaizen` (défaut, affiché « Liquid Chrome » depuis 2026-12-23, clé inchangée) · `ciel` (« Ciel doré ») · `koi` (« Bassin de koï »)
- Liste et lecture du choix : `src/lib/palette.js` (`THEMES`, `THEME`, `CIEL`, localStorage `tools_theme`, par appareil ; un ancien choix violet / cottagecore retombe sur Kaizen). `setTheme(id)` **recharge la page**, car les couleurs des graphiques sont calculées au démarrage.
- `useTheme()` → `{ theme, dark, setTheme }`. `dark` = thème sombre (Kaizen ou Ciel doré) : l'utiliser au lieu de `theme === 'kaizen'`.
- **Couleurs dans le JS** : `teinte('#FF5A5F')` (accepte aussi #RRGGBBAA, rgba, dégradés), `AURORE[0..3]` pour les dégradés aurore, `selon(kaizen, ciel)` pour une valeur à part. Dans les classes : jetons `danger`, `danger-strong`, `success`, `warn`, `warn-deep`, `shared`. Une nouvelle couleur en dur doit avoir son équivalence dans `palette.js`, sinon elle reste celle de Kaizen.
- **Visuels de carte** : `FOND` (états vides, Collection, Jeux) et `FOND_BAS` (cartes d'objectif, modales) de `lib/visuels.js`, avec les classes `fond` (+ `fond-bas`) ou `fond-img`. Voiles et halos en dégradé : classe `voile` (masqués dans Ciel doré).

### Ciel doré : règles (demandes utilisateur 2026-12-23)
- « Ne change pas l'implémentation, juste l'esthétique » : fonds **unis**, mêmes emplacements et mêmes icônes que Kaizen, autres couleurs.
- Nuages et étoiles au niveau de finesse de son image (gravure : trait d'or irrégulier, pointillé, étoiles à bras inégaux). Dessins originaux : `assets/ciel/*.webp` (3 px par point, affichés à taille réelle, jamais agrandis) et `lib/cielTraces.js` (étoiles, rayons).
- Accueil : `CielHero.jsx` (WebGL2, plus de mouvement demandé le 2026-12-24) : volumes des nuages en groupes qui glissent et ondulent (`assets/ciel/planche.webp`), banc du bas qui défile sans raccord, petits nuages qui traversent, rayons qui tournent et s'allongent, étoiles qui scintillent, étoile filante toutes les 7 s, onde + étoile filante au toucher. 30 images/s, pause hors écran, image fixe sans WebGL2 ou si animations réduites. Scène de 720 × 210 points calée en bas à droite. Garder les étoiles hors des textes.

### Bassin de koï (`koi`, validé par l’utilisateur le 2026-12-24)
- Vert d'eau profond, crème, vermillon. Mêmes règles que Ciel doré : aplats, mêmes emplacements, seules les couleurs et les visuels changent.
- `selon(kaizen, ciel)` et `teinte()` transposent tout seuls les couleurs de Ciel doré (`KOI_HEX`, `KOI_RGB` dans `palette.js`). 3e valeur facultative : `selon(kaizen, ciel, koi)`. Une nouvelle couleur de Ciel doré doit avoir son équivalence dans ces tables.
- Accueil : `KoiPond.jsx` (WebGL : reflets, réfraction, ombres au fond, 5 carpes qui suivent un ovale, ronds au toucher ; 30 images/s, pause hors écran, image fixe si animations réduites). Nénuphars = `<img>` posés dessus.
- **Mot du jour** (`MessageVisual.jsx`) : **minimaliste mais reconnaissable** dans tous les thèmes (demande utilisateur 2026-12-24 : « il faut comprendre quand même ce que l'on voit ») : peu d'éléments, en aplats. Ni dessin détaillé, ni formes abstraites.
- Visuels `assets/koi/*.webp` : dessins originaux à 3 px par point, jamais agrandis. `carpes.webp` = 2 × 2 carpes, tête à gauche, réduites à la taille d'affichage au chargement. **Pas de mipmaps** dans `KoiPond` : lues dans un `if`, elles dessinaient un cadre blanc autour des carpes sur téléphone (retour utilisateur 2026-12-24).

### CSS variables (`src/styles/index.css`)
- Tokens RGB sans virgule pour supporter l'opacité : `rgb(var(--color-primary) / 0.08)`
- Tokens Tailwind sémantiques : `primary` · `dark` · `base` · `muted` · `soft` · `accent`
- Sélecteur propre à Kaizen à partager avec Ciel doré : `:is([data-theme="kaizen"], [data-theme="ciel"])`
- Classe `.cc-border` : active uniquement sur `[data-theme="cottagecore"]` → `border-color: #490D0D; border-width: 2px`

### Thème cottagecore — règles de décoration

#### Composants SVG (`src/components/CottageDecor.jsx`)
Exporte 4 SVG inline réutilisables : `LeafSmall` · `LeafBig` · `Flower` · `Mushroom`
- Props : `width` (défaut variable) · `rotate` (degrés) · `style` (objet style React)
- Toujours `pointer-events-none select-none`
- `LeafSmall` < `LeafBig` en taille ; `Mushroom` légèrement plus grand que les autres

#### Placement des décorations
- **Header** : éléments entre le burger et le titre, et entre le titre et la cloche — `position:absolute` par rapport au wrapper de page, `zIndex:35`
- **Cards / items** : proportionnel à la taille de l'élément. Wrapper de la carte doit être `relative`. Répartir sur haut, bas et côtés (1–2 coins max, privilégier haut/bas/côtés). Nombre actuel par élément :
  - TaskItem (Checklist) : 3 décos (4 patterns selon hash ASCII de l'id)
  - MangaCard (Collection) : 4 décos (4 patterns selon `_decoIdx % 4`)
  - ExpenseCard (Expenses) : 5 décos (4 patterns selon 2 derniers hex de l'UUID `% 4`)
  - Carte exercice (Sport) : 5 décos (5 patterns selon `exoIdx % 5`, `zIndex:20`)
  - EventCard (Calendar) : 4 décos (4 patterns selon `parseInt(id.replace(/-/g,'').slice(-2), 16) % 4`)
  - Settings card : 8 décos
  - Home card : ~12 décos positionnées depuis le wrapper de page
- **Bouton d'action fixe** : wrapper `<div className="fixed bottom-4 left-4 right-4 z-10" style={{height:48}}>` avec `<button>` pleine taille dedans + décos en `position:absolute` autour (`zIndex:11`). Nombre actuel :
  - Checklist, Collection, Expenses, Calendar : 6 décos chacun
  - Sport : 7 décos
- **Home** : décos positionnées par rapport au wrapper de page (`relative`), réparties sur les 4 bords de la `<main>` card (haut, bas, côté gauche ~35/50/65%, côté droit ~32/50/66%)

#### Règles overflow
- Les pages avec `overflow-hidden` sur un conteneur intermédiaire (ex: Checklist `<main>`) clippent les décos à valeurs négatives → utiliser `position` sans valeurs négatives ou retirer le `overflow-hidden` si le scroll est géré par un enfant
- Le wrapper racine des pages a `overflow-hidden` (pour les blobs) → les décos positionnées par rapport à lui ne doivent pas dépasser les bords de l'écran
- Ne jamais combiner `absolute` et `relative` sur le même élément (Tailwind last-write-wins → casse le layout)

#### Borders cottagecore
- Ajouter `cc-border` sur toutes les cards/items et sur les boutons d'action principaux
- Boutons d'action : ajouter aussi `border-2` pour que `cc-border` s'applique (la classe ne définit que la couleur+épaisseur)
- Thème violet : garder les borders fins d'origine (`border-white/85` etc.), ne pas modifier

## PWA (application installable)

- Bouton « Installer l'app » du Drawer visible dès que l'app n'est pas lancée en mode installé (`isStandalone()`). Si le navigateur n'envoie pas `beforeinstallprompt` (iPhone/iPad, Samsung Internet, Firefox, ou Chrome qui ne le propose pas), il ouvre `InstallHelp` : étapes selon `installPlatform()`.

- Pages chargées en lazy via un `lazy()` maison dans App.jsx : si le fichier d'une page n'existe plus (app ouverte pendant une mise en prod), la page se recharge une fois (`chunk_reload_at` dans sessionStorage, garde 30 s ; aussi sur `vite:preloadError`). `PageErrorBoundary` affiche « Recharger » au lieu d'un écran noir.


- `public/manifest.webmanifest` (nom HadeTools, `start_url`/`scope` = `./` → `/tools/` en prod), icônes dans `public/icons/` (fond chrome liquide (`assets/chrome-liquide.jpg`, assombri 20 %) + mallette en dégradé aurore **continu sur toute la forme, poignée comprise** (`gradientUnits="userSpaceOnUse"`, demande utilisateur 2026-12-17) ; `favicon.svg` = même mallette sur fond noir ; `maskable-512-v2.png` pour Android). **Changer d’icône = nouveaux noms de fichiers** (`-v3`…) dans index.html, manifeste et sw.js : sinon l’ancien service worker et le cache du téléphone gardent l’ancienne image.
- `public/sw.js` : service worker écrit à la main. Navigations réseau d'abord avec repli sur `index.html` en cache (hors ligne) ; `assets/` et `icons/` en cache d'abord ; rien d'autre (Supabase passe direct). Gère déjà `push` (payload JSON `{ title, body, url, tag }`) et `notificationclick`. Changer `CACHE` pour forcer une purge.
- `src/lib/pwa.js` : `registerPWA()` (appelé dans `main.jsx`, service worker **uniquement en build prod**) + `useInstallPrompt()` → bouton « Installer l'app » dans le Drawer quand Chrome/Edge propose l'installation. Sur iPhone : Safari → Partager → « Sur l'écran d'accueil ».
- `.htaccess` : `no-cache` sur `sw.js`, `manifest.webmanifest`, `index.html` pour que les mises à jour arrivent au prochain lancement.

## Photos et stockage

- Demande utilisateur (2026-12-18) : sortir les photos de la base (limite 500 Mo de l'offre gratuite) et afficher la place utilisée dans Paramètres.
- `lib/photos.jsx` : les photos (Timeline `timeline_moments.photo`, Voyage `trips.cover`, `trip_items.photos`) sont des JPEG dans le bucket Supabase **privé** `photos` (`supabase/photos_storage.sql`), chemin `<id utilisateur>/<uuid>.jpg` ; la table garde `sb:<chemin>`. Les anciennes `data:image/...` s'affichent toujours.
- Nouvelle photo : `storePhoto(file)` (réduite à 1000 px puis envoyée ; si le bucket n'existe pas encore, repli sur le base64). Affichage : `<Img src>` / `usePhotoUrl(ref)` (liens signés 1 h, demandés par lots, gardés en mémoire). `PhotoViewer` télécharge via un blob. Ne plus utiliser `<img src={photo}>` directement pour ces photos.
- Lecture autorisée par RLS (`can_read_photo`) : son propre dossier, ou une photo référencée par un moment / voyage / élément de voyage qu'on peut voir. Ajout/suppression : seulement son dossier.
- Paramètres → « Stockage » (`StorageSection`) : jauges base (500 Mo) et fichiers (1 Go) via la RPC `app_storage_usage()` (toute l'app), bouton « Déplacer mes N photos vers le stockage » (`migrateInlinePhotos`, reprend où il s'est arrêté), puis « Supprimer N photos inutilisées » (`findUnusedPhotos` : fichiers de mon dossier non référencés, de plus d'1 jour). Limites codées en dur `DB_LIMIT` / `FILES_LIMIT`.
- Pas fait : les pochettes de Collection (petites, 200×280, souvent des URL externes) restent en base64.


## Vitesse (2026-12-23)

- **Dernières données connues** (`lib/remember.js`) : `useRemembered(clé, initial, { persist })` remplace `useState` pour les données d'un écran. Un onglet rouvert s'affiche tout de suite, puis la requête met à jour. En mémoire par défaut ; `persist` (accueil : santé, événements du jour, mot du jour, prénom) garde aussi sur l'appareil (localStorage `tools_last_seen`), effacé à la déconnexion ou au changement de compte. À utiliser dans tout nouvel écran. Ne pas l'utiliser pour un objet réécrit en entier (ex. `goal.config` dans Goal.jsx) : une valeur périmée écraserait la base.
- **Onglets chargés d'avance** (`NEXT_PAGES` dans App.jsx), un par un quand l'app est au repos. Y ajouter toute nouvelle page du menu.
- Requêtes d'un écran en parallèle (`Promise.all`) ou imbriquées dans un seul `select`, jamais l'une après l'autre sans raison.
- **Pas de `backdrop-blur` sur un fond opaque** (menu, BottomSheet) : invisible, et coûteux pendant les animations.
- Animer `transform` / `opacity`, pas `left` / `top` (Pill ne le fait plus que si la taille change). Fond animé de l'accueil : 30 images/s. Décors du mot du jour en pause hors de l'écran (`.dm-pause`).
- Notifications : une seule écoute en direct partagée par toutes les pages (`useNotifications`).
- **Une seule apparition** : `lib/motion.js` lance les animations dès l'ajout au DOM, avant l'affichage (jamais via `requestAnimationFrame` : le contenu clignotait). Pas de titre provisoire dans `RevealText`, ni de carte affichée avant que tous ses chiffres soient connus : le changement rejouerait l'entrée.

## Version PC (demande utilisateur 2026-12-24 : « sans changer le mobile »)

À partir de **1024 px** de large, l'app a une vraie mise en page PC. En dessous, rien ne change : tout est derrière la variante Tailwind `pc:` ou dans la media query en bas de `styles/index.css`. **Tout nouvel écran doit avoir sa mise en page PC, sans toucher au mobile.**

- **Menu fixe** : `<Sidebar>` (`Drawer.jsx`, monté une fois dans `App.jsx`, 248 px, absent des écrans de connexion). `--side` = sa largeur (0 sur mobile). Tout élément `fixed` ancré à gauche prend `pc:left-side` ; un écran plein `fixed inset-0 z-50` aussi (le menu reste visible).
- **Largeur** : page de 1320 px max. `pc-page` dans un `<main>` qui a déjà `pc:px-8` ; `pc-wide` sur un élément qui porte ses propres marges. En-têtes : `pc:px-gut` (`--gut`, aligné sur la page), titre à gauche en 24 px.
- **Colonnes** : envelopper un groupe dans `<div className="contents pc:flex pc:flex-col pc:gap-4 pc:min-w-0">`. `contents` ne change rien sur mobile, le groupe devient une colonne sur PC. `pc-board` = grille de 2 cartes (sélecteurs, titres, textes et `.pc-full` sur toute la largeur) ; `pc-grid` = un enfant seul prend toute la largeur. Proportions en `fr`, pas en px : à 1024 px il ne reste que ~710 px.
- **`usePC()` / `isPC()`** (`hooks/usePC.js`) seulement quand la structure ou un nombre change (Accueil, hauteur du globe).
- **Bouton principal fixé en bas** : ajouter `pc-action` → il passe en haut à droite dans l'en-tête. `[--slot:…]` = place prise à droite : `56px` par défaut (cloche), `104px` avec un bouton de partage, `0px` sans rien. Dans un écran plein ou pour une bulle : `pc-bottom`.
- **Fenêtres** : `BottomSheet` se centre toute seule. **Échap** ferme ce qui est ouvert avec `useBackClose` : rien à ajouter.
- **Gestes** : tout glissement doit avoir un équivalent à la souris (croix au survol des séries de Sport, flèches de `PhotoViewer`, carrousels passés en grille). La molette fait défiler la page même au-dessus du globe (Ctrl + molette = zoom).
- **Piège** : ne pas écrire `pc:rounded-[16px]` à `pc:rounded-[28px]` sur un conteneur : `lib/motion.js` cherche ces textes dans les classes et le prendrait pour une carte, même sur mobile.
- Vérifier à 1024, 1440 et 1920 px, dans les deux thèmes, et que le mobile (390 px) est identique au pixel près.
