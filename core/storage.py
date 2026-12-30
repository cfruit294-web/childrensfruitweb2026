"""Stockage Cloudinary + envoi direct navigateur → Cloudinary.

Vercel limite chaque requête à 4,5 Mo. Les gros fichiers sont donc envoyés par
le navigateur directement à Cloudinary, avec des paramètres signés par le
serveur ; Django ne reçoit ensuite qu'un jeton signé, revérifié ici.
"""
import os
import time
import uuid

import cloudinary
import cloudinary.api
import cloudinary.exceptions
import cloudinary.uploader
import cloudinary.utils
from cloudinary_storage.storage import MediaCloudinaryStorage
from django.conf import settings
from django.core import signing
from django.core.files.base import ContentFile

RAW_EXTS = {'doc', 'docx', 'odt', 'ppt', 'pptx', 'xls', 'xlsx', 'txt', 'zip'}
VIDEO_EXTS = {'mp4', 'webm', 'ogg', 'ogv', 'mov', 'avi', 'mkv', 'm4v'}
AUDIO_EXTS = {'mp3', 'm4a', 'wav', 'aac', 'oga', 'flac'}
IMAGE_EXTS = {'jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp', 'tif', 'tiff'}
MEDIA_EXTS = VIDEO_EXTS | AUDIO_EXTS          # type « video » chez Cloudinary
VIDEO_FOLDERS = ('videos/', 'chat/videos/', 'chat/voice/')

MB = 1024 * 1024
# type d'envoi → (dossier, taille max, extensions, réservé au staff)
UPLOAD_KINDS = {
    'image':           ('chat/images/',      8 * MB,   IMAGE_EXTS, False),
    'voice':           ('chat/voice/',       10 * MB,  MEDIA_EXTS, False),
    'video':           ('chat/videos/',      100 * MB, VIDEO_EXTS, False),
    'document':        ('chat/documents/',   15 * MB,  {'pdf', 'doc', 'docx'}, False),
    'webtv':           ('videos/',           100 * MB, VIDEO_EXTS, True),
    'report':          ('reports/',          100 * MB, {'pdf'} | RAW_EXTS, True),
    'course_resource': ('course_resources/', 100 * MB, {'pdf'} | RAW_EXTS | MEDIA_EXTS, True),
}
TOKEN_SALT = 'core.direct-upload'
TOKEN_MAX_AGE = 3600


class UploadError(Exception):
    """Message affichable à l'utilisateur."""


def file_ext(name):
    base = os.path.basename(name or '')
    return base.rsplit('.', 1)[-1].lower() if '.' in base else ''


def resource_type_for(name):
    ext = file_ext(name)
    if ext in RAW_EXTS:
        return 'raw'
    if ext in MEDIA_EXTS:
        return 'video'
    if ext in IMAGE_EXTS or ext == 'pdf':
        return 'image'
    # Noms sans extension : Cloudinary la retire pour les images et vidéos.
    path = name.removeprefix('media/')
    return 'video' if path.startswith(VIDEO_FOLDERS) else 'image'


def stored_name(public_id, ext, resource_type):
    """L'extension est gardée quand elle sert à retrouver le type du fichier."""
    if resource_type == 'video' or ext == 'pdf':
        return f'{public_id}.{ext}'
    return public_id


class DirectUpload(ContentFile):
    """Fichier déjà présent sur Cloudinary : rien à renvoyer à l'enregistrement."""

    def __init__(self, original_name, cloud_name, size):
        super().__init__(b'', name=original_name)
        self.cloud_name = cloud_name
        self.size = size


class AutoCloudinaryStorage(MediaCloudinaryStorage):
    """Choisit image / video / raw selon le fichier (le stockage d'origine
    envoie tout comme image, ce que Cloudinary refuse pour vidéos et Word)."""

    def _get_resource_type(self, name):
        return resource_type_for(name)

    def _save(self, name, content):
        if isinstance(content, DirectUpload):
            return content.cloud_name
        public_id = super()._save(name, content)
        return stored_name(public_id, file_ext(name), resource_type_for(name))

    def delete(self, name):
        rtype = resource_type_for(name)
        public_id = name
        if rtype != 'raw' and file_ext(name) in MEDIA_EXTS | IMAGE_EXTS | {'pdf'}:
            public_id = name.rsplit('.', 1)[0]
        result = cloudinary.uploader.destroy(public_id, invalidate=True, resource_type=rtype)
        return result['result'] == 'ok'


def direct_upload_enabled():
    return bool(settings.CLOUDINARY_STORAGE.get('CLOUD_NAME'))


def _kind_for(kind, user):
    spec = UPLOAD_KINDS.get(kind)
    if spec is None or (spec[3] and not user.is_staff):
        raise UploadError('Envoi non autorisé')
    return spec


def sign_upload(user, kind, filename, size):
    """Autorise UN envoi : le serveur impose l'emplacement et le format."""
    folder, max_size, exts, _ = _kind_for(kind, user)
    ext = file_ext(filename)
    if ext not in exts:
        raise UploadError('Format de fichier non autorisé')
    if size > max_size:
        raise UploadError(f'Fichier trop grand (max {max_size // MB} Mo)')

    rtype = resource_type_for('x.' + ext)
    public_id = f'media/{folder}{uuid.uuid4().hex}'
    if rtype == 'raw':
        public_id += '.' + ext
    params = {'public_id': public_id, 'timestamp': int(time.time()), 'overwrite': 'false'}
    if rtype != 'raw':
        params['allowed_formats'] = ','.join(sorted(
            e for e in exts if resource_type_for('x.' + e) == rtype))

    conf = settings.CLOUDINARY_STORAGE
    params['signature'] = cloudinary.utils.api_sign_request(params, conf['API_SECRET'])
    params['api_key'] = conf['API_KEY']
    token = signing.dumps(
        {'u': user.pk, 'k': kind, 'p': public_id, 'e': ext, 'n': os.path.basename(filename)[-200:]},
        salt=TOKEN_SALT)
    return {
        'url': f"https://api.cloudinary.com/v1_1/{conf['CLOUD_NAME']}/{rtype}/upload",
        'params': params,
        'token': token,
    }


def resolve_upload(user, kind, token):
    """Vérifie le jeton puis l'existence et la taille réelle du fichier."""
    try:
        data = signing.loads(token, salt=TOKEN_SALT, max_age=TOKEN_MAX_AGE)
    except signing.BadSignature:
        raise UploadError('Envoi expiré ou invalide, recommencez')
    if data['u'] != user.pk or data['k'] != kind:
        raise UploadError('Envoi non autorisé')
    _, max_size, _, _ = _kind_for(kind, user)

    rtype = resource_type_for('x.' + data['e'])
    try:
        info = cloudinary.api.resource(data['p'], resource_type=rtype)
    except cloudinary.exceptions.Error:
        raise UploadError('Fichier introuvable sur Cloudinary, recommencez')
    if info['bytes'] > max_size:
        try:
            cloudinary.uploader.destroy(data['p'], resource_type=rtype, invalidate=True)
        except cloudinary.exceptions.Error:
            pass   # le refus reste valable même si le nettoyage échoue
        raise UploadError(f'Fichier trop grand (max {max_size // MB} Mo)')
    return DirectUpload(data['n'], stored_name(data['p'], data['e'], rtype), info['bytes'])
