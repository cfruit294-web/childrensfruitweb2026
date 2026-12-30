# Children's Fruit : site Next.js

Vidéos, séries, statistiques et directs viennent de l'API YouTube (chaîne @CFRUIT24),
actualisés toutes les 10 minutes au plus. Les articles sont dans `src/content/articles.json`.

## En local

    npm install
    copy .env.example .env.local   (puis renseigner YOUTUBE_API_KEY)
    npm run dev

## Sur Vercel

- Root Directory : `web`
- Variable d'environnement : `YOUTUBE_API_KEY` (de type Secret), limitée à YouTube Data API v3
