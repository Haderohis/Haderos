// Line-ups Valorant : vidéos YouTube (publiques, lecture intégrée permise) découpées au bon moment.
// On ne copie aucune vidéo : l'app ouvre le lecteur YouTube au début du passage et l'arrête au suivant.
//
// Ajouter une vidéo = un bloc { id, agent, by, year, len, kind, lines } :
//   lines : « début | carte | côté | sorte | zone visée | depuis », une par passage, dans l'ordre de la vidéo.
//   Champs vides à droite : à omettre. Carte vide = celle du bloc (map). Sorte vide = celle du bloc (kind).
//   côté : a (attaque), d (défense), vide = non précisé. sorte : clé de KINDS (lib/valorantLineups.js).
//   « début | - » : fin du passage d'avant (intro, vue de l'adversaire, fin de vidéo), rien n'est affiché.
//   len : durée de la vidéo en secondes, pour le dernier passage.
// Les repères viennent des chapitres écrits par les auteurs. Noms des lieux : ceux du jeu en anglais.
// Suite dans valorantLineupsMore.js.
export const VIDEOS = [
  // ── Sova ──
  { id: 'NXH_2QDO8J8', agent: 'Sova', by: 'Frost LIVE', year: 2025, len: 728, kind: 'reco', lines: `
0:11|Ascent|||A Site|Mid
0:26|Ascent|||A Main|Tree
0:41|Ascent|||Mid|A Tree
0:57|Ascent|||B Site|A Site
1:17|Ascent|||B Site (fake)|A Lobby
1:41|Bind|||A Lobby|A Site
1:58|Bind|||A Teleport|B Short
2:20|Bind|||B Long|A Heaven
2:41|Bind|||B Site|Defender Spawn
2:54|Bind|||B Site|B Short
3:08|Haven|||A Site|A Garden
3:28|Haven|||A Site|A Long
3:44|Haven|||B Site|A Garden
4:11|Haven|||C Site|A Garden
4:32|Haven|||C Long|C Site
4:47|Haven|||C Site|C Lobby
5:07|Haven|||C Site|C Link
5:28|Icebox|||A Site|A Nest
5:43|Icebox|||A Belt|Defender Spawn
6:00|Icebox|||A Belt|A Site
6:13|Icebox|||A Site|Attacker Spawn
6:30|Icebox|||Mid Boiler|Mid Blue
6:44|Icebox|||B Site (fake)|Attacker Spawn
7:11|Icebox|||B Main|B Green
7:24|Icebox|||B Green|B Hut
7:40|Lotus|||A Backsite / Heaven|A Main
7:57|Lotus|||A Main|A Lobby
8:10|Lotus|||A Site|A Rubble
8:27|Lotus|||B Site|B Main
8:40|Lotus|||C Mound|Attacker Spawn
8:58|Lotus|||C Site|C Mound
9:09|Corrode|||A Yard|A Lobby
9:25|Corrode|||A Yard|B Site
9:47|Corrode|||Top Mid|B Lobby
10:01|Corrode|||B Main|B Site
10:14|Sunset|||A Site|A Lobby
10:30|Sunset|||A Main
10:49|Sunset|||A Retake|Top Mid
11:07|Sunset|||B Market|Bottom Mid
11:21|Sunset|||B Main|A Main
11:40|Sunset|||B Site|B Lobby` },
  { id: 's9fq4CR9fJA', agent: 'Sova', map: 'Abyss', by: 'ItsDANYGEN', year: 2025, len: 553, kind: 'reco', lines: `
0:00||a||A : toutes à la suite
3:10||d||A : toutes à la suite
3:46||a||Mid : toutes à la suite
4:34||d||Mid : toutes à la suite
4:55||d||B : toutes à la suite
5:52||a||B : toutes à la suite` },
  { id: 'ej8mSinpIs4', agent: 'Sova', map: 'Summit', by: 'Tseeky', year: 2026, kind: 'reco', lines: `
0:00||a||A Site, de près
0:18||a||A Site
0:38||a||A Backsite
0:57||a||A Site|A Link
1:14||a||A Garden
1:39||a||B Site, de près
1:59||a||B Site, simple
2:18||a||B Site, la meilleure
2:39||a||B Site|Mid
2:58||a||B Post-plant
3:14||a||Mid, de près|B Lobby
3:31||a||Mid Bend|B Lobby
3:49||a||Mid, en milieu de manche|A Lobby
4:09||a||Bottom Mid|A Lobby
4:29||d||Mid, la meilleure|A Link
4:48||d||Top Mid|Window
5:08||d||A Lobby 1
5:30||d||A Lobby 2
5:51||d||A Lobby 3
6:16||d||A Main
6:34||d||A Support
6:53||d||A Retake 1
7:09||d||A Retake 2
7:27||d||A Retake 3
7:48||d||B Main, rapide
8:03||d||B Lobby 1, simple
8:24||d||B Lobby 2
8:42||d||B Lobby 3|A Link
9:07||d||B Retake 1
9:25||d||B Retake 2
9:41||d||B Support
10:01|||choc|A Post-plant 1
10:18|||choc|A Post-plant 2, simple
10:31|||choc|B Post-plant 1
10:45|||choc|B Post-plant 2, simple
10:58|||choc|A Site, porte
11:22|||choc|B Site, porte
11:39|||choc|Mid, porte` },

  // ── Viper ──
  { id: 'XfRvdsxx1P8', agent: 'Viper', by: 'Frost LIVE', year: 2025, len: 435, lines: `
0:11|Ascent|||A Dice|A Lobby
0:24|Ascent|||A Dice|A Short
0:38|Ascent|||B Default|B Lobby
0:57|Ascent|||B Default|B Main
1:10|Bind|||B Backsite|B Long
1:27|Bind|||B Backsite|B Short
1:43|Bind|||A Triple|A Lobby
2:01|Bind|||A Triple|A Bath
2:19|Corrode|||A Default|A Yard
2:36|Corrode|||B Default|B Main
2:51|Haven|||A Default|A Long
3:12|Haven|||B Default|Attacker Spawn
3:27|Haven|||C Default|C Long
3:42|Icebox|||A Default|Attacker Spawn
3:56|Icebox|||A Tube|A Belt
4:06|Icebox|||B Default|B Green
4:24|Icebox|||B Backsite|B Green
4:38|Lotus|||B Default|B Pillars
4:52|Lotus|||B Default|Attacker Spawn
5:06|Lotus|||C Bend|C Mound
5:27|Lotus|||A Default|A Rubble
5:43|Lotus|||A Default|A Tree
5:57|Sunset|||A Default|A Lobby
6:20|Sunset|||B Default|B Lobby
6:40|Sunset|||B Default|Mid Courtyard
6:59|Sunset|||A Back Crates|Top Mid` },
  { id: 'VNYjHQrBmoY', agent: 'Viper', map: 'Abyss', by: 'Tseeky', year: 2024, lines: `
0:07||d|setup|A Site one-way et mur B Site
0:46||d|setup|A Main et mur Mid
1:14||d|setup|B Site one-way et mur Mid
1:47||a|molly|A Bridge, facile et sûre
2:03||a|molly|A Bridge, variantes faciles
2:30||a|molly|B Lobby
2:51||a|molly|A Bridge, rapide
3:04||a|molly|A Default 1
3:22||a|molly|A Default 2
3:47||a|molly|A Default 3, sûre
4:06||a|molly|A Default 4, rapide|A Main
4:21||a|molly|B Default 1, facile
4:36||a|molly|B Default 2, sûre
4:51||a|molly|B Default 3, sûre|B Nest
5:03||a|molly|B Default 4|Mid Bend
5:28||a|molly|B Danger Plant
5:46||a|molly|B Backsite
6:02||d|molly|A Default, retake 1|A Heaven
6:16||d|molly|A Bridge, retake 2|Defender Spawn
6:34||d|molly|B Default, retake 1|CT
6:51||d|molly|B Default, retake 2|B Heaven
7:00||d|molly|B Default, retake 3|B Link
7:11||a|mur|A Site 1|Mid
7:31||a|mur|A Site 2|A Main
7:51||a|mur|A Site, coupe la vue de Heaven
8:13||a|mur|B Site
8:32||d|mur|A Site et A Main
8:55||d|mur|A Site et Mid
9:13||a|smoke|A Default 1, simple
9:31||a|smoke|A Default 2, one-way
9:56||a|smoke|A Bridge
10:13||a|smoke|B Heaven
10:29||a|smoke|B Default 1, simple
10:45||a|smoke|B Default 2, one-way
11:06||a|smoke|B Backsite, one-way
11:27||d|smoke|A Site one-way 2
11:43||d|smoke|A Site one-way 3
11:54||d|smoke|A Main, pour la retake
12:05||d|smoke|B Site
12:26||d|smoke|B Site one-way 2
12:42||d|smoke|B Site one-way 3` },
  { id: 'DoFq0TyLJrU', agent: 'Viper', map: 'Summit', by: 'Tseeky', year: 2026, lines: `
0:00||d|mur|A Site et A Main
0:20||d|smoke|B Main, à travers la carte
0:35||d|mur|B Site et B Main
0:54||d|smoke|A Main, à travers la carte
1:10||d|smoke|A Site, one-way
1:26||d|smoke|A Link, one-way
1:42||d|smoke|A Main, la meilleure
1:57||d|smoke|A Main 2, pour la retake
2:11||d|smoke|B Main, one-way
2:28||d|smoke|B Main, la meilleure
2:43||d|smoke|B Main 2, pour la retake
2:57||d|mur|A Retake
3:14||d|mur|B Retake
3:30||d|mur|Mid, contrôle
3:48||d|ult|A Main
4:05||d|ult|B Main
4:20||a|mur|A Site, le meilleur
4:35||a|mur|A Site, simple
4:49||a|mur|A Site, pour lurk
5:02||a|mur|B Site, le meilleur
5:17||a|mur|B Site, pour lurk
5:33||a|smoke|A Garden
5:49||a|smoke|B Heaven
6:03||a|smoke|B Site one-way, post-plant
6:17||a|smoke|Bottom Mid
6:36||a|smoke|Mid Bend
6:51||a|ult|A Site, post-plant
7:12||a|ult|B Site, post-plant
7:30||a|molly|A Default et coin, rapide
7:43||a|molly|A Site, couvre 3 poses
8:04||a|molly|A Site, post-plant 2|Top Mid
8:23||a|molly|A Site, post-plant 3|Mid Bend
8:41||a|molly|A Site, coin et caisse
8:56||a|molly|A Site, caisse
9:11||a|molly|A Garden, caisse
9:27||a|molly|B Site, pose côté Main 1
9:40||a|molly|B Site, pose côté Main 2|Mid Link
9:56||a|molly|B Site, pose côté Main 3|Mid
10:08||a|molly|B Site, pose côté Main 4|Bottom Mid
10:24||a|molly|B Default 1
10:41||a|molly|B Default 2` },

  // ── Brimstone ──
  { id: 'PUQZ-mY8d1Y', agent: 'Brimstone', map: 'Bind', by: 'Ryvlex', year: 2026, len: 270, kind: 'molly', lines: `
0:00||||A Default|A Lobby 1
0:34||||A Default|A Link
1:02||||A Default|A Lobby 2
1:29||||A Triple|A Lobby
1:57||||A Triple|A Lobby 2
2:26||||A Triple|Defender Spawn
2:54||||B Default|B Fountain
3:21||||B Default|Defender Spawn
3:41||||B Backsite|Defender Spawn
4:09||||B Default|B Elbow` },
  { id: 'LzvESrh0mjE', agent: 'Brimstone', map: 'Haven', by: 'Ryvlex', year: 2026, len: 314, kind: 'molly', lines: `
0:00||||A Site|A Long
0:33||||A Site|A Link
0:57||||A Site 2|A Long
1:22||||A Site|A Sewer
1:41||||B Site|Côté attaque
2:05||||B Site|A Garden
2:36||||B Site|Côté défense
3:02||||C Site|C Long
3:30||||C Site|C Lobby
3:58||||C Site|Mid Doors
4:25||||C Site|C Cubby
4:49||||C Site 2|C Cubby` },
  { id: '_VRT37oV590', agent: 'Brimstone', map: 'Sunset', by: 'Ryvlex', year: 2026, kind: 'molly', lines: `
0:00||||A Site|A Elbow
0:32||||A Site|A Lobby
1:02||||A Site|A Link
1:28||||A Site, pose sûre|A Link
1:56||||A Site, pose sûre|A Elbow
2:14||||A Site, pose ouverte|A Lobby
2:37||||B Site|B Lobby
3:07||||B Site|B Market
3:31||||B Site, escaliers|B Lobby
3:56||||B Backsite|Top Mid` },
  { id: 'Va6x7H4Qj7A', agent: 'Brimstone', map: 'Lotus', by: 'Ryvlex', year: 2026, len: 311, kind: 'molly', lines: `
0:00||||A Default|A Root
0:31||||A Default|Côté défense
0:59||||A Site, pose ouverte|A Root
1:23||||A Hut|Côté défense
1:47||||B Pit|B Pillars
2:14||||B Pit|C Gravel
2:45||||B Default|A Root
3:17||||C Site, pose ouverte|C Lobby
3:50||||C Default|C Lobby
4:20||||C Default|C Mound
4:45||||C Site, pose ouverte|C Hall` },
  { id: 'rLN-eGDljM0', agent: 'Brimstone', map: 'Abyss', by: 'AdityaFPS', year: 2026, len: 334, kind: 'molly', lines: `
0:17||||A Default|A Main
0:49||||A Default|A Lobby
1:08||||A Bridge|A Lobby
1:42||||B Default|B Main
2:13||||B Default|B Lobby
2:41||||B Site, pose ouverte|B Main
3:15||||B Site, pose ouverte 2|B Main
3:39||||B Site, pose sûre|B Main
4:04||||3 line-ups du même endroit
5:26|-` },
  { id: '9hBz0cEP9QY', agent: 'Brimstone', map: 'Corrode', by: 'Tseeky', year: 2025, kind: 'molly', lines: `
0:06||||A Default, rapide|A Pocket
0:19||||A Default|A Main Box
0:37||||A Default|A Lobby Box
0:58||||A Corner Box, 2 variantes|A Pocket
1:21||||B Default, rapide|B Main (sûr)
1:35||||B Default|B Lobby
1:55||||B Default|B Lobby / Mid
2:18||||B Site, pose sûre|B Main
2:32||||B Hut|B Lobby
2:49||||A Default, rapide, 2 variantes|A Main
3:06||||A Default|A Lobby / Mid
3:27||||A Default|Mid
3:47||||A Default|A Link
4:09||||A Default|A Elbow
4:20||||A Default|A Backsite
4:35||||A Default|Top Mid
4:56||||A Default|Mid Window
5:15||||B Default, rapide|B Main (risqué)
5:28||||B Default 2|B Lobby
5:45||||B Default|Mid
6:03||||B Default|Top Mid
6:21||||B Default|B Link
6:37||||B Default|Mid Window
6:54||||B Default|B Heaven
7:07||||B Default|B Elbow
7:17||||B Hut|B Main (risqué)
7:32||||B Hut 2|B Lobby
7:50||||B Hut|B Elbow` },
  { id: 'rGuaYFkE6PM', agent: 'Brimstone', map: 'Summit', by: 'Tseeky', year: 2026, kind: 'molly', lines: `
0:00||||A Site, couvre 3 poses|A Main
0:17||||A Site 2, lente|A Main
0:35||||A Site 3|Mid
1:00||||A Default|A Lobby
1:17||||A Default et caisse|A Lobby
1:36||||A Default|Top Mid
1:54||||A Default et coin|A Link
2:08||||A Default et caisse|A Art
2:20||||A Default|A Cave
2:34||||A Coin et caisse|A Main
2:48||||A Coin|A Main 2
3:03||||B Site, pose côté Main|B Lobby
3:18||||B Site, pose côté Main|B Lobby 2
3:36||||B Site, pose côté Main|B Lobby 3 (loin)
3:56||||B Site, pose côté Main|Mid Tiles
4:13||||B Site, pose côté Main|Mid
4:28||||B Site, pose côté Main|Bottom Mid
4:49||||B Site, pose côté Main|CT
5:10||||B Default|B Main
5:24||||B Default et pose ouverte|B Lobby 1
5:49||||B Default et pose ouverte|B Lobby 2
6:15||||B Default et pose ouverte|B Heaven
6:32||||B Default|CT
6:45||||B Site, pose ouverte|B Lobby
7:00||||B Site, pose ouverte|Mid Tiles
7:16||||B Site, pose ouverte|Bottom Mid
7:35||||B Site, pose ouverte|CT
7:53||||B Sous Heaven|B Lobby
8:11||||B Sous Heaven|B Lobby (loin)` },

  // ── KAY/O ──
  { id: 'bC_GFxeWVjE', agent: 'KAY/O', map: 'Abyss', by: 'Tseeky', year: 2024, lines: `
0:06||a|flash|A Main
0:24||a|flash|A Site 1
0:41||a|flash|A Site 2
0:58||a|flash|A Site 3
1:16||a|flash|B Nest 1, self-peek
1:33||a|flash|B Nest 2
1:49||a|flash|B Site 1
2:05||a|flash|B Site 2
2:20||a|flash|B Site 3
2:34||a|flash|Mid
2:49||d|flash|A Lobby
3:04||d|flash|A Main 1
3:20||d|flash|A Main 2
3:34||d|flash|A Site 1, self-peek
3:53||d|flash|A Site 2, self-peek
4:09||d|flash|B Lobby
4:25||d|flash|B Main
4:43||d|flash|B Site 1
5:07||d|flash|B Site 2
5:22||d|flash|B Site 3
5:36||d|flash|B Site 4
5:53||d|flash|Mid 1, self-peek
6:07||d|flash|Mid 2
6:22||d|flash|Mid 3
6:41||a|couteau|A Site
7:09||a|couteau|B Site
7:35||d|couteau|A Main
7:50||d|couteau|A Retake
8:10||d|couteau|B Main 1
8:25||d|couteau|B Main 2
8:48||a|molly|A Default
9:11||a|molly|A Bridge
9:32||a|molly|B Backsite
9:54||a|molly|B Default
10:15||a|molly|B Danger Plant` },
  { id: 'OdRSiGHly4A', agent: 'KAY/O', map: 'Haven', by: 'Tseeky', year: 2024, lines: `
0:07||a|flash|A Site 1, la meilleure
0:27||a|flash|A Site 2
0:44||a|flash|A Site 3|A Short
1:02||a|flash|A Long
1:17||a|flash|A Short
1:38||a|flash|Mid Window
1:53||a|flash|B Site 1, à travers une smoke
2:09||a|flash|B Site 2, pop flash
2:27||a|flash|Garage
2:45||a|flash|C Site 1, 2 variantes
3:13||a|flash|C Site 2, combo simple
3:36||a|flash|C Site 3, à travers une smoke
3:52||a|flash|C Backsite, one-way
4:05||a|flash|C Post-plant, self-peek
4:19||d|flash|A Long 1, self-peek
4:32||d|flash|A Long 2, self-peek simple
4:44||d|flash|A Long 3, en soutien
5:03||d|flash|A Retake 1
5:24||d|flash|A Retake 2
5:44||d|flash|C Site, one-way
5:57||d|flash|C Long, contre un push
6:10||d|flash|C Soutien et retake
6:25||d|flash|C Retake simple, 2 variantes
6:44||d|flash|Garage et Mid 1, one-way
7:04||d|flash|Garage et Mid 2
7:19||a|couteau|A Short
7:44||a|couteau|A Long et A Short
8:04||a|couteau|A Site
8:27||a|couteau|C Site
8:46||d|couteau|A Lobby|A Site
9:09||d|couteau|A Lobby et Window|B Site
9:27||d|couteau|C Main, rapide|C Site
9:44||d|couteau|C Lobby|C Site
10:03||a|molly|A Backsite, 2 variantes
10:37||d|molly|A Retake
11:00||d|molly|C Long Cubby 1
11:16||d|molly|C Long Cubby 2, retake` },
  { id: '_WfQDEgq5Dg', agent: 'KAY/O', map: 'Sunset', by: 'Tseeky', year: 2023, lines: `
0:07||a|flash|A Elbow
0:23||a|flash|A Main
0:44||a|flash|A Site 1|A Main
0:59||a|flash|A Site 2|A Elbow
1:12||a|flash|A Site 3, post-plant
1:27||a|flash|B Main 1
1:46||a|flash|B Main 2
1:58||a|flash|B Site, 2 variantes
2:28||a|flash|B Market, 2 variantes
2:48||a|flash|Mid, one-way
3:06||a|flash|Top Mid
3:24||d|flash|Mid, soutien 1
3:41||d|flash|Mid, soutien 2
3:58||d|flash|Top Mid, self-peek
4:11||d|flash|Mid Tiles, contre un push
4:29||d|flash|Bottom Mid, contre un push
4:43||d|flash|B Market 1, self-peek
4:56||d|flash|B Market 2, self-peek|B Site
5:11||d|flash|B Main 1
5:26||d|flash|B Main 2, self-peek
5:38||d|flash|B Main 3, one-way
6:01||d|flash|B Retake simple, 2 variantes
6:19||d|flash|A Main 1
6:34||d|flash|A Main 2, self-peek|A Main
6:48||d|flash|A Main 3, self-peek|A Elbow
7:01||d|flash|A Retake 1
7:18||d|flash|A Retake 2
7:33||a|couteau|A Main
7:51||a|couteau|A Elbow
8:10||a|couteau|A Site 1
8:33||a|couteau|A Site 2
8:57||a|couteau|B Market
9:25||a|couteau|B Main
9:44||a|couteau|B Site, simple
9:57||d|couteau|A Lobby, rapide
10:15||d|couteau|A Main et A Lobby|Top Mid
10:36||d|couteau|B Main 1, rapide
10:53||d|couteau|B Main 2|B Site
11:15||d|couteau|B Main 3|Top Mid
11:40||a|molly|B Main, caisse
11:58||d|molly|A Retake, derrière la caisse, 2 variantes` },
  { id: 'P3FbvaUcB-A', agent: 'KAY/O', map: 'Summit', by: 'maxWELL', year: 2026, len: 582, lines: `
0:05||a|couteau|A Site|A Lobby
0:31||a|couteau|Bottom Mid|Mid Tiles
0:54||a|couteau|B Site|B Lobby
1:19||a|couteau|B Drop|B Lobby
1:41||a|flash|A Site|A Main
1:57||a|flash|A Garden|A Main
2:17||a|flash|A Backsite|A Site
2:34||a|flash|Bottom Mid|Mid
2:52||a|flash|B Site|B Main
3:10||a|flash|B Site|B Lobby
3:27||a|molly|A Site|A Main
3:38||a|molly|A Garden|A Main
3:58||a|molly|A Default|A Lobby
4:20||a|molly|B Backsite|B Lobby
4:40||a|molly|B Hut|B Main
4:57||d|couteau|A Main|A Site
5:13||d|couteau|A Site|A Link
5:30||d|couteau|B Main|A Backsite
5:54||d|couteau|B Main|B Site
6:09||d|couteau|A Garden|B Site
6:33||d|flash|A Main|A Garden
6:51||d|flash|A Garden|A Link
7:08||d|flash|A Site|A Cave
7:26||d|flash|B Lobby|B Main
7:47||d|flash|B Site|B Link
8:04||d|flash|B Site|B Gym
8:23||d|molly|A Main|A Art
8:37||d|molly|A Main|A Garden
8:50||d|molly|B Main|B Link
9:06||d|molly|B Drop|B Gym` },
  { id: 'UOjxEWdYg7U', agent: 'KAY/O', map: 'Lotus', by: 'Tseeky', year: 2023, len: 691, lines: `
0:08|||flash|C Main, pop flash
0:30|||flash|C Site, one-way
0:55|||flash|A Main, one-way
1:13|||flash|A Main, pop flash
1:30|||flash|A Site, pop flash
1:48|||flash|B Main
2:02|||flash|B Site
2:15|||flash|A Main 2, one-way
2:33|||flash|A Main, soutien 1
2:47|||flash|A Tree, pop flash
3:02|||flash|A Main, soutien 2
3:17|||flash|A Drop
3:31|||flash|C Main
3:46|||flash|C Site 2, one-way
4:01||d|flash|A Retake, one-way
4:17||d|flash|B Retake, one-way|B Heaven
4:36||d|flash|B Retake|A Link
4:50||d|flash|B Retake|C Link
5:04||d|flash|C Retake
5:18|||couteau|A Main, dur à casser
5:37|||couteau|A Site 1
5:54|||couteau|A Site 2
6:13|||couteau|B Main
6:26|||couteau|B Site, le meilleur
6:47|||couteau|B Site, simple
7:03|||couteau|C Main
7:23|||couteau|C Site, simple
7:37|||couteau|A Main, simple
7:52|||couteau|A Lobby|B
8:09|||couteau|A Lobby|C
8:38||d|couteau|A Retake
8:54||d|couteau|B Retake
9:10|||couteau|C Lobby, caché
9:27|||couteau|C Lobby, simple
9:41||d|couteau|C Retake
9:58|||molly|A Drop
10:19|||molly|A Default
10:43|||molly|B Default
11:05|||molly|C Default` },
  { id: 'l4pQlc_YDGc', agent: 'KAY/O', map: 'Corrode', by: 'maxWELL', len: 637, lines: `
0:05||a|couteau|A Elbow|A Lobby
0:29||a|couteau|A Link|A Lobby
0:49||a|couteau|B Link|Bottom Mid
1:17||a|couteau|B Site|B Lobby
1:42||a|flash|A Main|A Lobby
2:00||a|flash|A Elbow|A Main
2:18||a|flash|A Site|A Main
2:38||a|flash|A Link|Bottom Mid
3:00||a|flash|B Main|B Lobby
3:25||a|flash|B Site|B Lobby
3:48||a|flash|B Site|B Main
4:10||a|molly|A Default|A Yard
4:25||a|molly|A Default|A Pocket
4:41||a|molly|B Backsite|B Main
5:00||a|molly|B Default|B Lobby
5:20||a|molly|B Hut|B Lobby
5:42||d|couteau|B Lobby et B Main|A Pocket
6:08||d|couteau|B Main et B Site|A Pocket
6:32||d|couteau|B Lobby et B Main|B Heaven
6:51||d|couteau|A Main|B Site
7:15||d|flash|A Main|A Yard
7:34||d|flash|A Yard|A Backsite
7:53||d|flash|A Elbow|A CT
8:13||d|flash|Mid|Top Mid
8:33||d|flash|Bottom Mid|Top Mid
8:50||d|flash|B Main|B Site
9:14||d|molly|A Entrance|A Elbow
9:27||d|molly|A Link|A Pocket
9:42||d|molly|B Cubby|B Backsite
10:03||d|molly|B Hut|B Heaven` },
  { id: 'pJKjcCuR0Ok', agent: 'KAY/O', by: 'nano6', year: 2022, lines: `
0:28|Ascent|a||A : toutes à la suite
3:29|Ascent|d||A : toutes à la suite
4:33|Ascent|a||B : toutes à la suite
6:20|Ascent|d||B : toutes à la suite
7:01|Bind|a||A : toutes à la suite
8:20|Bind|d||A : toutes à la suite
8:57|Bind|a||B : toutes à la suite
11:51|Bind|d||B : toutes à la suite
12:50|Breeze|a||A : toutes à la suite
14:03|Breeze|d||A : toutes à la suite
14:55|Breeze|a||B : toutes à la suite
17:08|Breeze|d||B : toutes à la suite
18:31|Fracture|a||A : toutes à la suite
20:30|Fracture|d||A : toutes à la suite
20:52|Fracture|a||B : toutes à la suite
23:20|Fracture|d||B : toutes à la suite
24:20|-
31:46|Icebox|a||A : toutes à la suite
32:30|Icebox|d||A : toutes à la suite
33:05|Icebox|a||B : toutes à la suite
34:37|Icebox|d||B : toutes à la suite
35:25|Pearl|a||A : toutes à la suite
36:42|Pearl|d||A : toutes à la suite
37:22|Pearl|a||B : toutes à la suite
39:12|Pearl|d||B : toutes à la suite` },

  // ── Fade ──
  { id: '5yqNa4HIq5Q', agent: 'Fade', by: 'Frost LIVE', year: 2025, len: 482, lines: `
0:10|Abyss|||A Site, devant 1|A Main
0:22|Abyss|||A Site, devant 2|A Main
0:35|Abyss|||B Site 1|B Lobby
0:49|Abyss|||B Site 2|B Lobby
0:59|Bind|||A U-Haul|A Short
1:10|Bind|||B Site|B Long
1:24|Bind|||B Site|B Short
1:39|Bind|||A Site|A Bath
1:57|Corrode|||B Main 1|B Lobby
2:08|Corrode|||B Main 2|B Lobby
2:21|Corrode|||B Site|B Main
2:36|Corrode|||A Yard 1|A Lobby
2:52|Corrode|||A Yard 2|A Lobby
3:02|Fracture|||B Site|B Arcade
3:15|Fracture|||B Site|B Tree
3:28|Fracture|||A Site|A Drop
3:41|Fracture|||A Dish et A Drop|A Gate
3:51|Haven|||A Site|A Long
4:01|Haven|||A Heaven|A Short
4:18|Haven|||B Site|Mid Courtyard
4:30|Haven|||Mid|A Garden
4:45|Haven|||C Lobby|C Long
4:58|Haven|||C Site|C Long
5:09|Lotus|||A Backsite|A Main
5:21|Lotus|||C Main|C Lobby
5:29|Lotus|||C Mound|C Lobby
5:40|Lotus|||A Main|A Rubble
5:53|Lotus|||C Site 1|C Main
6:01|Lotus|||C Site 2|C Main
6:15|Pearl|||B Site, en haut|B Main
6:26|Pearl|||B Site|B Main
6:41|Pearl|||A Site|A Main
6:49|Pearl|||A Secret|A Main
6:57|Sunset|||A Site|A Main
7:11|Sunset|||A Site 1|A Elbow
7:27|Sunset|||A Site 2|A Elbow
7:39|Sunset|||B Backsite|B Main
7:50|Sunset|||B Site|B Main` },
  { id: 'zwwwAiHOpu4', agent: 'Fade', map: 'Summit', by: 'Tseeky', year: 2026, lines: `
0:00||a||A Main 1
0:16||a||A Main 2
0:35||a||A Site, la meilleure
0:54||a||A Site 2, si A Main est smoke
1:10||a||A Site 3, simple
1:26||a||A Garden 1, en hauteur
1:42||a||A Garden 2|Mid
2:02||a||A Garden 3, simple
2:19||a||B Site, la meilleure
2:36||a||B Site 2, si B Main est smoke
2:55||a||B Site 3|Bottom Mid
3:12||a||B Site, en hauteur
3:30||a||B Site, pour un split
3:47||a||B Site, simple
4:02||a||B Post-plant
4:16||a||Mid, la meilleure|Mid Tiles (barrière)
4:35||a||Mid 2|A Lobby
4:53||a||Bottom Mid|Mid Tiles
5:09||d||A Lobby 1 (barrière)
5:24||d||A Lobby 2 (barrière)
5:44||d||A Main, rapide
5:59||d||A Main et A Site, contre un push
6:13||d||A Main et A Site 2
6:28||d||A Retake 1
6:44||d||A Retake 2
6:59||d||A Retake 3
7:13||d||B Main 1
7:28||d||B Main 2
7:43||d||B Site et B Main, contre un push
7:59||d||B Retake, simple et la meilleure
8:14||d||B Retake 2, porte fermée
8:32||d||B Retake 3, en hauteur
8:48||d||B Retake 4, Drop
9:06||d||Mid 1, la meilleure|Bottom Mid
9:22||d||Mid 2|A Link
9:41||d||Mid 3|A Link
9:59||d||Mid 4|Bottom Mid
10:15||d||Mid 5, pour peek|Bottom Mid` },

  // ── Killjoy ──
  { id: '0PRkctfbFGU', agent: 'Killjoy', by: 'Amirant', year: 2025, lines: `
0:00|Abyss|||Toutes à la suite
0:45|Ascent|||Toutes à la suite
2:08|Bind|||Toutes à la suite
3:50|Breeze|||Toutes à la suite
5:02|Corrode|||Toutes à la suite
5:33|Fracture|||Toutes à la suite
6:50|Haven|||Toutes à la suite
8:07|Icebox|||Toutes à la suite
9:04|Lotus|||Toutes à la suite
10:53|Pearl|||Toutes à la suite
11:38|Split|||Toutes à la suite
12:30|Sunset|||Toutes à la suite` },
  { id: 'Sa1JTXfaBFY', agent: 'Killjoy', map: 'Summit', by: 'Reco', year: 2026, lines: `
0:27||d|setup|A Boxes
3:35||d|setup|A Link
6:00||d|setup|B Main
7:50||d|setup|B Box
8:35||d|setup|B, en profondeur
9:36|||molly|A : toutes à la suite
11:50|||molly|B : toutes à la suite
14:24|||ult|A : toutes à la suite
15:43|||ult|B : toutes à la suite` },

  // ── Cypher ──
  { id: 'YjsZlMQDraM', agent: 'Cypher', by: 'ItsFlameBTW', year: 2026, len: 1001, kind: 'setup', lines: `
0:10|Abyss|||Un setup par site
0:57|Ascent|||Un setup par site
2:07|Bind|||Un setup par site
3:03|Breeze|||Un setup par site
4:08|Corrode|||Un setup par site
5:12|Fracture|||Un setup par site
6:31|Haven|||Un setup par site
8:09|Icebox|||Un setup par site
9:16|Lotus|||Un setup par site
11:17|Pearl|||Un setup par site
12:57|Split|||Un setup par site
14:52|Sunset|||Un setup par site
16:28|-` },
  { id: '6PbBfx6EuzM', agent: 'Cypher', map: 'Summit', by: 'Season 1 Act 1 Gold Cypher', year: 2026, len: 331, kind: 'setup', lines: `
0:00||||B Site 1, fils et caméra
0:56||||B Site 2, fils et caméra
1:46|||cage|B Link, one-way
2:27||||A Site, fils et caméra
3:24|||cage|A Site, one-way
4:07|||cage|A Link, one-way
4:56||||Mid, fils et caméra` },

  // ── Gekko ──
  { id: 'iDc90HVufj0', agent: 'Gekko', map: 'Summit', by: 'MKYwh0', year: 2026, lines: `
0:00||a||A Site, post-plant|A Main, de près
0:17||a||A Site, post-plant|A Lobby
0:33||a||A Site, post-plant|A Lobby / Bottom Mid
0:50||a||A Site, post-plant|Entrée de A Main
1:01||a||B Site, post-plant 1|B Main, de près
1:15||||A Site, fermer la porte|A Lobby
1:34||a||B Site, post-plant 2|B Main, de près
1:49||a||B Site, post-plant|B Main Box
2:04||a||B Site, post-plant 3|B Main, de près
2:17||a||B Site, post-plant|B Main, plus loin
2:31||a||B Site, post-plant|B Main
2:46||||B Site, fermer la porte|B Main Box` },
  { id: 'KaCIZAbEMLM', agent: 'Gekko', map: 'Sunset', by: 'Valorant Tactical Lineups', len: 264, lines: `
0:00||||B : toutes à la suite
1:36||||A : toutes à la suite
4:12|-` },
  { id: '9RWrPRz8rqs', agent: 'Gekko', map: 'Corrode', by: 'Carlets33', len: 481, lines: `
0:00||||Toutes à la suite` },
  { id: 'B22C4xnsTQU', agent: 'Gekko', map: 'Abyss', by: 'TheSomnathOP Gaming', len: 108, lines: `
0:00||||Toutes à la suite` },
  { id: 'TfMQq0kxjFM', agent: 'Gekko', by: 'Fraty', year: 2023, lines: `
0:00|Ascent|||Toutes à la suite
14:13|Haven|||Toutes à la suite
26:53|Icebox|||Toutes à la suite
37:55|Lotus|||Toutes à la suite
48:42|Fracture|||Toutes à la suite
1:01:02|Split|||Toutes à la suite
1:12:40|Pearl|||Toutes à la suite` },

  // ── Deadlock ──
  { id: 'p8mPFpn5xOY', agent: 'Deadlock', by: 'Boni', year: 2023, kind: 'setup', lines: `
0:15|Ascent|||A Site
1:28|Ascent|||B Site
2:45|Bind|||A Site
4:06|Bind|||B Site
4:46|Haven|||A Site
5:59|Haven|||B Site
6:26|Haven|||C Site
7:29|Fracture|||A Site
8:27|Fracture|||B Site
9:09|Lotus|||A Site
9:57|Lotus|||B Site
10:38|Lotus|||C Site
11:20|Pearl|||A Site
11:56|Pearl|||B Site
12:35|Split|||A Site
13:54|Split|||B Site
14:57|-` },
  { id: 'YZrJYIypNvA', agent: 'Deadlock', map: 'Corrode', by: 'CoachCow', year: 2025, len: 149, lines: `
0:07|||mur|Murs : toutes à la suite
0:26|||grenade|Filets : toutes à la suite
0:55|||setup|Setups A et B
1:47||a|ult|Post-plant
2:22|-` },

  // ── Raze ──
  { id: 'btuhU6tn1Lc', agent: 'Raze', map: 'Bind', by: 'TheGlobalGaming', len: 432, kind: 'grenade', lines: `
0:44||a||A Site 1
1:09||a||A Site 2
1:37||a||A Site 3
2:02||a||B Site 1
2:29||a||A Site 4
2:56||d||A Site 1
3:24||d||B Site 1
4:22||d||B Site 2
4:45||a||A Site 5
5:21||a||B Site 2
5:45||a||B Site 3
6:17||d||A Site 2` },
  { id: '5AYar2iERlw', agent: 'Raze', map: 'Lotus', by: 'TitanFlicks', len: 101, kind: 'grenade', lines: `
0:00||||Toutes à la suite` },
]
