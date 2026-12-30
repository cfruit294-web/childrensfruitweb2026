"""Points d'entrée propres à l'hébergement Vercel."""
import hmac
import logging
import os

from django.conf import settings
from django.contrib.auth.mixins import LoginRequiredMixin
from django.core.management import CommandError, call_command
from django.http import JsonResponse
from django.views import View

from .storage import UploadError, direct_upload_enabled, sign_upload

logger = logging.getLogger(__name__)


def vercel_client_ip(request):
    """IP réelle du visiteur : sans cela, django-axes bloquerait tout le monde
    après 5 échecs de connexion. Vercel réécrit cet en-tête à chaque requête."""
    forwarded = request.META.get('HTTP_X_VERCEL_FORWARDED_FOR') or request.META.get('HTTP_X_REAL_IP', '')
    return forwarded.split(',')[0].strip() or request.META.get('REMOTE_ADDR')


class UploadSignatureView(LoginRequiredMixin, View):
    """Prépare un envoi direct du navigateur vers Cloudinary."""
    login_url = '/accounts/login/'

    def post(self, request):
        if not direct_upload_enabled():
            if settings.ON_VERCEL:
                return JsonResponse({'error': 'Fichier trop grand (max 4 Mo)'}, status=400)
            return JsonResponse({'direct': False})
        try:
            size = int(request.POST.get('size', ''))
            data = sign_upload(request.user, request.POST.get('kind', ''),
                               request.POST.get('filename', ''), size)
        except ValueError:
            return JsonResponse({'error': 'Requête invalide'}, status=400)
        except UploadError as exc:
            return JsonResponse({'error': str(exc)}, status=400)
        return JsonResponse({'direct': True, **data})


def cron_sync_youtube(request):
    """Appelé chaque heure par Vercel Schedules (remplace APScheduler)."""
    secret = os.environ.get('CRON_SECRET', '')
    received = request.headers.get('Authorization', '')
    if not secret or not hmac.compare_digest(received.encode(), f'Bearer {secret}'.encode()):
        return JsonResponse({'error': 'Non autorisé'}, status=401)
    try:
        call_command('import_youtube', channel=settings.YOUTUBE_CHANNEL, verbosity=0)
    except CommandError as exc:
        logger.error('Sync YouTube échouée : %s', exc)
        return JsonResponse({'error': 'Sync YouTube échouée'}, status=500)
    return JsonResponse({'ok': True})
