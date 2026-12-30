# Children's Fruit : site Next.js

Vidéos, séries, statistiques et directs viennent de l'API YouTube (chaîne @CFRUIT24),
actualisés toutes les 10 minutes au plus. Les articles sont dans `src/content/blog/`.

## En local

    npm install
    copy .env.example .env.local   (puis renseigner YOUTUBE_API_KEY)
    npm run dev

## Sur Vercel

- Root Directory : `web`
- Variable d'environnement : `YOUTUBE_API_KEY` (de type Secret), limitée à YouTube Data API v3

## Gérer la Web TV

L'outil de gestion est **YouTube Studio**. Le site se met à jour seul, en 10 minutes environ.

| Pour… | Dans YouTube Studio |
|---|---|
| Ajouter, modifier ou retirer une vidéo | Vidéo publique / privée, titre, description, miniature |
| Créer une série | Créer une playlist publique : son nom devient la série |
| Ordonner les épisodes | Ordre de la playlist |
| Choisir la bannière et « À la une » | Playlist publique nommée `À la une` : la première vidéo est la bannière |
| Ranger dans une catégorie | Playlist publique nommée `Films`, `Enseignements`, `Enfants`, `Jeunesse` ou `Famille` |

Une vidéo dont le titre contient « spot », « teaser », « trailer » ou « bande-annonce » n'est pas comptée comme épisode.

Tant que ces playlists n'existent pas, `src/content/webtv.json` donne la sélection de départ :
`featured` (bannière puis « À la une »), `sections` (ordre des sections), `categories` (identifiants des vidéos)
et `playlists` (règles pour les playlists existantes). Les catégories du fichier s'ajoutent à celles de YouTube.

Favoris, historique, reprise de lecture et séries suivies sont enregistrés dans le navigateur du visiteur
(`src/lib/library.ts`), sans compte et sans envoi au site.

## Gérer le blog

Un article = un dossier dans `src/content/blog/`. Le nom du dossier devient l'adresse : `mon-article` donne `/blog/mon-article`.
Il contient `fr.md`, et si besoin `en.md` (version anglaise : `title` et `excerpt` suffisent dans l'en-tête).
Tout se fait depuis le site GitHub (« Add file » ou le crayon) : la mise en ligne est automatique une fois le projet relié à Vercel.

    ---
    title: Titre de l'article
    subtitle: Sous-titre (facultatif)
    excerpt: Résumé en deux phrases, affiché sur la carte.
    status: brouillon
    date: 2027-01-15
    updated: 2027-02-01
    image: /blog/ma-photo.webp
    imageAlt: Description de la photo
    author: Nom de l'auteur (sinon : Children's Fruit)
    categories: actualites, temoignages
    tags: prière, jeunesse
    featured: oui
    seoTitle: Titre pour Google (facultatif)
    seoDescription: Description pour Google (facultatif)
    ---

    ## Un intertitre

    Un paragraphe avec du **gras** et un [lien](https://exemple.org).

    > [!VERSET]
    > « Car Dieu a tant aimé le monde… » Jean 3:16

    > [!INFO]
    > Un encadré.

    https://www.youtube.com/watch?v=7PW4jCGrWfI

- `title`, `excerpt`, `date` et `image` sont obligatoires. Les photos vont dans `public/blog/`.
- `status: publié` met en ligne ; `status: brouillon` retire. Une `date` future programme la publication.
- Brouillons et articles programmés se relisent avec `npm run dev` ou sur un aperçu Vercel.
  Attention : le dépôt GitHub est public, un brouillon y est donc lisible.
- Catégories possibles : voir `src/lib/blog-categories.ts`. Une catégorie sans article reste masquée.
- Une erreur dans l'en-tête bloque la mise en ligne avec un message clair : l'ancienne version reste en place.

## Gérer l'accueil et les pages de présentation

Quatre fichiers dans `src/content/`, à modifier sur GitHub comme les articles. Gardez toutes les lignes d'un bloc, même vides (`""`).

| Fichier | Contenu |
|---|---|
| `accueil.json` | `hero` : titre, texte, photo, boutons et `video` (facultative, muette : un fichier `.mp4` placé dans `public/accueil/`). `statistics` : vos chiffres vérifiés, par exemple `{ "value": 120, "label": "enfants accompagnés" }`. `youtubeStatistics` : `false` masque les chiffres YouTube. `stories` : les trois récits. `gallery` : les six photos du pied de page |
| `programmes.json` | Les programmes. `image` : une photo de `public/`. Ou laissez `image` vide et donnez dans `video` l'identifiant d'une vidéo de la chaîne : sa miniature est utilisée |
| `equipe.json` | Les membres : `name`, `role`, `photo`, `bio`, `links` (`[{ "label": "Facebook", "href": "https://…" }]`). Liste vide `[]` : la section disparaît |
| `evenements.json` | Les événements. `start` et `end` : `2027-01-15T14:30` ou `2027-01-15`. Un événement terminé passe seul dans « Déjà passés ». Sans `link`, le bouton « Participer » ouvre WhatsApp |

- Les directs programmés sur YouTube s'ajoutent seuls aux événements.
- La vidéo mise en avant est la première de « À la une » (voir « Gérer la Web TV »).
- Les derniers articles publiés apparaissent seuls sur l'accueil et dans le pied de page.
- S'il n'y a aucun chiffre, la section des chiffres disparaît.

## Dons, espace partenaire et comptabilité

| Adresse | Pour qui |
|---|---|
| `/don` | Le public : annoncer un don. Chaque don a ensuite une page de suivi secrète, `/don/suivi/…` |
| `/decharge` | Le public : vérifier une décharge, sans voir le nom du donateur |
| `/connexion`, `/espace` | Les bénévoles et les partenaires : missions, vidéos, rapports, dons, décharges, profil |
| `/gestion` | L'équipe : dons, comptes, rapports, réglages |

### Mise en route

1. Remplir les variables décrites dans `.env.example`. Sur un PC, la base est créée seule dans `.data/`. En ligne, il faut une base PostgreSQL (`DATABASE_URL`).
2. En ligne, avant chaque nouvelle version : `npm run db:migrate`, avec `DATABASE_URL` de la base visée. Le script n'applique que les fichiers de `src/db/migrations` qui manquent. Ne modifiez jamais un fichier déjà appliqué : ajoutez-en un nouveau.
3. Ouvrir `/installation`, donner le code `SETUP_TOKEN` et créer le super administrateur. La page se ferme ensuite.
4. Dans Paramètres : informations de l'organisation, signataire, signature et cachet. Sans eux, aucun PDF de décharge n'est créé.
5. Dans Moyens de paiement : contrôler chaque numéro, écrire le nom du bénéficiaire, puis activer. Les numéros de l'ancien site sont inactifs au départ.
6. Dans Trésorerie : saisir les soldes d'ouverture.

### Base chez Supabase

- `DATABASE_URL` : l'adresse « Shared pooler » (port 6543), avec le mot de passe de la base. Ses caractères spéciaux doivent être encodés (`@` devient `%40`, `#` devient `%23`).
- La connexion est chiffrée et le serveur vérifié. `npm run db:migrate` passe seul par le port 5432.
- `npm run db:migrate` ferme aussi les tables à l'API web de Supabase, que le site n'utilise pas. À lancer avant la première mise en ligne, puis à chaque version.
- Les comptes, codes, mots de passe et double authentification sont ceux du site, enregistrés dans cette base. « Supabase Auth » n'est pas utilisé.
- Une base en ligne démarre vide : les comptes et dons d'essai du PC n'y sont pas copiés.

### Parcours d'un don

Intention → preuve envoyée → vérification par une personne autorisée → écriture comptable, décharge et message, en une seule opération.
Une intention n'est jamais comptée comme une recette. Une preuve refusée peut être remplacée. Un don vérifié par erreur s'annule par une contre-écriture : rien n'est effacé.

### Rôles

| Rôle | Droits |
|---|---|
| Super administrateur | Valide en dernier les opérations comptables. Tout le reste, dont l'équipe, les réglages et la réouverture d'un mois |
| Président | Confirme les opérations comptables. Lit les comptes, les rapports et l'historique |
| Responsable comptable | Soumet les opérations comptables. Dons, vérification, paiement des dépenses validées, moyens de paiement |
| Responsable des dons | Suivi des dons. Vérification seulement si la case est cochée pour cette personne |
| Comptable | Prépare les opérations comptables et les rapports, sans les coordonnées des donateurs |
| Responsable des bénévoles | Missions : créer, suivre, valider |
| Partenaire | Vidéos, missions, rapports publiés et ses propres dons |
| Bénévole | Vidéos et missions |

### Trois signatures pour la comptabilité

Le comptable prépare → le responsable comptable soumet → le Président confirme → le super administrateur valide. Rien n'entre dans les comptes et rien n'est publié avant la dernière signature (`/gestion/validations`).

- Concerné : recettes, dépenses, soldes d'ouverture, transferts, rapprochements, écritures manuelles, annulations, clôture et réouverture d'un mois, plan comptable, projets et fonds, moyens de paiement affichés, publication des rapports.
- Trois personnes différentes, chacune avec son rôle. La base refuse une signature dans le désordre, une double signature, et toute écriture sans demande validée (`007_trois_signatures.sql`).
- Le contenu d'une demande ne change plus. En cas d'erreur, elle est refusée avec un motif, puis refaite.
- Exception : un don est vérifié avec sa preuve par une personne autorisée, comme avant.
- Il faut donc un compte actif pour chacun des trois rôles, sinon les opérations restent en attente.

### Bénévoles et partenaires

- Chacun crée son compte sur `/connexion/creer-un-compte`. Son espace s'ouvre quand son e-mail est confirmé (code à 6 chiffres), puis quand l'équipe l'a validé dans « Membres et accès » (`/gestion/acces`).
- La même page règle ce que voit chaque groupe (vidéos, missions, rapport d'activité, rapport financier), avec des exceptions par personne. L'effet est immédiat.
- Mission : brouillon → publiée → engagement avec une date promise, au plus tard à la date limite → terminée avec un compte rendu → validée ou à compléter. Les retards sont signalés dans la gestion et dans l'espace du membre. Les rappels s'envoient à la main.
- Rapports (`/gestion/publications`) : les chiffres sont figés à la préparation, relus, puis publiés. Un rapport publié ne se modifie pas : on le retire et on en prépare un autre.

### Commentaires des vidéos

Tout le monde les lit. Pour écrire, il faut un compte, avec un e-mail confirmé dès que les e-mails sont configurés ; la validation par l'équipe n'est pas nécessaire. Seuls le prénom et l'initiale sont publics. Les liens sont refusés. L'équipe masque ou remet un commentaire dans `/gestion/commentaires` (super administrateur et responsable des bénévoles).

### Connexion

- Double authentification : chacun l'active dans « Mon profil », avec une application comme Google Authenticator. Huit codes de secours sont donnés une seule fois. Si tout est perdu, un super administrateur peut la retirer dans « Équipe ».

### Règles tenues par la base

Débit = crédit ; écritures, historique et fichiers non modifiables ; une opération ne s'écrit qu'une fois ; un mois clôturé ne reçoit plus d'écriture ; un compte d'argent n'accepte que sa devise. Les devises ne sont jamais additionnées. `npm test` contrôle ces règles.

### Newsletter

Le formulaire de l'accueil et du blog enregistre l'adresse, puis envoie un message de confirmation et de remerciement avec un lien de désinscription. Le super administrateur voit, cherche, télécharge et supprime les adresses dans `/gestion/newsletter`. Tant que les e-mails ne sont pas configurés, les adresses sont gardées et le message reste en attente : un bouton l'envoie ensuite. Le site n'envoie pas les lettres elles-mêmes.

### E-mails

Avec `SMTP_URL` et `MAIL_FROM`, les messages partent par e-mail. Sans eux, ils restent dans le site et la gestion indique « Non envoyé ».

### Sauvegarde

- En ligne : activer les sauvegardes automatiques de l'hébergeur de la base, et garder chaque semaine une copie ailleurs :
  `pg_dump --format=custom --file=childrensfruit.dump "$DATABASE_URL"`. Les preuves, factures et décharges sont dans la base, donc dans la copie.
- Restaurer, toujours dans une base vide d'abord : `pg_restore --no-owner --dbname="$NOUVELLE_BASE" childrensfruit.dump`. Contrôler la balance dans Rapports avant de basculer.
- Sur un PC : arrêter le site, puis copier le dossier `.data/`.
- La copie JSON des Paramètres sert à lire les données. Elle ne remplace pas une sauvegarde complète.
- Ces fichiers contiennent des données personnelles : jamais dans le dépôt GitHub.
