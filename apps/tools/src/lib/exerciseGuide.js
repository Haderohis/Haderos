// Fiches d'exercices (Sport) : comment bien faire le mouvement, erreurs courantes, équipement adapté.
// Textes écrits pour l'app. Le nom d'exercice étant libre, on cherche par mots-clés (`match`) ;
// à défaut, fiche générique selon le muscle ou le type (cardio).

const norm = (s) => (s ?? '').toString().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim()

export const EXERCISES = [
  // ── Pectoraux
  { name: 'Développé couché', match: ['developpe couche', 'bench', 'dc barre', 'developpe couche barre'],
    steps: ['Allongé, yeux sous la barre, pieds bien à plat au sol.', 'Serre les omoplates et garde une légère cambrure, fesses sur le banc.', 'Descends la barre sous contrôle jusqu’au bas des pecs, coudes à environ 45° du corps.', 'Pousse en expirant jusqu’aux bras tendus, sans verrouiller brutalement.'],
    mistakes: ['Coudes écartés à 90° (épaules exposées).', 'Barre qui rebondit sur la poitrine.', 'Fesses qui décollent du banc.'],
    gear: ['Banc plat + barre et rack avec sécurités', 'Un partenaire pour parer sur les séries lourdes', 'Gants ou magnésie si la prise glisse'] },
  { name: 'Développé incliné', match: ['developpe incline', 'incline'],
    steps: ['Banc incliné à 30° environ (au-delà, ce sont surtout les épaules qui travaillent).', 'Omoplates serrées, haltères au niveau du haut des pecs.', 'Pousse vers le haut en rapprochant légèrement les haltères.', 'Redescends lentement en gardant les avant-bras verticaux.'],
    mistakes: ['Banc trop incliné.', 'Haltères qui s’entrechoquent en haut.', 'Descente trop rapide.'],
    gear: ['Banc réglable', 'Haltères (ou barre + rack)'] },
  { name: 'Écarté', match: ['ecarte', 'butterfly', 'pec deck', 'fly'],
    steps: ['Bras légèrement fléchis, coudes fixes pendant tout le mouvement.', 'Ouvre les bras en arc de cercle jusqu’à sentir l’étirement des pecs.', 'Ramène les mains comme pour serrer un gros arbre.', 'Contracte une seconde en fin de mouvement.'],
    mistakes: ['Plier et tendre les coudes (ça devient un développé).', 'Descendre trop bas, charge trop lourde.'],
    gear: ['Poulies vis-à-vis, machine pec deck ou haltères légers sur banc'] },
  { name: 'Pompes', match: ['pompe', 'push up', 'pushup'],
    steps: ['Mains un peu plus larges que les épaules, corps gainé de la tête aux talons.', 'Descends la poitrine près du sol, coudes vers l’arrière à 45°.', 'Pousse en gardant le bassin aligné.', 'Version plus facile : genoux au sol ou mains surélevées.'],
    mistakes: ['Bassin qui s’affaisse.', 'Tête qui part en avant.', 'Amplitude trop courte.'],
    gear: ['Aucun équipement', 'Poignées de pompes si les poignets font mal'] },
  { name: 'Dips', match: ['dips', 'dip'],
    steps: ['Prends appui sur les barres, bras tendus, épaules basses.', 'Descends en fléchissant les coudes jusqu’à environ 90°.', 'Buste droit = triceps ; buste penché en avant = pecs.', 'Remonte en poussant fort, sans verrouiller.'],
    mistakes: ['Descendre trop bas (épaules en souffrance).', 'Épaules qui remontent vers les oreilles.'],
    gear: ['Barres parallèles ou station de dips', 'Ceinture de lest pour progresser', 'Machine assistée ou élastique pour débuter'] },

  // ── Dos
  { name: 'Tractions', match: ['traction', 'pull up', 'pullup', 'chin up'],
    steps: ['Prise un peu plus large que les épaules, bras tendus, épaules engagées (tirées vers le bas).', 'Tire en amenant la poitrine vers la barre, coudes vers les hanches.', 'Menton au-dessus de la barre, sans balancer.', 'Redescends lentement jusqu’aux bras presque tendus.'],
    mistakes: ['Se balancer (kipping) sans le vouloir.', 'Demi-répétitions.', 'Tirer avec le cou.'],
    gear: ['Barre de traction', 'Élastique ou machine assistée pour débuter', 'Ceinture de lest pour progresser'] },
  { name: 'Tirage vertical', match: ['tirage vertical', 'lat pulldown', 'tirage poitrine', 'tirage nuque'],
    steps: ['Cuisses bien calées sous les boudins, buste légèrement incliné en arrière.', 'Tire la barre vers le haut de la poitrine, coudes vers le bas.', 'Serre les omoplates en bas du mouvement.', 'Remonte lentement en gardant la tension.'],
    mistakes: ['Tirer derrière la nuque.', 'Se pencher très en arrière pour tricher.'],
    gear: ['Poulie haute avec barre large', 'Sangles de tirage si la prise lâche avant le dos'] },
  { name: 'Rowing barre', match: ['rowing barre', 'row barre', 'rowing pendlay', 'barbell row'],
    steps: ['Pieds largeur de hanches, buste penché à 45°, dos plat.', 'Tire la barre vers le nombril, coudes le long du corps.', 'Serre les omoplates en haut.', 'Redescends sous contrôle sans arrondir le dos.'],
    mistakes: ['Dos rond.', 'Buste qui se relève à chaque rep.', 'Utiliser l’élan des jambes.'],
    gear: ['Barre et disques', 'Sangles de tirage', 'Ceinture de force sur les charges lourdes'] },
  { name: 'Rowing haltère', match: ['rowing haltere', 'row haltere', 'rowing un bras', 'dumbbell row'],
    steps: ['Un genou et une main sur le banc, dos plat.', 'Tire l’haltère vers la hanche, coude près du corps.', 'Marque un temps en haut.', 'Redescends en laissant l’omoplate s’étirer.'],
    mistakes: ['Tourner le buste pour monter la charge.', 'Tirer vers l’épaule plutôt que la hanche.'],
    gear: ['Banc plat', 'Haltère'] },
  { name: 'Tirage horizontal', match: ['tirage horizontal', 'rowing assis', 'seated row', 'tirage poulie basse'],
    steps: ['Assis, pieds calés, genoux légèrement fléchis, dos droit.', 'Tire la poignée vers le ventre en sortant la poitrine.', 'Serre les omoplates.', 'Reviens lentement sans arrondir le dos.'],
    mistakes: ['Basculer le buste d’avant en arrière.', 'Hausser les épaules.'],
    gear: ['Poulie basse avec poignée triangle ou barre'] },
  { name: 'Soulevé de terre', match: ['souleve de terre', 'deadlift', 'sdt'],
    steps: ['Barre au-dessus du milieu du pied, pieds largeur de hanches.', 'Attrape la barre, dos plat, poitrine sortie, épaules au-dessus de la barre.', 'Pousse dans le sol avec les jambes puis tends les hanches, barre collée aux jambes.', 'Redescends en reculant les fesses d’abord.'],
    mistakes: ['Dos rond.', 'Barre loin du corps.', 'Hyper-extension en haut.'],
    gear: ['Barre et disques', 'Chaussures plates (pas de semelle amortie)', 'Ceinture de force et sangles pour le lourd'] },

  // ── Épaules
  { name: 'Développé militaire', match: ['developpe militaire', 'overhead press', 'developpe epaules', 'developpe assis', 'military press', 'developpe haltères epaules'],
    steps: ['Debout ou assis, abdos et fessiers contractés.', 'Barre ou haltères au niveau des clavicules, avant-bras verticaux.', 'Pousse au-dessus de la tête en rentrant un peu la tête quand la charge passe.', 'Redescends contrôlé jusqu’au menton.'],
    mistakes: ['Cambrer fort le bas du dos.', 'Pousser devant soi au lieu d’au-dessus.'],
    gear: ['Barre + rack ou haltères', 'Banc avec dossier pour la version assise'] },
  { name: 'Élévations latérales', match: ['elevation laterale', 'elevations laterales', 'lateral raise'],
    steps: ['Debout, haltères le long du corps, coudes très légèrement fléchis.', 'Monte les bras sur les côtés jusqu’à l’horizontale.', 'Les coudes mènent le mouvement, pas les mains.', 'Redescends lentement.'],
    mistakes: ['Prendre trop lourd et s’aider du buste.', 'Hausser les épaules (trapèzes).', 'Monter au-dessus de l’horizontale.'],
    gear: ['Haltères légers', 'Poulie basse pour une tension constante'] },
  { name: 'Oiseau', match: ['oiseau', 'reverse fly', 'elevation posterieure'],
    steps: ['Buste penché presque à l’horizontale, dos plat.', 'Bras légèrement fléchis, ouvre-les sur les côtés.', 'Serre l’arrière des épaules en haut.', 'Redescends sans élan.'],
    mistakes: ['Charge trop lourde.', 'Serrer les omoplates au lieu de travailler l’arrière d’épaule.'],
    gear: ['Haltères légers', 'Machine pec deck inversée', 'Poulies'] },
  { name: 'Face pull', match: ['face pull', 'facepull'],
    steps: ['Poulie à hauteur du visage, corde en prise neutre.', 'Tire vers le front en écartant les mains.', 'Finis coudes hauts et mains à côté des oreilles.', 'Reviens lentement.'],
    mistakes: ['Tirer vers le menton.', 'Se pencher en arrière.'],
    gear: ['Poulie réglable + corde', 'Élastique accroché en hauteur'] },
  { name: 'Shrugs', match: ['shrug', 'haussement'],
    steps: ['Debout, charges le long du corps.', 'Monte les épaules droit vers les oreilles.', 'Tiens une seconde en haut.', 'Redescends lentement.'],
    mistakes: ['Faire des rotations d’épaules.', 'Plier les coudes.'],
    gear: ['Haltères ou barre', 'Sangles de tirage'] },

  // ── Bras
  { name: 'Curl biceps', match: ['curl biceps', 'curl barre', 'curl haltere', 'curl ez', 'curl pupitre', 'curl incline', 'curl'],
    steps: ['Debout, coudes collés au corps.', 'Monte la charge en pliant les coudes, poignets droits.', 'Contracte le biceps en haut.', 'Redescends lentement jusqu’aux bras presque tendus.'],
    mistakes: ['Balancer le buste.', 'Coudes qui avancent.', 'Descente trop rapide.'],
    gear: ['Haltères, barre droite ou EZ (plus douce pour les poignets)', 'Pupitre pour isoler'] },
  { name: 'Curl marteau', match: ['curl marteau', 'hammer curl', 'marteau'],
    steps: ['Prise neutre, pouces vers le haut.', 'Monte l’haltère sans tourner le poignet.', 'Coudes immobiles.', 'Redescends lentement.'],
    mistakes: ['Élan du buste.', 'Coudes qui partent vers l’avant.'],
    gear: ['Haltères', 'Corde à la poulie basse'] },
  { name: 'Extension triceps', match: ['extension triceps', 'triceps poulie', 'pushdown', 'extension poulie', 'barre au front', 'skull crusher', 'extension nuque', 'kickback'],
    steps: ['Coudes fixes, collés au corps (ou pointés vers le plafond selon la version).', 'Tends complètement les bras en contractant le triceps.', 'Reviens lentement en gardant les coudes immobiles.'],
    mistakes: ['Coudes qui s’écartent ou bougent.', 'Se pencher sur la charge pour pousser avec le buste.'],
    gear: ['Poulie haute avec corde ou barre', 'Barre EZ ou haltère pour les versions au banc / derrière la tête'] },

  // ── Jambes
  { name: 'Squat', match: ['squat', 'front squat', 'squat barre', 'goblet'],
    steps: ['Pieds largeur d’épaules, pointes légèrement ouvertes.', 'Inspire, gaine le ventre, descends en poussant les fesses en arrière et les genoux dans l’axe des pieds.', 'Descends au moins jusqu’aux cuisses parallèles si la mobilité le permet.', 'Remonte en poussant dans tout le pied, dos droit.'],
    mistakes: ['Genoux qui rentrent vers l’intérieur.', 'Talons qui décollent.', 'Dos qui s’arrondit en bas.'],
    gear: ['Rack à squat avec sécurités', 'Chaussures plates ou d’haltérophilie', 'Ceinture de force pour le lourd'] },
  { name: 'Presse à cuisses', match: ['presse', 'leg press'],
    steps: ['Dos et fesses bien plaqués au dossier.', 'Pieds largeur de hanches au milieu de la plateforme.', 'Descends jusqu’à environ 90° aux genoux sans décoller le bas du dos.', 'Pousse sans verrouiller les genoux en haut.'],
    mistakes: ['Bassin qui décolle en bas (dos qui s’enroule).', 'Genoux verrouillés.'],
    gear: ['Machine presse à cuisses'] },
  { name: 'Fentes', match: ['fente', 'lunge', 'bulgare', 'split squat'],
    steps: ['Grand pas en avant, buste droit.', 'Descends jusqu’à ce que le genou arrière frôle le sol.', 'Genou avant au-dessus de la cheville.', 'Pousse sur le talon avant pour remonter.'],
    mistakes: ['Pas trop court (genou loin devant).', 'Genou avant qui rentre vers l’intérieur.'],
    gear: ['Haltères ou barre', 'Banc pour la version bulgare'] },
  { name: 'Leg curl', match: ['leg curl', 'ischio', 'curl jambes'],
    steps: ['Règle la machine pour que le genou soit dans l’axe de rotation.', 'Plie les jambes en ramenant les talons vers les fesses.', 'Contracte une seconde.', 'Redescends lentement.'],
    mistakes: ['Hanches qui décollent.', 'Mouvement à l’élan.'],
    gear: ['Machine leg curl (allongé ou assis)'] },
  { name: 'Leg extension', match: ['leg extension', 'extension jambes', 'quadriceps machine'],
    steps: ['Dos calé, genoux dans l’axe de la machine.', 'Tends les jambes sans verrouiller brutalement.', 'Contracte les quadriceps en haut.', 'Redescends lentement.'],
    mistakes: ['Charge trop lourde qui fait décoller les fesses.', 'Lâcher la charge en descente.'],
    gear: ['Machine leg extension'] },
  { name: 'Hip thrust', match: ['hip thrust', 'pont fessier', 'glute bridge'],
    steps: ['Haut du dos sur un banc, pieds à plat, barre sur les hanches.', 'Pousse les hanches vers le haut jusqu’à l’alignement épaules-hanches-genoux.', 'Serre fort les fessiers en haut, menton rentré.', 'Redescends contrôlé.'],
    mistakes: ['Cambrer le bas du dos au lieu de serrer les fesses.', 'Pieds trop loin ou trop près.'],
    gear: ['Banc', 'Barre + mousse de protection', 'Élastique autour des genoux en variante'] },
  { name: 'Mollets', match: ['mollet', 'calf'],
    steps: ['Avant du pied sur une marche, talons dans le vide.', 'Monte le plus haut possible sur la pointe des pieds.', 'Tiens une seconde en haut.', 'Descends lentement en étirant le mollet.'],
    mistakes: ['Rebondir en bas.', 'Amplitude trop courte.'],
    gear: ['Marche ou step', 'Machine à mollets', 'Haltère pour charger'] },

  // ── Abdos
  { name: 'Gainage', match: ['gainage', 'planche', 'plank'],
    steps: ['Avant-bras au sol sous les épaules, corps droit.', 'Serre les fessiers et rentre légèrement le nombril.', 'Respire normalement, sans bloquer.', 'Arrête dès que le bassin s’affaisse.'],
    mistakes: ['Fesses trop hautes ou bassin qui tombe.', 'Bloquer sa respiration.'],
    gear: ['Tapis de sol'] },
  { name: 'Crunch', match: ['crunch', 'releve de buste', 'sit up'],
    steps: ['Allongé, genoux pliés, pieds au sol.', 'Enroule le haut du dos en rapprochant les côtes du bassin.', 'Le bas du dos reste au sol.', 'Redescends lentement.'],
    mistakes: ['Tirer sur la nuque avec les mains.', 'Monter avec l’élan.'],
    gear: ['Tapis de sol', 'Poulie haute + corde pour le crunch à genoux'] },
  { name: 'Relevé de jambes', match: ['releve de jambes', 'leg raise', 'releve jambes', 'toes to bar'],
    steps: ['Suspendu à une barre ou allongé, jambes tendues ou fléchies.', 'Monte les jambes en enroulant le bassin vers le haut.', 'Évite de balancer.', 'Redescends lentement.'],
    mistakes: ['Balancement.', 'Ne monter que les jambes sans enrouler le bassin.'],
    gear: ['Barre de traction ou chaise romaine', 'Tapis de sol pour la version au sol'] },

  // ── Cardio
  { name: 'Course', match: ['course', 'running', 'footing', 'jogging', 'courir', 'tapis de course', 'fractionne'],
    steps: ['Commence par 5 à 10 minutes d’échauffement à allure facile.', 'Foulée courte et légère, pied qui atterrit sous le corps.', 'Buste droit, épaules relâchées, bras à 90°.', 'Allure où tu peux encore parler pour l’endurance.'],
    mistakes: ['Partir trop vite.', 'Grandes foulées qui attaquent par le talon loin devant.', 'Augmenter le volume de plus de 10 % par semaine.'],
    gear: ['Chaussures de running adaptées à ta foulée (renouvelées tous les 600 à 800 km)', 'Vêtements respirants', 'Montre GPS ou appli pour suivre l’allure'] },
  { name: 'Vélo', match: ['velo', 'cyclisme', 'spinning', 'bike', 'velo elliptique'],
    steps: ['Selle réglée pour que la jambe soit presque tendue en bas.', 'Pédale en rond, cadence autour de 80 à 90 tours/min.', 'Dos plat, bras légèrement fléchis.', 'Garde une résistance qui te permet de tenir l’allure.'],
    mistakes: ['Selle trop basse (genoux).', 'Résistance trop forte avec une cadence très lente.'],
    gear: ['Vélo bien réglé ou vélo d’appartement', 'Cuissard rembourré', 'Casque en extérieur'] },
  { name: 'Rameur', match: ['rameur', 'rowing machine', 'aviron'],
    steps: ['Ordre de poussée : jambes, puis buste, puis bras.', 'Au retour : bras, puis buste, puis jambes.', 'Dos droit, poignée tirée vers le bas des côtes.', 'Rythme d’environ 1 temps de tirage pour 2 temps de retour.'],
    mistakes: ['Tirer avec les bras d’abord.', 'Dos rond.'],
    gear: ['Rameur', 'Chaussures de sport fermées'] },
  { name: 'Corde à sauter', match: ['corde', 'jump rope'],
    steps: ['Coudes près du corps, la rotation vient des poignets.', 'Petits sauts sur l’avant des pieds.', 'Genoux légèrement fléchis.', 'Commence par des séries courtes.'],
    mistakes: ['Sauter trop haut.', 'Tourner la corde avec les épaules.'],
    gear: ['Corde à la bonne longueur (poignées au niveau des aisselles, pieds au centre)', 'Sol non glissant et légèrement souple'] },
  { name: 'Natation', match: ['natation', 'nage', 'piscine', 'crawl', 'brasse'],
    steps: ['Échauffe-toi par quelques longueurs lentes.', 'Corps à l’horizontale, regard vers le fond.', 'Expire dans l’eau, inspire sur le côté.', 'Alterne longueurs rapides et lentes pour progresser.'],
    mistakes: ['Tête trop haute (jambes qui coulent).', 'Retenir sa respiration.'],
    gear: ['Lunettes de natation', 'Bonnet', 'Planche et pull-buoy pour les éducatifs'] },
  { name: 'Marche', match: ['marche', 'randonnee', 'walk', 'tapis incline'],
    steps: ['Pas dynamique, buste droit.', 'Balance les bras naturellement.', 'Sur tapis incliné, ne te tiens pas aux barres.'],
    mistakes: ['Se pencher en avant sur le tapis.', 'Se tenir aux poignées.'],
    gear: ['Bonnes chaussures de marche', 'Bâtons en randonnée'] },
]

const GENERIC = {
  pectoraux: { steps: ['Omoplates serrées et poitrine sortie pendant tout le mouvement.', 'Coudes autour de 45° par rapport au corps.', 'Descente contrôlée (2 à 3 secondes), poussée dynamique.'], mistakes: ['Coudes trop écartés.', 'Rebondir en bas.'], gear: ['Banc, barre ou haltères, poulies selon l’exercice'] },
  dos: { steps: ['Dos plat, poitrine sortie.', 'Tire avec les coudes plutôt qu’avec les mains.', 'Serre les omoplates en fin de mouvement, puis relâche sous contrôle.'], mistakes: ['Dos rond.', 'Tirer à l’élan.'], gear: ['Sangles de tirage si la prise lâche avant le dos'] },
  epaules: { steps: ['Abdos gainés, pas de cambrure.', 'Charges modérées et mouvement propre.', 'Épaules basses, loin des oreilles.'], mistakes: ['Prendre trop lourd.', 'Hausser les épaules.'], gear: ['Haltères légers ou poulies'] },
  biceps: { steps: ['Coudes fixes collés au corps.', 'Monte en contractant, redescends lentement.', 'Poignets dans l’alignement de l’avant-bras.'], mistakes: ['Balancer le buste.'], gear: ['Haltères, barre EZ ou poulie'] },
  triceps: { steps: ['Coudes immobiles.', 'Tends complètement le bras en fin de mouvement.', 'Retour lent.'], mistakes: ['Coudes qui s’écartent.'], gear: ['Poulie haute, barre EZ ou haltère'] },
  jambes: { steps: ['Genoux dans l’axe des pieds.', 'Pousse dans tout le pied, talons au sol.', 'Dos neutre et gainé.'], mistakes: ['Genoux qui rentrent.', 'Amplitude trop courte.'], gear: ['Chaussures plates et stables', 'Rack ou machine selon l’exercice'] },
  abdos: { steps: ['Expire en contractant.', 'Mouvement lent, sans élan.', 'Bas du dos protégé (pas de cambrure).'], mistakes: ['Tirer sur la nuque.', 'Bloquer la respiration.'], gear: ['Tapis de sol'] },
  cardio: { steps: ['5 à 10 minutes d’échauffement à faible intensité.', 'Garde une intensité où tu peux encore parler pour l’endurance.', 'Termine par un retour au calme et quelques étirements.'], mistakes: ['Partir trop fort.', 'Oublier de s’hydrater.'], gear: ['Chaussures adaptées à l’activité', 'Bouteille d’eau'] },
  strength: { steps: ['Échauffe-toi avec une série légère.', 'Mouvement contrôlé : 2 à 3 secondes en descente.', 'Garde 1 à 2 répétitions en réserve sur la plupart des séries.'], mistakes: ['Sacrifier la technique pour la charge.'], gear: ['Selon l’exercice'] },
}

// Trouve la fiche d'un exercice à partir de son nom libre (le mot-clé le plus long gagne).
export function exerciseGuide(name, muscle, type) {
  const n = ` ${norm(name)} `
  let best = null, bestLen = 0
  for (const ex of EXERCISES) {
    for (const m of ex.match) {
      const k = norm(m)
      if (k.length > bestLen && n.includes(` ${k}`)) { best = ex; bestLen = k.length }
    }
  }
  if (best) return { ...best, generic: false }
  const g = GENERIC[type === 'cardio' ? 'cardio' : muscle] ?? GENERIC[type === 'cardio' ? 'cardio' : 'strength']
  return { name, ...g, generic: true }
}

// Catalogue d'exercices proposés dans l'éditeur de séance type (en plus de ceux déjà faits)
const CATALOG_MUSCLE = {
  pectoraux: ['Développé couché', 'Développé incliné', 'Écarté', 'Pompes', 'Dips'],
  dos: ['Tractions', 'Tirage vertical', 'Rowing barre', 'Rowing haltère', 'Tirage horizontal', 'Soulevé de terre'],
  epaules: ['Développé militaire', 'Élévations latérales', 'Oiseau', 'Face pull', 'Shrugs'],
  biceps: ['Curl biceps', 'Curl marteau'],
  triceps: ['Extension triceps'],
  jambes: ['Squat', 'Presse à cuisses', 'Fentes', 'Leg curl', 'Leg extension', 'Hip thrust', 'Mollets'],
  abdos: ['Gainage', 'Crunch', 'Relevé de jambes'],
}
export const CATALOG = [
  ...Object.entries(CATALOG_MUSCLE).flatMap(([muscle, names]) => names.map(name => ({ name, type: 'strength', muscle }))),
  ...['Course', 'Vélo', 'Rameur', 'Corde à sauter', 'Natation', 'Marche'].map(name => ({ name, type: 'cardio', muscle: null })),
]
