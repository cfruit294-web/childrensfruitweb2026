"""Sauvegarde complète de la base Render dans un fichier .zip (lecture seule)."""
import json
import tempfile
import zipfile
from datetime import datetime

import psycopg2
from decouple import config
from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from psycopg2 import sql


class Command(BaseCommand):
    help = 'Sauvegarde la base Render (RENDER_DATABASE_URL dans .env) sans la modifier.'
    requires_system_checks = []

    def handle(self, *args, **options):
        url = config('RENDER_DATABASE_URL', default='')
        if not url:
            raise CommandError(
                'Ajoutez dans .env : RENDER_DATABASE_URL=<External Database URL de Render>')
        folder = settings.BASE_DIR / 'backups'
        folder.mkdir(exist_ok=True)
        path = folder / f'render-{datetime.now():%Y%m%d-%H%M%S}.zip'
        partial = path.with_suffix('.partial')

        try:
            conn = psycopg2.connect(url, connect_timeout=20)
        except psycopg2.OperationalError as exc:
            raise CommandError(f'Connexion à la base Render impossible : {exc}')
        try:
            # Lecture seule, avec une image cohérente de toute la base.
            conn.set_session(isolation_level='REPEATABLE READ', readonly=True)
            with conn.cursor() as cur, zipfile.ZipFile(partial, 'w', zipfile.ZIP_DEFLATED) as archive:
                cur.execute("""
                    SELECT table_name, array_agg(column_name::text ORDER BY ordinal_position)
                    FROM information_schema.columns
                    JOIN information_schema.tables USING (table_schema, table_name)
                    WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
                    GROUP BY table_name ORDER BY table_name""")
                tables = dict(cur.fetchall())
                if 'django_migrations' not in tables:
                    raise CommandError("Cette base n'est pas celle du site (django_migrations absente).")
                cur.execute('SELECT app, name FROM django_migrations ORDER BY app, name')
                manifest = {'migrations': sorted(set(cur.fetchall())), 'tables': {}}

                for table, columns in tables.items():
                    with tempfile.TemporaryFile() as tmp:
                        cur.copy_expert(
                            sql.SQL('COPY {} ({}) TO STDOUT').format(
                                sql.Identifier(table),
                                sql.SQL(', ').join(map(sql.Identifier, columns))), tmp)
                        rows = cur.rowcount
                        tmp.seek(0)
                        with archive.open(f'{table}.copy', 'w', force_zip64=True) as out:
                            while chunk := tmp.read(1 << 20):
                                out.write(chunk)
                    manifest['tables'][table] = {'columns': columns, 'rows': rows}
                    if rows:
                        self.stdout.write(f'  {table} : {rows}')
                archive.writestr('manifest.json', json.dumps(manifest))
        except BaseException:
            partial.unlink(missing_ok=True)
            raise
        finally:
            conn.close()
        partial.rename(path)
        self.stdout.write(self.style.SUCCESS(f'Sauvegarde terminée : {path}'))
        self.stdout.write('Ce fichier contient des données personnelles : ne le partagez pas.')
