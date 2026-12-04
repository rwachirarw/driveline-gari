/* ---------- sign in ---------- */
/* Sign in and the forgotten-password screens from the Figma file: Forgot Password, Reset Link
   Sent, Update Your Password (opened from the e-mailed link) and Password Updated. */
function viewLogin() {
  const a = ui.auth || 'login';
  if (a === 'forgot') return authCard(viewForgot());
  if (a === 'sent') return authCard(viewSent());
  if (a === 'reset') return authCard(viewReset());
  if (a === 'done') return authCard(viewResetDone());
  if (a === 'bad') return authCard(viewResetBad());
  return viewSignIn();
}
const authCard = (inner) =>
  `<div class="lg"><div class="lg-card lg-flow">${inner}</div><div class="lg-pow">${POWERED}</div></div>`;
const authLogo = () => `<div class="lg-logo">${brandHTML()}</div>`;
const PW_RULES = [
  [/.{8,}/, 'At least 8 characters'],
  [/[A-Z]/, 'Include an uppercase letter (A–Z)'],
  [/[a-z]/, 'Include a lowercase letter (a–z)'],
  [/\d/, 'Include a number (0–9)'],
  [/[^A-Za-z0-9]/, 'Include a special character (e.g. @ # $ %)'],
];
function viewForgot() {
  return `<button type="button" class="lg-backb" data-auth="login" aria-label="Back to login">${IC.back}</button>${authLogo()}
    <h1>Forgot Password?</h1><p class="lg-sub">No worries. Enter your registered email address and we’ll send you a link to reset your password.</p>
    <form id="ff" novalidate><label class="lg-in">${IC.mail}<input type="email" id="fe" autocomplete="username" placeholder="Registered Email" aria-label="Registered email" value="${esc(ui.authEmail || '')}" required></label>
      <div class="err" id="lerr"></div><button class="btn red lg-btn">${IC.send} Send Reset Link</button></form>
    <div class="lg-or"><span>or</span></div><a href="#" class="lg-link" data-auth="login">${IC.back} Back to Login</a>`;
}
function viewSent() {
  return `${authLogo()}<div class="lg-okic mail">${IC.mail}<i>${IC.check}</i></div>
    <h1 class="c">Reset Link Sent!</h1><p class="lg-sub c">We’ve sent a password reset link to<br><b>${esc(ui.authEmail || '')}</b>.</p>
    <p class="lg-note c">Please check your email inbox (and Spam/Junk folder) and follow the instructions to reset your password. The link expires in 60 minutes.</p>
    <button type="button" class="btn red lg-btn" data-auth="login">${IC.back} Back to Login</button>
    <p class="lg-resend">${IC.mail} Didn’t receive the email? <a href="#" id="resend">Resend link</a></p><div class="err c" id="lerr"></div>`;
}
function viewReset() {
  const eye = (id) =>
    `<button type="button" class="lg-eye" data-eye="${id}" aria-label="Show password">${IC.eye}</button>`;
  return `${authLogo()}<div class="lg-okic lock">${IC.lock}</div>
    <h1 class="c">Update Your Password</h1><p class="lg-sub c">Set a new password for your account${ui.authEmail ? ` <b>${esc(ui.authEmail)}</b>` : ''}.</p>
    <form id="rf" novalidate><input type="email" autocomplete="username" value="${esc(ui.authEmail || '')}" hidden>
      <label class="lg-in">${IC.lock}<input type="password" id="rp1" autocomplete="new-password" placeholder="New Password" aria-label="New password" required>${eye('rp1')}</label>
      <label class="lg-in">${IC.lock}<input type="password" id="rp2" autocomplete="new-password" placeholder="Confirm New Password" aria-label="Confirm new password" required>${eye('rp2')}</label>
      <div class="pw-req" id="pwReq"><b>${IC.info} Password requirements:</b><ul>${PW_RULES.map(([, l], i) => `<li data-r="${i}">${IC.check}${l}</li>`).join('')}</ul></div>
      <div class="err" id="lerr"></div><button class="btn red lg-btn">${IC.check} Update Password</button></form>
    <a href="#" class="lg-link" data-auth="login">${IC.back} Back to Login</a>`;
}
function viewResetDone() {
  return `${authLogo()}<div class="lg-okic ok">${IC.check}</div>
    <h1 class="c">Password Updated Successfully!</h1>
    <p class="lg-note c">Your password has been reset and updated. You can now log in to your account using your new password.</p>
    <button type="button" class="btn red lg-btn" data-auth="login">${IC.lock} Go to Login</button>`;
}
function viewResetBad() {
  return `${authLogo()}<div class="lg-okic bad">${IC.x}</div>
    <h1 class="c">Link Not Valid</h1><p class="lg-note c">${esc(ui.authErr || 'This reset link has expired or has already been used.')}</p>
    <button type="button" class="btn red lg-btn" data-auth="forgot">${IC.send} Request a New Link</button>
    <a href="#" class="lg-link" data-auth="login">${IC.back} Back to Login</a>`;
}
function authGo(a) {
  ui.auth = a;
  if (a === 'login' && /[?&]reset=/.test(location.search))
    history.replaceState(null, '', location.pathname + location.hash);
  render();
}
function bindAuth() {
  $$('[data-auth]').forEach(
    (b) =>
      (b.onclick = (e) => {
        e.preventDefault();
        authGo(b.dataset.auth);
      })
  );
  $$('[data-eye]').forEach(
    (b) =>
      (b.onclick = () => {
        const p = $('#' + b.dataset.eye),
          show = p.type === 'password';
        p.type = show ? 'text' : 'password';
        b.innerHTML = show ? IC.eyeOff : IC.eye;
        b.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
      })
  );
  const err = (m) => ($('#lerr').textContent = m || ''),
    send = async (btn) => {
      btn.disabled = true;
      try {
        await API.post('auth.forgot', { email: ui.authEmail });
        return true;
      } catch (x) {
        err(x.message);
        return false;
      } finally {
        btn.disabled = false;
      }
    };
  if ($('#ff'))
    $('#ff').onsubmit = async (e) => {
      e.preventDefault();
      err('');
      ui.authEmail = $('#fe').value.trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ui.authEmail)) return err('Enter a valid email address.');
      if (await send($('#ff .lg-btn'))) authGo('sent');
    };
  if ($('#resend'))
    $('#resend').onclick = async (e) => {
      e.preventDefault();
      if (await send(e.target)) toast('A new reset link is on its way');
    };
  if ($('#rf')) {
    const check = () => {
      const v = $('#rp1').value;
      PW_RULES.forEach(([re], i) => $(`[data-r="${i}"]`).classList.toggle('ok', re.test(v)));
    };
    $('#rp1').oninput = check;
    $('#rf').onsubmit = async (e) => {
      e.preventDefault();
      err('');
      const p1 = $('#rp1').value,
        p2 = $('#rp2').value;
      const miss = PW_RULES.find(([re]) => !re.test(p1));
      if (miss) return err('The new password does not meet the requirements.');
      if (p1 !== p2) return err('The two passwords do not match.');
      const b = $('#rf .lg-btn');
      b.disabled = true;
      try {
        await API.post('auth.reset', { token: ui.resetToken, password: p1 });
        ui.resetToken = null;
        history.replaceState(null, '', location.pathname);
        authGo('done');
      } catch (x) {
        err(x.message);
        b.disabled = false;
      }
    };
  }
}
function viewSignIn() {
  return `<div class="lg"><div class="lg-card"><div class="lg-logo">${brandHTML()}</div>
      <h1>Login</h1><p class="lg-sub">Access the ${esc(App.business.replace(/\s+\S+$/, (m) => (App.location && m.trim().toLowerCase() === App.location.toLowerCase() ? '' : m)))} system</p>
      <form id="lf" autocomplete="on"><label class="lg-in">${IC.mail}<input type="email" id="le" autocomplete="username" placeholder="Email" aria-label="Email" required></label>
        <label class="lg-in">${IC.lock}<input type="password" id="lp" autocomplete="current-password" placeholder="Password" aria-label="Password" required><button type="button" class="lg-eye" id="lpEye" aria-label="Show password">${IC.eye}</button></label>
        <div class="lg-row"><label class="lg-ck"><input type="checkbox" id="lr"> Remember me</label><a href="#" id="lgForgot">Forgot password?</a></div>
        <div class="err" id="lerr" role="alert">${esc(ui.loginMsg || '')}</div><button class="btn red lg-btn">Login</button></form></div>
    <div class="lg-pow">${POWERED}</div></div>`;
}
function bindLogin() {
  if ((ui.auth || 'login') !== 'login') return bindAuth();
  $('#lpEye').onclick = () => {
    const p = $('#lp'),
      show = p.type === 'password';
    p.type = show ? 'text' : 'password';
    $('#lpEye').innerHTML = show ? IC.eyeOff : IC.eye;
    $('#lpEye').setAttribute('aria-label', show ? 'Hide password' : 'Show password');
  };
  $('#lgForgot').onclick = (e) => {
    e.preventDefault();
    ui.authEmail = $('#le').value.trim();
    authGo('forgot');
  };
  $('#lf').onsubmit = async (e) => {
    e.preventDefault();
    $('#lerr').textContent = '';
    ui.loginMsg = '';
    const b = $('#lf .lg-btn');
    b.disabled = true;
    try {
      const r = await API.post('auth.login', {
        email: $('#le').value,
        password: $('#lp').value,
        remember: $('#lr').checked,
      });
      API.csrf = r.csrf;
      await loadState();
      location.hash = '#/' + navFor()[0][0];
      render();
    } catch (err) {
      $('#lerr').textContent = err.message;
    } finally {
      b.disabled = false;
    }
  };
}
function passwordModal() {
  modal(
    'Change your password',
    `<label class="field">Current password<input type="password" id="pc"></label><label class="field">New password<input type="password" id="pn"></label><p class="muted" style="margin:0;font-size:12.5px">At least 8 characters, with an uppercase and a lowercase letter, a number and a special character (e.g. @ # $ %).</p>`,
    [
      { label: 'Cancel' },
      {
        label: 'Change password',
        cls: 'primary',
        fn: async (bg) => {
          await API.post('auth.password', { current: fv(bg, 'pc'), new: fv(bg, 'pn') });
          toast('Password changed');
        },
      },
    ]
  );
}
