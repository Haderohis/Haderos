// Guides d'entretien pas à pas (demande utilisateur 2026-12-23), par clé de DEFAULT_TASKS.
// Chaque étape : [dessin (components/print3d/Drawings.jsx), options du dessin, titre, texte].
// Méthodes reprises du wiki Bambu Lab (P1, X1, AMS), reformulées ; `source` = la page à consulter.
const WIKI = 'https://wiki.bambulab.com/en/'
const OFF = ['power', {}, 'Coupe le courant', 'Éteins l’imprimante, débranche-la et laisse-la refroidir.']
const SOAK = ['soakCloth', {}, 'Imbibe un chiffon', 'Un peu d’alcool isopropylique sur un chiffon qui ne peluche pas. Il doit être humide, pas trempé.']
const COVER = ['headOpen', {}, 'Ouvre la tête', 'Tire doucement le capot avant vers toi. Un câble le relie à la tête : ne force pas dessus.']
const TUBE_CHECK = ['tubeCheck', {}, 'Cherche l’usure', 'Regarde l’extérieur, puis l’intérieur par le bout. Lisse et bien rond : garde-le, l’entretien s’arrête là.']
const TUBE_SWAP = [
  ['tubePull', {}, 'Usé ? Retire-le', 'Appuie sur la bague du raccord et garde-la enfoncée pendant que tu tires le tube.'],
  ['tubePush', {}, 'Mets le neuf', 'Même longueur, bouts coupés bien droit, 2,5 mm à l’intérieur et 4 mm à l’extérieur. Enfonce-le jusqu’au fond.'],
]

export const GUIDES = {
  plate: {
    needs: ['Eau chaude', 'Liquide vaisselle', 'Éponge', 'Essuie-tout'],
    steps: [
      ['plateOut', {}, 'Retire le plateau', 'Attends qu’il soit froid, puis décolle-le en le tenant par les bords.'],
      ['plateWash', {}, 'Lave-le', 'Frotte toute la surface à l’eau chaude avec du liquide vaisselle, pour enlever le gras et les restes.'],
      ['plateDry', {}, 'Rince et sèche', 'Rince bien, sèche avec un essuie-tout, puis repose-le sans toucher la surface.'],
    ],
    warning: 'Évite l’alcool sur un plateau texturé : il étale le gras au lieu de l’enlever.',
    source: 'filament-acc/acc/pei-plate-clean-guide',
  },
  fans: {
    needs: ['Bombe d’air sec'],
    steps: [
      OFF,
      ['machine', { hi: 'fan' }, 'Repère les ventilateurs', 'Ceux de la tête d’impression, et le grand ventilateur sur le côté du caisson.'],
      ['fanBlow', {}, 'Souffle la poussière', 'Bloque les pales pour qu’elles ne tournent pas, puis souffle par petits coups.'],
    ],
    source: 'p1/maintenance/p1p-maintenance',
  },
  carbon_rods: {
    needs: ['Alcool isopropylique', 'Chiffon sans peluches'],
    steps: [
      OFF,
      ['machine', { hi: 'x' }, 'Repère les tiges noires', 'Ce sont les deux barres sur lesquelles la tête glisse de gauche à droite.'],
      SOAK,
      ['rodsWipe', {}, 'Frotte sur toute la longueur', 'Déplace la tête à la main pour nettoyer partout. Recommence jusqu’à ce que le chiffon reste propre.'],
      ['headSlide', {}, 'Fais glisser la tête', 'Une fois les tiges sèches, passe la tête d’un bout à l’autre, à la main.'],
    ],
    warning: 'Jamais de graisse ni d’huile sur ces tiges.',
    source: 'general/carbon-rods-clearance',
  },
  rods: {
    needs: ['Alcool isopropylique', 'Chiffon sans peluches'],
    steps: [
      OFF,
      ['machine', { hi: 'yz' }, 'Repère les tiges en acier', 'Celles des côtés, en haut du caisson (axe Y), et les barres lisses verticales (axe Z).'],
      SOAK,
      ['rodsWipe', { steel: true }, 'Essuie-les', 'Passe le chiffon sur toute la longueur pour enlever poussière et débris.'],
    ],
    warning: 'Pas d’alcool sur les roulements, les pièces qui coulissent sur les tiges.',
    source: 'p1/maintenance/p1p-maintenance',
  },
  extruder: {
    needs: ['Bombe d’air sec'],
    steps: [
      OFF, COVER,
      ['gearBlow', {}, 'Nettoie l’engrenage jaune', 'Souffle la poussière de filament par petits coups.'],
      ['headOpen', { close: true }, 'Referme', 'Remets le capot en place sans pincer le câble.'],
    ],
    warning: 'S’il est encrassé en profondeur, il faut démonter l’extrudeur : suis le guide officiel.',
    source: 'p1/maintenance/extruder-cleaning-guide',
  },
  cutter: {
    needs: ['Clé six pans (si tu changes la lame)', 'Lame neuve (si besoin)'],
    steps: [
      ['power', {}, 'Décharge et éteins', 'Décharge le filament, puis éteins et débranche l’imprimante.'],
      COVER,
      ['bladeCheck', {}, 'Regarde la lame', 'Si le bord est net, garde-la : referme le capot, c’est fini.'],
      ['bladeSwap', {}, 'Émoussée ? Change-la', 'Garde la lame appuyée pendant que tu dévisses complètement, avec le bout plat de la clé. Mets la neuve et revisse.'],
    ],
    warning: 'Sans garder la lame appuyée, tu risques d’abîmer le plastique de l’extrudeur.',
    source: 'x1/maintenance/replace-cutter',
  },
  lead_screws: {
    needs: ['Graisse pour vis (Bambu Lab ou lithium blanche)', 'Chiffon sans peluches'],
    steps: [
      ['machine', { hi: 'screws' }, 'Repère les trois vis', 'Ce sont les grandes tiges filetées verticales qui font monter le plateau.'],
      ['screwWipe', {}, 'Essuie-les', 'Imprimante éteinte, enlève l’ancienne graisse et la poussière.'],
      ['screwGrease', {}, 'Graisse', 'Rallume et lance le retour à l’origine (Home). Mets ensuite une fine couche de graisse sur chaque vis.'],
      ['bedMove', {}, 'Répartis', 'Descends le plateau, remets une fine couche, puis fais-le monter et descendre plusieurs fois depuis l’écran.'],
      ['screwNut', {}, 'Enlève le surplus', 'Essuie la graisse qui s’accumule près des écrous. Garde les mains loin du plateau quand il bouge.'],
    ],
    source: 'p1/maintenance/p1p-maintenance',
  },
  rust: {
    needs: ['Huile légère (type Super Lube 52004)', 'Chiffon sans peluches'],
    steps: [
      OFF,
      ['machine', { hi: 'yz' }, 'Repère les tiges en acier', 'Celles des côtés, en haut du caisson (axe Y), et les barres lisses verticales (axe Z). Nettoie-les d’abord.'],
      ['oilCloth', {}, 'Mets un peu d’huile', 'Quelques gouttes sur un chiffon propre suffisent.'],
      ['rodsWipe', { steel: true }, 'Étale une couche fine', 'Passe le chiffon partout. Le métal doit briller, sans goutte.'],
    ],
    warning: 'Pas d’huile sur les tiges noires de la tête, ni sur les courroies.',
    source: 'p1/maintenance/p1p-maintenance',
  },
  ptfe: {
    needs: ['Tube PTFE neuf (si besoin)'],
    steps: [
      OFF,
      ['machine', { hi: 'tube' }, 'Repère le tube', 'Il amène le filament de l’AMS jusqu’à la tête d’impression.'],
      TUBE_CHECK, ...TUBE_SWAP,
    ],
    source: 'p1/maintenance/p1p-maintenance',
  },
  filter: {
    needs: ['Filtre à charbon neuf'],
    steps: [
      OFF,
      ['filterDoor', {}, 'Ouvre le logement', 'Il est à l’intérieur du caisson, vers l’arrière. Fais glisser le couvercle vers la gauche, puis tire la languette.'],
      ['filterSwap', {}, 'Change le filtre', 'Sors l’ancien en le bougeant doucement, puis enfonce le neuf jusqu’au bout.'],
      ['filterDoor', { close: true }, 'Referme', 'Engage d’abord les pattes de gauche, puis pousse jusqu’au clic. Le couvercle doit être bien à plat.'],
    ],
    warning: 'Un filtre à charbon ne se lave pas.',
    source: 'x1/maintenance/replace-carbon-filter',
  },
  ams_dry: {
    needs: ['Dessiccant neuf (si besoin)'],
    steps: [
      ['amsOpen', {}, 'Ouvre l’AMS', 'Soulève le couvercle et sors les bobines pour voir les sachets.'],
      ['beads', {}, 'Regarde la couleur', 'Encore jaune : referme, c’est fini. Violet : le sachet a pris l’humidité.'],
      ['bagBack', {}, 'Sèche ou remplace', 'Sèche les sachets saturés en suivant leur notice, ou mets-en des neufs sans leur emballage plastique.'],
    ],
    warning: 'Referme vite le couvercle : le dessiccant se charge aussi à l’air libre.',
    source: 'ams-2-pro/maintenance/basic-maintenance',
  },
  ams_ptfe: {
    needs: ['Tubes PTFE neufs (si besoin)'],
    steps: [
      OFF,
      ['machine', { hi: 'ams' }, 'Repère les tubes', 'Ceux de l’intérieur de l’AMS, et celui qui sort à l’arrière.'],
      TUBE_CHECK, ...TUBE_SWAP,
    ],
    warning: 'Pour atteindre les tubes de l’intérieur, suis le guide officiel et ne pince aucun câble.',
    source: 'ams-2-pro/maintenance/replace-the-ptfe-tube',
  },
}
for (const g of Object.values(GUIDES)) g.source = WIKI + g.source
