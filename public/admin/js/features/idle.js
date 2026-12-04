'use strict';

/* ================= Session timeout (Dec 2026) =================
   The server logs a user out after 60 minutes without a request (unless "Remember me" was
   ticked). Here: while someone is working (typing, clicking) the session is kept alive quietly;
   after 58 minutes with no activity a "Still there?" window counts down the last 2 minutes.
   All tabs share the time of the last request, so working in one tab keeps the others alive. */

const IDLE_WARN = 120; // seconds of warning before logout
const Idle = { act: Date.now(), timer: null, box: null, pinging: false };
const idleLast = () => {
  try {
    return +localStorage.getItem('gari.last') || 0;
  } catch (e) {
    return Idle.mem || 0;
  }
};
const idleMark = () => {
  Idle.mem = Date.now();
  try {
    localStorage.setItem('gari.last', String(Idle.mem));
  } catch (e) {}
};
/* every answered request counts as activity on the server */
(() => {
  const req = API.req.bind(API);
  API.req = async (...a) => {
    const r = await req(...a);
    idleMark();
    return r;
  };
})();
['mousemove', 'keydown', 'click', 'scroll', 'touchstart'].forEach((ev) =>
  window.addEventListener(ev, () => (Idle.act = Date.now()), { passive: true, capture: true })
);
async function idlePing() {
  if (Idle.pinging) return;
  Idle.pinging = true;
  try {
    const r = await API.get('auth.me');
    if (!r.user && App.me) idleExpired();
  } catch (e) {
  } finally {
    Idle.pinging = false;
  }
}
async function idleExpired() {
  if (Idle.box) Idle.box._close && Idle.box._close();
  Idle.box = null;
  if (!App.me) return;
  try {
    const r = await API.post('auth.logout');
    API.csrf = r.csrf;
  } catch (e) {}
  App.me = null;
  App.S = null;
  ui.auth = 'login';
  ui.loginOk = '';
  ui.loginMsg = 'You were logged out after 60 minutes without activity. Please log in again.';
  render();
}
function idleWarn(left) {
  if (Idle.box) return;
  Idle.box = modal(
    '',
    `<div class="done idlew"><div class="done-ic warn">${IC.clock}</div><h2>Still there?</h2><p>You haven’t used the system for a while. For your security you’ll be logged out in</p>
      <div class="idlec" id="idleC">2:00</div><div class="done-note warn">${IC.info}<span>Anything you haven’t saved will be lost when you’re logged out.</span></div></div>`,
    [
      { label: `${IC.back} Log Out`, cls: 'f-left', fn: async () => setTimeout(() => $('#logout') && $('#logout').click(), 0) },
      { label: `${IC.check} Stay Logged In`, cls: 'primary red', fn: async () => idlePing() },
    ],
    'done-m'
  );
  const bg = Idle.box;
  new MutationObserver((m, o) => {
    if (!document.body.contains(bg)) {
      o.disconnect();
      if (Idle.box === bg) Idle.box = null;
    }
  }).observe(document.body, { childList: true, subtree: true });
  idleTick();
}
function idleTick() {
  const lim = App.me && App.me.idle;
  if (!lim) return;
  const last = idleLast() || Date.now(),
    left = Math.round((last + lim * 1000 - Date.now()) / 1000);
  if (left <= 0) return idleExpired();
  if (left <= IDLE_WARN) {
    // the person is working: keep the session alive instead of warning (unless already warned)
    if (!Idle.box && Idle.act > last) return idlePing();
    idleWarn(left);
    const c = $('#idleC');
    if (c) c.textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
    return;
  }
  if (Idle.box) {
    Idle.box._close && Idle.box._close();
    Idle.box = null;
  }
  // working but not saving anything: refresh the session every 10 minutes of activity
  if (Idle.act > last && Date.now() - last > 600000) idlePing();
}
Idle.timer = setInterval(idleTick, 1000);
document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && idleTick());

/* Show an unexpected error on screen (not only in the browser console), so a button that
   "does nothing" tells the person what went wrong and they can send it to Shilingi Labs. */
window.addEventListener('error', (e) => {
  if (!e.message || /ResizeObserver|Script error/.test(e.message)) return;
  try {
    toast(`Something went wrong: ${e.message}${e.filename ? ` (${e.filename.split('/').pop().split('?')[0]}:${e.lineno})` : ''}`, true);
  } catch (x) {}
});
