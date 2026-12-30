"""Charge une sauvegarde render_backup dans une nouvelle base PostgreSQL."""
import json
import zipfile

from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand, CommandError
from django.db import connection, transaction
from django.db.migrations.recorder import MigrationRecorder
from psycopg2 import sql


class Command(BaseCommand):
    help = 'Charge une sauvegarde Render dans la base DATABASE_URL (vide et migrée).'

    def add_arguments(self, parser):
        parser.add_argument('backup')

    def handle(self, *args, **options):
        if connection.vendor != 'postgresql':
            raise CommandError('DATABASE_URL doit pointer vers la nouvelle base PostgreSQL.')

        with zipfile.ZipFile(options['backup']) as archive:
            manifest = json.loads(archive.read('manifest.json'))
            source = {tuple(m) for m in manifest['migrations']}
            target = set(MigrationRecorder(connection).applied_migrations())
            missing = target - source
            unknown = source - target
            if missing or unknown:
                raise CommandError(
                    'Structures différentes, rien n\'a été copié.\n'
                    f'  Absentes de la sauvegarde : {sorted(missing)}\n'
                    f'  Absentes de la nouvelle base : {sorted(unknown)}')
            if get_user_model().objects.exists():
                raise CommandError('La base de destination contient déjà des comptes. Rien n\'a été copié.')

            tables = {t: d for t, d in manifest['tables'].items() if t != 'django_migrations'}
            absent = set(tables) - set(connection.introspection.table_names())
            if absent:
                raise CommandError(f'Tables absentes de la nouvelle base : {sorted(absent)}')

            # Une seule transaction : tout est copié, ou rien.
            with transaction.atomic(), connection.cursor() as cur:
                cur.execute('SET CONSTRAINTS ALL DEFERRED')
                # Lignes créées automatiquement par migrate (permissions, etc.)
                cur.execute(sql.SQL('TRUNCATE {}').format(
                    sql.SQL(', ').join(map(sql.Identifier, tables))))
                for table, info in tables.items():
                    columns = sql.SQL(', ').join(map(sql.Identifier, info['columns']))
                    with archive.open(f'{table}.copy') as data:
                        cur.copy_expert(
                            sql.SQL('COPY {} ({}) FROM STDIN').format(sql.Identifier(table), columns), data)
                    cur.execute(sql.SQL('SELECT count(*) FROM {}').format(sql.Identifier(table)))
                    count = cur.fetchone()[0]
                    if count != info['rows']:
                        raise CommandError(f'{table} : {count} lignes au lieu de {info["rows"]}. Annulé.')
                    if count:
                        self.stdout.write(f'  {table} : {count}')

                # Les prochains identifiants doivent suivre ceux déjà utilisés.
                cur.execute("""
                    SELECT table_name, column_name,
                           pg_get_serial_sequence(quote_ident(table_name), column_name)
                    FROM information_schema.columns
                    WHERE table_schema = 'public' AND table_name = ANY(%s)""", [list(tables)])
                for table, column, sequence in cur.fetchall():
                    if sequence:
                        cur.execute(sql.SQL(
                            'SELECT setval(%s, COALESCE(MAX({c}), 1), MAX({c}) IS NOT NULL) FROM {t}'
                        ).format(c=sql.Identifier(column), t=sql.Identifier(table)), [sequence])

        self.stdout.write(self.style.SUCCESS('Restauration terminée, tous les comptes de lignes correspondent.'))
