/* Envoi direct navigateur → Cloudinary pour les fichiers que Vercel refuserait
   (limite de 4,5 Mo par requête). Les petits fichiers passent par Django. */
(function () {
  const LIMIT = 4 * 1024 * 1024;

  /* Renvoie un jeton, ou null si le fichier doit suivre le chemin normal. */
  async function send(file, kind, csrf, onProgress) {
    if (file.size <= LIMIT) return null;

    const ask = new FormData();
    ask.append('kind', kind);
    ask.append('filename', file.name || 'fichier');
    ask.append('size', file.size);
    const res = await fetch('/uploads/signature/', {
      method: 'POST', headers: { 'X-CSRFToken': csrf }, body: ask,
    });
    const sig = await res.json().catch(() => ({ error: 'Envoi impossible, reconnectez-vous' }));
    if (sig.error) throw new Error(sig.error);
    if (!sig.direct) return null;

    const body = new FormData();
    Object.entries(sig.params).forEach(([k, v]) => body.append(k, v));
    body.append('file', file);
    await new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', sig.url);
      xhr.upload.onprogress = e => {
        if (e.lengthComputable && onProgress) onProgress(e.loaded / e.total);
      };
      xhr.onerror = () => reject(new Error('Erreur réseau'));
      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) return resolve();
        let msg = 'Envoi refusé';
        try { msg = JSON.parse(xhr.responseText).error.message || msg; } catch (e) { /* réponse non JSON */ }
        reject(new Error(msg));
      };
      xhr.send(body);
    });
    return sig.token;
  }

  window.DirectUpload = { send };

  /* Administration : champs marqués data-direct-upload="<type>" */
  document.addEventListener('submit', async event => {
    const form = event.target;
    const inputs = [...form.querySelectorAll('input[type=file][data-direct-upload]')]
      .filter(i => i.files[0] && i.files[0].size > LIMIT);
    if (!inputs.length) return;
    event.preventDefault();

    const submitter = event.submitter;
    const buttons = [...form.querySelectorAll('[type=submit]')];
    buttons.forEach(b => { b.disabled = true; });
    try {
      const csrf = form.querySelector('[name=csrfmiddlewaretoken]').value;
      for (const input of inputs) {
        const status = document.createElement('p');
        input.after(status);
        const token = await send(input.files[0], input.dataset.directUpload, csrf,
          p => { status.textContent = `Envoi : ${Math.round(p * 100)} %`; });
        if (!token) { input.removeAttribute('data-direct-upload'); continue; }
        const hidden = document.createElement('input');
        hidden.type = 'hidden';
        hidden.name = `${input.name}__direct`;
        hidden.value = token;
        input.after(hidden);
        input.value = '';
        input.required = false;
      }
      buttons.forEach(b => { b.disabled = false; });
      /* Garde l'action choisie (« Enregistrer et continuer », etc.) */
      if (submitter && submitter.name) {
        const action = document.createElement('input');
        action.type = 'hidden';
        action.name = submitter.name;
        action.value = submitter.value;
        form.append(action);
      }
      form.submit();
    } catch (err) {
      buttons.forEach(b => { b.disabled = false; });
      alert(err.message);
    }
  });
})();
