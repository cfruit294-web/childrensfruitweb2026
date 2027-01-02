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

Le plus simple est le tableau de bord : voir « Articles, posts et vidéos ». Un article géré là-bas passe avant le fichier de même adresse. Les fichiers restent possibles :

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

Cinq fichiers dans `src/content/`, à modifier sur GitHub comme les articles. Gardez toutes les lignes d'un bloc, même vides (`""`).

| Fichier | Contenu |
|---|---|
| `accueil.json` | `hero` : titre, texte, photo, boutons et `video` (facultative, muette : un fichier `.mp4` placé dans `public/accueil/`). `statistics` : vos chiffres vérifiés, par exemple `{ "value": 120, "label": "enfants accompagnés" }`. `youtubeStatistics` : `false` masque les chiffres YouTube. `stories` : les trois récits. `gallery` : les six photos du pied de page |
| `programmes.json` | Les programmes. `image` : une photo de `public/`. Ou laissez `image` vide et donnez dans `video` l'identifiant d'une vidéo de la chaîne : sa miniature est utilisée |
| `equipe.json` | Les membres : `name`, `role`, `photo`, `bio`, `links` (`[{ "label": "Facebook", "href": "https://…" }]`). Liste vide `[]` : la section disparaît |
| `fondateur.json` | La page `/a-propos/rancy-kaizer`, en français (`fr`) et en anglais (`en`). `bookCover` : la couverture officielle du livre, par exemple `/equipe/livre.webp`. `cstvUrl` : l'adresse officielle de CSTV26. Tant qu'ils sont vides, l'image et le bouton restent masqués |
| `evenements.json` | Les événements. `start` et `end` : `2027-01-15T14:30` ou `2027-01-15`. Un événement terminé passe seul dans « Déjà passés ». Sans `link`, le bouton « Participer » ouvre WhatsApp |

- La page « À propos » : l'histoire, les pays (`COUNTRIES`), la vision, la mission et les questions fréquentes sont dans `src/lib/about.ts`, repris par la page, les données structurées (`AboutPage`, `NGO`, `FAQPage`) et `/llms.txt`. Ce qui n'existe pas encore (école, studio, soins) s'écrit comme un but. Après une mise en ligne : `node scripts/indexnow.mjs`.
- Les directs programmés sur YouTube s'ajoutent seuls aux événements.
- La vidéo mise en avant est la première de « À la une » (voir « Gérer la Web TV »).
- Les derniers articles publiés apparaissent seuls sur l'accueil et dans le pied de page.
- S'il n'y a aucun chiffre, la section des chiffres disparaît.

## Site en anglais

- Une seule page pour les deux langues, dans `src/app/[lang]/`. Le français garde ses adresses (`/blog`), l'anglais est sous `/en` (`/en/blog`). « Formations » s'appelle « Classroom » : `/en/classroom`. Les réécritures et les anciennes adresses sont dans `next.config.ts`. La gestion est en français seulement.
- Texte d'une page : `const say = await getSay()` (serveur) ou `useSay()` (navigateur), puis `say("Bonjour", "Hello")`. Dates et montants : passer `lang`.
- Liens : écrire l'adresse française avec `@/components/link` ; elle devient anglaise toute seule. Redirection d'une page : `go("/espace")`.
- Contenus de `src/content` : le champ `titleEn` remplace `title` en anglais. Vide, le français s'affiche.
- Message d'une opération (erreur, réussite) : l'écrire en français, puis ajouter sa traduction dans `src/lib/learn-text.ts`. `tests/langue.test.mjs` signale un oubli.
- Notifications et e-mails : `notifyMember(run, user, (say) => ({ title: say("…", "…") }))`. La langue est celle de la dernière visite de la personne dans son espace, ou celle de la page du don (`023_langue.sql`). L'équipe reçoit du français.
- Restent en français : la gestion, les décharges en PDF, les rapports, et ce que l'équipe écrit (missions, moyens de paiement, titres des vidéos YouTube).

## Dons, espace partenaire et comptabilité

| Adresse | Pour qui |
|---|---|
| `/don` | Le public : annoncer un don. Chaque don a ensuite une page de suivi secrète, `/don/suivi/…` |
| `/decharge` | Le public : vérifier une décharge, sans voir le nom du donateur |
| `/gestion/connexion` | L'équipe seulement : la connexion à l'administration, sans le menu du site (`src/app/(acces)`). Un membre y est refusé |
| `/connexion`, `/espace` | Les bénévoles et les partenaires : missions, vidéos, rapports, dons, décharges, profil |
| `/gestion` | L'équipe : dons, comptes, rapports, réglages |

### Tableau de bord

- `/gestion` : chiffres de la période choisie, graphique, dons récents, activité, projets. Tout vient de la base ; une devise n'est jamais additionnée à une autre. Une intention de don n'est jamais comptée comme reçue.
- Le menu, la recherche, l'activité et les chiffres dépendent du rôle, et chaque page revérifie le droit sur le serveur. Pour ajouter une page : `MENU` dans `src/app/gestion/layout.tsx`, et `requirePermission` dans la page.
- Les calculs sont dans `src/lib/stats.ts`, les périodes dans `src/lib/period.ts`, les styles dans `src/app/gestion/admin.css` (thèmes clair et sombre).

### Articles, posts et vidéos

- `/gestion/contenus` : écrire un article ou un post (nouvelle courte), avec photos, vidéos YouTube, date de parution et version anglaise. Les deux articles livrés avec le site s'y modifient aussi.
- `/gestion/contenus?type=videos` : changer le titre, le résumé ou les catégories d'une vidéo, la mettre à la une, la retirer du site, ou en ajouter une par son lien YouTube. Le fichier vidéo lui-même reste sur YouTube.
- Deux comptes suffisent : une personne propose, une autre donne son accord. Droit `content.write` : rédacteur, responsable des bénévoles, Vice-président et super administrateur. Le super administrateur peut passer à un seul compte (« Règle de publication »). Les trois signatures ne concernent que la comptabilité.
- Une modification ne change pas la version en ligne avant l'accord. Retirer est immédiat et réversible.
- Le HTML est refusé dans les textes. Une photo est réduite, sans ses données de lieu, et n'est publique que si son contenu est en ligne (`/media/…`).
- Les événements, l'équipe, les programmes et l'accueil restent dans les fichiers de `src/content/`.

### Exercices, bilan et Excel

- `/gestion/exercices` : le responsable comptable ou le super administrateur définit l'exercice (1 à 18 mois entiers). Les rapports s'affichent alors par exercice ; sans exercice défini, ils suivent l'année civile.
- Pour chaque exercice : bilan, balance annuelle, compte de résultat, grand livre, et un dossier annuel en Excel ou en PDF.
- « Fichier de travail » : on ajoute ou on corrige des écritures dans Excel, puis on importe le fichier. Il est contrôlé en entier ; une erreur bloque tout et donne la ligne. Rien n'entre dans les comptes avant les trois signatures, puis le bilan et les rapports suivent seuls.
- Une correction crée une contre-écriture et une nouvelle écriture. Une ligne effacée dans Excel n'efface rien sur le site. Le même fichier importé deux fois ne compte qu'une fois. Dons vérifiés et dépenses payées se corrigent depuis leur fiche.
- La clôture demande les trois signatures et ferme tous les mois de l'exercice. Le résultat est reporté seul dans le bilan suivant.
- `/gestion/systeme` dit ce qui est réglé ou à régler, sans afficher de clé.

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

Intention → preuve envoyée → vérification par une personne autorisée → trois signatures → écriture comptable, décharge et message, en une seule opération.
Une intention n'est jamais comptée comme une recette. Une preuve refusée peut être remplacée. Un don vérifié par erreur s'annule, avec trois signatures, par une contre-écriture : rien n'est effacé.

### Rôles

| Rôle | Droits |
|---|---|
| Super administrateur | Tout, sauf les signatures (voir « Fonctions institutionnelles »), dont l'équipe, les réglages et la réouverture d'un mois |
| Vice-président | Lit les dons, les comptes, les rapports et l'historique |
| Responsable comptable | Prépare les opérations comptables. Dons, vérification, paiement des dépenses validées, moyens de paiement |
| Responsable des dons | Suivi des dons. Vérification seulement si la case est cochée pour cette personne |
| Comptable | Prépare les opérations comptables et les rapports, sans les coordonnées des donateurs |
| Responsable des bénévoles | Missions : créer, suivre, valider. Commentaires, articles, posts et vidéos |
| Rédacteur | Articles, posts et vidéos du site. Aucun accès aux dons ni aux comptes |
| Partenaire | Vidéos, missions, rapports publiés et ses propres dons |
| Bénévole | Vidéos et missions |
| Membre de l'équipe | Aucun droit seul : pour une personne qui a seulement une fonction |
| Étudiant | Ses formations. Ne fait pas partie de l'équipe |

### Fonctions institutionnelles

Elles s'ajoutent au rôle d'un membre de l'équipe, dans « Équipe et rôles ». Quitter l'équipe les retire.

| Fonction | Droits |
|---|---|
| Fondateur (une personne) | Troisième signature de la comptabilité. Première validation d'un certificat, révocation, sa signature |
| Vice-président (une personne) | Deuxième signature de la comptabilité. Deuxième validation d'un certificat, révocation |
| Responsable de la comptabilité (une personne) | Première signature de la comptabilité |
| Protection de l'enfance (une personne) | Lecture des certificats, sa signature |
| Administrateur signataire (une personne) | Lecture des certificats, sa signature |
| Responsable des formations | Formations, questions et étudiants |

Il n'y a pas de Président. La deuxième validation revient à la fonction « Vice-président », ou au rôle « Vice-président » (`president` dans le code). Sans cette fonction, le super administrateur ne valide pas.

### Formations

- Tables et règles : `013_roles_formations.sql`, `014_formations.sql`, `015_certificats.sql`. Contrôlées par `tests/formations.test.mjs`. Suite des étapes : voir `DOCUMENTATION/LMS_ARCHITECTURE_AUDIT.md`.
- Gestion : `/gestion/formations`, pour le super administrateur et le « Responsable des formations ». Code : `src/lib/courses.ts`, tests : `tests/gestion-formations.test.mjs`.
- Une version publiée ne change plus. « Modifier dans une nouvelle version » reprend tout le contenu avec les mêmes clés, pour suivre un étudiant d'une version à l'autre.
- Côté public : `/formations` (bibliothèque), `/formations/[slug]` (présentation, inscription), `/formations/[slug]/[lecon]` (salle de cours), `/espace/formations`, `/accord-parental/[lien]`. Code : `src/lib/learning.ts`, tests : `tests/apprendre.test.mjs`.
- Avancement : `/api/formations/progression`. Le serveur ne compte jamais plus que le temps réellement écoulé, et la base verrouille les chapitres.
- L'accord parental part par e-mail : sans réglage des e-mails, un mineur ne peut pas s'inscrire, et l'équipe confirme les adresses des étudiants dans « Membres et accès », état « Étudiants ».
- Questionnaires : un par chapitre, écrits dans `/gestion/formations/[id]/questionnaires/[quiz]`, passés dans `/formations/[slug]/questionnaire/[quiz]`. Code : `src/lib/quizzes.ts` (équipe) et `src/lib/attempts.ts` (étudiant), tests : `tests/questionnaires.test.mjs`.
- Les bonnes réponses ne partent au navigateur qu'après la réussite. La note se calcule sur le serveur. Tous les essais restent enregistrés.
- Une question proposée par une IA porte sa source et reste « À valider » : la formation ne se publie pas avant sa validation par une personne. Une question déjà publiée ne change plus (`016_questions_publiees.sql`) : la modifier crée une copie dans le brouillon.
- Examen final : un par version, écrit au même endroit que les questionnaires. Il s'ouvre quand les leçons et les questionnaires obligatoires sont terminés. Durée, nombre d'essais, attente et tirage se règlent. Tests : `tests/examens.test.mjs`.
- Le temps est tenu par la base (`017_examens.sql`). Après la fin, seules les réponses déjà enregistrées comptent, et `closeLate` rend la copie à l'ouverture suivante de la page de l'étudiant ou des résultats.
- Questions ouvertes et cas pratiques : dans un examen seulement, corrigés par une personne dans `/gestion/formations/[id]/resultats`. Personne ne corrige sa propre copie. L'équipe peut y accorder un essai de plus, avec une raison.
- Langue du contenu : français ou anglais, réglée sur la version. Les boutons et les messages d'une formation la suivent (`src/lib/learn-text.ts`). Un nouveau message pour l'étudiant s'y ajoute : `tests/etudiants.test.mjs` le vérifie. Sur le site anglais, tout est en anglais, même autour d'une formation en français.
- Espace étudiant : `/espace/formations` (progression) et `/espace/formations/resultats`. Équipe : chiffres dans `/gestion/formations`, fiches et résultats dans `/gestion/formations/etudiants`, exports Excel et CSV par `/gestion/formations/export`, notés dans l'historique. Code : `src/lib/students.ts`.
- Certificats : `/espace/certificats` (nom officiel, téléchargement), `/gestion/certificats` (dossiers, décisions, révocation), `/gestion/certificats/signatures`, `/gestion/certificats/modele`, `/certificat` (vérification publique), `/certificat/[id]` (certificat affiché en PDF). Code : `src/lib/certificates.ts` (règles) et `src/lib/certificate-pdf.ts` (PDF et délivrance), tests : `tests/certificats.test.mjs`.
- `/en/classroom` : version anglaise de `/formations`. Elle montre les formations en anglais, avec un lien vers les formations en français. Âge minimum : 10 ans (`022_age_minimum.sql` et `MIN_AGE`).
- Le dossier se crée seul quand une formation « avec certificat » est réussie et que l'étudiant a confirmé son nom. Fondateur, puis Vice-président : le certificat est alors délivré avec un numéro qui ne ressert jamais. Sans les trois signatures autorisées, il reste « approuvé ».
- Certificat ou non : une case par formation, dans « Présentation ». Sans elle, la progression est la même et aucun dossier n'est créé. Une version publiée ne change plus : le choix passe par une nouvelle version.
- Numéro de vérification (`021_numero_de_verification.sql`) : 16 caractères tirés au hasard par la base, imprimés sur le document. Saisi sur `/certificat`, il affiche le certificat en PDF. Le numéro du registre (`CF-CERT-…`) se suit, donc se devine : il ne montre ni le nom ni le PDF. Un certificat révoqué ne s'affiche plus.
- Chaque signataire ajoute lui-même son image. Personne d'autre ne la voit avant qu'elle soit sur un certificat.
- Le code QR contient l'adresse du site au moment de la délivrance (`SITE_URL`) : **relier `childrensfruit.org` avant de délivrer le premier vrai certificat**.
- Vidéos MP4 et PDF : ajoutés depuis la leçon, gardés chez Cloudflare R2 (voir « Fichiers des formations »). Code : `src/lib/storage.ts` (signature et envoi), `src/lib/media.ts` (règles), `src/components/formations/lesson-pdf.tsx` et `lesson-video.tsx` (lecteurs), tests : `tests/fichiers.test.mjs`.
- **Lancer `npm run db:migrate` avant de mettre cette version en ligne** : la connexion lit la table `user_functions`.
- Une version publiée d'un cours ne change plus : on crée la version suivante. La progression, les copies, les notes et les certificats ne s'effacent pas.
- La base tire les questions, tient le temps et calcule la note. Elle refuse un chapitre verrouillé, une inscription d'un mineur sans accord parental, et un certificat sans le Fondateur puis le Vice-président.

### Répartition et vérification des questions

- `/gestion/formations/[id]/repartition` : ordre, points, difficulté et place des questions. Code : `saveShare` dans `src/lib/quizzes.ts`.
- Import Excel : `src/lib/question-import.ts` (modèle, lecture, tout ou rien) ; 500 questions au plus par fichier.
- Contrôles automatiques : `src/lib/quiz-check.ts`. Ils signalent, ils ne bloquent rien.
- Tests : `tests/repartition.test.mjs`.

### Fichiers des formations (Cloudflare R2)

R2 garde seulement les vidéos MP4 et les PDF des leçons. Ce n'est pas une copie de la base. Sans ce réglage, les leçons acceptent YouTube et les textes.

1. Sur Cloudflare, ouvrir « R2 » et créer un bucket, par exemple `childrensfruit-formations`. Il reste **privé** : ne pas activer d'adresse publique.
2. Dans les réglages du bucket, « CORS Policy », coller la règle ci-dessous avec les vraies adresses du site :

```json
[{ "AllowedOrigins": ["http://localhost:3107", "https://childrensfruit.org", "https://www.childrensfruit.org"], "AllowedMethods": ["GET", "PUT", "HEAD"], "AllowedHeaders": ["content-type", "range"], "ExposeHeaders": ["ETag", "Accept-Ranges", "Content-Range", "Content-Length"], "MaxAgeSeconds": 3600 }]
```

3. Créer un jeton R2 « Object Read & Write », limité à ce bucket.
4. Remplir `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` et `R2_BUCKET` dans `.env.local`, puis dans Vercel avant de construire le site (l'adresse du stockage entre dans les règles de sécurité à ce moment-là).
5. Dans `/gestion/systeme`, « Essayer le stockage ». Les tailles permises se règlent dans Paramètres.

- Le fichier va directement du navigateur à R2, par morceaux de 10 Mo. Le site contrôle ensuite sa taille et son contenu ; un faux fichier est effacé.
- Lecture : `/api/formations/fichier/[id]` vérifie l'inscription et le chapitre, puis donne une adresse valable 4 heures.
- Une vidéo compte seulement quand la page est visible. Une page de PDF compte après 3 secondes ; le serveur n'accepte pas plus d'une page toutes les 2 secondes.
- Un fichier s'efface de R2 quand plus aucune leçon ne l'utilise.
- `public/pdfjs` vient de `pdfjs-dist` : recopier `cmaps`, `standard_fonts`, `wasm` et `legacy/build/pdf.worker.min.mjs` à chaque mise à jour de ce paquet.
- Essais sans Cloudflare : `node tests/stockage.mjs 3109 .data/fichiers` (les fichiers restent dans ce dossier), avec `R2_ENDPOINT=http://127.0.0.1:3109`, clé `cle`, secret `secret`, bucket `essai`.

### Trois signatures pour la comptabilité

Préparation → la personne « Responsable de la comptabilité » soumet → le Vice-président confirme → le Fondateur valide. Décidé le 31 décembre 2026 : Amelia, Moses, le Fondateur. Rien n'entre dans les comptes et rien n'est publié avant la dernière signature (`/gestion/validations`).

- Concerné : dons vérifiés et leur annulation, recettes, dépenses, soldes d'ouverture, transferts, rapprochements, écritures manuelles, annulations, clôture et réouverture d'un mois, plan comptable, projets et fonds, moyens de paiement affichés, publication des rapports.
- Trois personnes différentes, chacune avec sa **fonction**, donnée dans « Équipe et rôles ». Le rôle ne suffit pas, même super administrateur. La base refuse une signature dans le désordre, une double signature, et toute écriture sans demande validée (`007_trois_signatures.sql`, `009_dons_trois_signatures.sql`, `020_signataires.sql`). Tests : `tests/signatures.test.mjs`.
- Le contenu d'une demande ne change plus. En cas d'erreur, elle est refusée avec un motif, puis refaite.
- Pour un don, la demande part de sa fiche. Pendant les signatures, la preuve et le don ne changent plus. Refuser une preuve ou classer une intention reste immédiat.
- Le lien de mot de passe d'une personne qui signe part seulement à son adresse e-mail : il n'est jamais montré à l'administrateur.
- Il faut donc un compte actif pour chacune des trois fonctions, sinon les opérations restent en attente.

### Bénévoles et partenaires

- Chacun crée son compte sur `/connexion/creer-un-compte`. Son espace s'ouvre quand son e-mail est confirmé (code à 6 chiffres), puis quand l'équipe l'a validé dans « Membres et accès » (`/gestion/acces`).
- Le bouton « Compte » du menu (`ACCOUNT` dans `src/components/header.tsx`) déroule : Se connecter, Créer un compte (étudiant), Devenir bénévole, Devenir partenaire. Il suit « Contact ». Sous 1271 px, il est dans le menu ☰, et un second bouton « Compte » reste visible à côté de la recherche.
- Au plus 30 inscriptions par heure depuis la même connexion internet (`limit("inscription", …)` dans `connexion/actions.ts`) : assez pour un groupe sur le même Wi-Fi, et un frein aux robots.
- La même page règle ce que voit chaque groupe (vidéos, missions, rapport d'activité, rapport financier), avec des exceptions par personne. L'effet est immédiat.
- Mission : brouillon → publiée → engagement avec une date promise, au plus tard à la date limite → terminée avec un compte rendu → validée ou à compléter. Les retards sont signalés dans la gestion et dans l'espace du membre. Les rappels s'envoient à la main.
- Rapports (`/gestion/publications`) : les chiffres sont figés à la préparation, relus, puis publiés. Un rapport publié ne se modifie pas : on le retire et on en prépare un autre.
- « Membres et accès » montre tout le monde, étudiants compris, les comptes à traiter en premier. Filtres : À valider, Validés, Étudiants, E-mail à confirmer. Le tableau de bord compte les inscriptions (`memberCounts`, `src/lib/stats.ts`).
- Tous les e-mails passent par `src/lib/mail-body.ts` : message, puis signature (logo joint, équipe, deux numéros WhatsApp de `src/lib/site.ts`). Seules les adresses du site deviennent des liens.
- Tant que l'adresse n'est pas confirmée, la personne peut la corriger elle-même sous la case du code (`changeEmail`). Les anciens codes, liens de mot de passe et autres connexions sont alors annulés.
- Le code part tout seul à l'inscription, et à la connexion si l'adresse n'est pas encore confirmée et qu'aucun code ne sert plus. Si l'e-mail ne part pas, la page le dit et propose « Recevoir un code » (`src/components/espace/confirm-email.tsx`). Un étudiant confirmé entre sans accord de l'équipe.

### Commentaires des vidéos

Tout le monde les lit. Pour écrire, il faut un compte, avec un e-mail confirmé dès que les e-mails sont configurés ; la validation par l'équipe n'est pas nécessaire. Seuls le prénom et l'initiale sont publics. Les liens sont refusés. L'équipe masque ou remet un commentaire dans `/gestion/commentaires` (super administrateur et responsable des bénévoles).

### Connexion

- Double authentification : **obligatoire pour l'équipe**. Sans elle, `can()` refuse tout et `requireUser` renvoie vers `/gestion/connexion/securite`. Les membres et les étudiants peuvent l'activer dans « Mon profil ». Elle marche avec une application comme Google Authenticator. Huit codes de secours sont donnés une seule fois. Si tout est perdu, un super administrateur peut la retirer dans « Équipe ».

Pays : `ADMIN_COUNTRIES` ferme `/gestion`, `/installation` et tous les comptes de l'équipe hors des pays choisis (`src/lib/place.ts` ; sans réglage : Côte d'Ivoire, Libéria, États-Unis). Cloudflare : voir `DOCUMENTATION/GUIDE_DEPLOIEMENT.md`, étape 8.

Protections de l'équipe : déconnexion après une heure sans activité (12 heures au plus), message quand le compte s'ouvre sur un nouvel appareil, mots de passe faciles refusés, double authentification proposée sur le tableau de bord. Les pages privées n'exécutent que les scripts du site, reconnus par un code neuf à chaque visite (`src/proxy.ts`).

### Règles tenues par la base

Débit = crédit ; écritures, historique et fichiers non modifiables ; une opération ne s'écrit qu'une fois ; un mois clôturé ne reçoit plus d'écriture ; un compte d'argent n'accepte que sa devise. Les devises ne sont jamais additionnées. `npm test` contrôle ces règles.

### Contrôles avant une mise en ligne

- `npm test`, `npx tsc --noEmit`, `npm run lint`, `npm run build`. Les tests n'utilisent que des bases jetables.
- `tests/droits.test.mjs` refuse une page ou une action de gestion sans contrôle des droits. `tests/mise-a-jour.test.mjs` part d'une base remplie à la version 012 et vérifie que rien n'est perdu.
- `tests/attaque.mjs` essaie d'entrer sans droit dans un site construit, en local et sur une base jetable. Son en-tête explique son usage.
- Pas à pas : `DOCUMENTATION/GUIDE_DEPLOIEMENT.md`. Pour l'équipe : `DOCUMENTATION/GUIDE_ADMINISTRATION.md`.

### Newsletter

Le formulaire de l'accueil et du blog enregistre l'adresse, puis envoie un message de confirmation et de remerciement avec un lien de désinscription. Le super administrateur voit, cherche, télécharge et supprime les adresses dans `/gestion/newsletter`. Tant que les e-mails ne sont pas configurés, les adresses sont gardées et le message reste en attente : un bouton l'envoie ensuite. Le site n'envoie pas les lettres elles-mêmes.

### E-mails

Avec `MAIL_FROM` (adresse d'envoi) et `SMTP_PASSWORD` (mot de passe de cette boîte), les messages partent par e-mail. Le serveur est `mail.<domaine>` en port 465, celui de LWS pour `childrensfruit.org` ; `SMTP_HOST` ou `SMTP_URL` en indique un autre. « État et sécurité » envoie un message d'essai. Un envoi en échec est repris quand l'équipe ouvre la gestion ou à l'envoi suivant, cinq fois au plus. Sans eux, ils restent dans le site et la gestion indique « Non envoyé ».

### Sauvegarde

- En ligne : activer les sauvegardes automatiques de l'hébergeur de la base, et garder chaque semaine une copie ailleurs :
  `pg_dump --format=custom --file=childrensfruit.dump "$DATABASE_URL"`. Les preuves, factures et décharges sont dans la base, donc dans la copie.
- Restaurer, toujours dans une base vide d'abord : `pg_restore --no-owner --dbname="$NOUVELLE_BASE" childrensfruit.dump`. Contrôler la balance dans Rapports avant de basculer.
- Sur un PC : arrêter le site, puis copier le dossier `.data/`.
- La copie JSON des Paramètres sert à lire les données. Elle ne remplace pas une sauvegarde complète.
- Ces fichiers contiennent des données personnelles : jamais dans le dépôt GitHub.
