/* ---------- API ---------- */
const API = {
  csrf: null,
  async req(r, opts = {}) {
    const url =
      'api/?r=' +
      encodeURIComponent(r) +
      (opts.params ? '&' + new URLSearchParams(opts.params) : '');
    const init = { method: opts.method || 'GET', credentials: 'same-origin', headers: {} };
    if (init.method === 'POST') {
      init.headers['X-CSRF-Token'] = API.csrf || '';
      if (opts.form) {
        init.body = opts.form;
      } else {
        init.headers['Content-Type'] = 'application/json';
        init.body = JSON.stringify(opts.body || {});
      }
    }
    let res, data;
    // while saving: a bar along the top, and a spinner on the button that was pressed
    const busy = init.method === 'POST',
      btn = busy && document.activeElement && document.activeElement.closest ? document.activeElement.closest('button, .btn') : null;
    if (busy) {
      API.busy = (API.busy || 0) + 1;
      document.body.classList.add('saving');
      if (btn) btn.classList.add('is-busy');
    }
    try {
      res = await fetch(url, init);
      data = await res.json();
    } catch (e) {
      throw new Error('Could not reach the server. Check your internet connection.');
    } finally {
      if (busy) {
        API.busy--;
        if (!API.busy) document.body.classList.remove('saving');
        if (btn) btn.classList.remove('is-busy');
      }
    }
    if (res.status === 401 && r !== 'auth.login') {
      const was = !!App.me;
      App.me = null;
      // tell the person why they were logged out (e.g. their account was disabled)
      ui.loginMsg = was && data.error && data.error !== 'Please log in.' ? data.error : '';
      ui.auth = 'login';
      render();
      throw new Error(data.error || 'Please log in.');
    }
    if (res.status === 419) {
      await API.refresh();
      throw new Error('Your session was refreshed. Please try again.');
    }
    if (!res.ok) throw new Error(data.error || 'Something went wrong.');
    return data;
  },
  get(r, params) {
    return API.req(r, { params });
  },
  post(r, body) {
    return API.req(r, { method: 'POST', body });
  },
  async upload(r, form) {
    return API.req(r, { method: 'POST', form: await shrinkForm(form) });
  },
  async refresh() {
    const m = await API.get('auth.me');
    API.csrf = m.csrf;
    return m;
  },
};

/* ---------- smaller uploads ----------
   Phone photos are often 3-8 MB. The server keeps at most ~2000 px anyway, so photos are shrunk
   in the browser before they are sent: about 10x less to upload on mobile data. PDFs and other
   files are sent unchanged. */
const SHRINKABLE = /^image\/(jpeg|png|webp)$/i;
/** A file over the limit that can't be shrunk first (a PDF, or an image too large to open). */
const tooBig = (f, mb) => !!f && f.size > mb * 1048576 && !(SHRINKABLE.test(f.type || '') && f.size <= 40 * 1048576);
async function shrinkImage(f, max = 2000, q = 0.85) {
  try {
    if (!SHRINKABLE.test(f.type || '') || f.size < 400 * 1024 || !window.createImageBitmap) return f;
    const bmp = await createImageBitmap(f, { imageOrientation: 'from-image' });
    const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
    if (k === 1 && f.size < 1.5 * 1048576) return f;
    const cv = document.createElement('canvas');
    cv.width = Math.round(bmp.width * k);
    cv.height = Math.round(bmp.height * k);
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#fff'; // transparent PNG areas become white, not black
    ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.drawImage(bmp, 0, 0, cv.width, cv.height);
    bmp.close && bmp.close();
    const blob = await new Promise((res) => cv.toBlob(res, 'image/jpeg', q));
    if (!blob || blob.size >= f.size) return f;
    return new File([blob], f.name.replace(/\.(png|webp|jpe?g)$/i, '') + '.jpg', { type: 'image/jpeg', lastModified: f.lastModified });
  } catch (e) {
    return f;
  }
}
async function shrinkForm(form) {
  if (!(form instanceof FormData)) return form;
  const out = new FormData();
  for (const [k, v] of form.entries()) {
    if (v instanceof File) {
      const s = await shrinkImage(v);
      out.append(k, s, s.name);
    } else out.append(k, v);
  }
  return out;
}

('use strict');
