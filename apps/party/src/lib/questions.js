// « Qui pourrait… » : la fin de phrase s'affiche sous le titre.
export const QUI_POURRAIT = [
  'oublier son propre anniversaire ?',
  'se perdre dans sa propre ville ?',
  'finir la soirée en dansant sur la table ?',
  'devenir célèbre du jour au lendemain ?',
  'survivre seul·e sur une île déserte ?',
  'rater son avion pour un café ?',
  'envoyer un message au mauvais groupe ?',
  'adopter dix chats ?',
  'gagner à un jeu télé ?',
  'pleurer devant un dessin animé ?',
  "s'endormir en premier ce soir ?",
  'manger la dernière part sans demander ?',
  'partir vivre à l’autre bout du monde sur un coup de tête ?',
  'connaître toutes les paroles d’une chanson des années 80 ?',
  'se faire passer pour quelqu’un d’autre au téléphone ?',
  'arriver en retard à son propre mariage ?',
  'garder un secret toute sa vie ?',
  'cuisiner un plat immangeable avec fierté ?',
  'devenir président·e ?',
  'tomber amoureux·se en vacances ?',
  'dépenser tout son salaire en un week-end ?',
  'rire au mauvais moment ?',
  'parler à ses plantes ?',
  'faire un karaoké sans aucune honte ?',
  'oublier où il·elle a garé sa voiture ?',
  'avoir le plus d’onglets ouverts sur son téléphone ?',
  'faire la fête jusqu’au lever du soleil ?',
  'écrire un livre ?',
  'se lancer dans un marathon sans entraînement ?',
  'appeler sa mère pour lui demander une recette ce soir ?',
]

export const VERITES = [
  'Quel est ton plus gros mensonge à quelqu’un ici ?',
  'Quelle est la chose la plus gênante dans ton historique de recherche ?',
  'Qui ici appellerais-tu en premier en cas de problème ?',
  'Quel est ton pire souvenir de soirée ?',
  'Quelle habitude cachée personne ne connaît ?',
  'Ton pire rencard ?',
  'Qu’est-ce que tu n’as jamais osé avouer à tes parents ?',
  'Quelle est la dernière chose qui t’a fait pleurer ?',
  'Si tu pouvais changer une chose de ton passé ?',
  'Quel est ton talent le plus inutile ?',
  'Ta pire honte à l’école ?',
  'Qui ici te connaît le mieux, selon toi ?',
  'Le dernier message que tu as supprimé avant de l’envoyer ?',
  'Ton plus gros coup de cœur de célébrité ?',
  'Qu’as-tu déjà fait de plus fou pour quelqu’un ?',
]

export const ACTIONS = [
  'Imite quelqu’un de la soirée jusqu’à ce qu’on devine qui.',
  'Chante le refrain de la dernière chanson que tu as écoutée.',
  'Fais 10 pompes (ou 10 squats, au choix).',
  'Parle avec un accent pendant les 3 prochains tours.',
  'Laisse la personne à ta gauche poster une story sur ton compte.',
  'Danse 30 secondes sans musique.',
  'Raconte une blague. Si personne ne rit, tu bois un verre d’eau.',
  'Fais un compliment sincère à chaque personne présente.',
  'Mime ton film préféré, les autres doivent deviner.',
  'Montre la dernière photo de ta galerie.',
  'Appelle quelqu’un et chante-lui joyeux anniversaire.',
  'Fais le tour de la pièce en marchant comme un pingouin.',
  'Échange un vêtement avec la personne à ta droite jusqu’au prochain tour.',
  'Garde un glaçon dans ta main jusqu’à ce qu’il fonde.',
  'Invente un slogan pour la soirée et crie-le.',
]

export function pick(list, exclude = []) {
  const pool = list.filter(q => !exclude.includes(q))
  const from = pool.length ? pool : list
  return from[Math.floor(Math.random() * from.length)]
}
