"""Étape de build Vercel. collectstatic est lancé automatiquement par Vercel."""
import os
import subprocess
import sys

# Les prévisualisations ne doivent jamais modifier la base de production.
if os.environ.get('VERCEL_ENV') == 'production':
    env = dict(os.environ)
    # Les migrations préfèrent une connexion directe à la connexion « pooled ».
    if env.get('DATABASE_URL_UNPOOLED'):
        env['DATABASE_URL'] = env['DATABASE_URL_UNPOOLED']
    subprocess.run([sys.executable, 'manage.py', 'migrate', '--noinput'], env=env, check=True)
else:
    print('Build hors production : migrations ignorées.')
