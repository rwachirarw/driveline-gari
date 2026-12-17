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
    ${
      ui.authPurpose === 'invite'
        ? `<h1 class="c">Set Your Password</h1><p class="lg-sub c">Welcome${ui.authName ? `, ${esc(ui.authName)}` : ''}! Choose a password for your ${esc(App.business || '')} account${ui.authEmail ? ` <b>${esc(ui.authEmail)}</b>` : ''}.</p>`
        : `<h1 class="c">Update Your Password</h1><p class="lg-sub c">Set a new password for your account${ui.authEmail ? ` <b>${esc(ui.authEmail)}</b>` : ''}.</p>`
    }
    <form id="rf" novalidate><input type="email" autocomplete="username" value="${esc(ui.authEmail || '')}" hidden>
      <label class="lg-in">${IC.lock}<input type="password" id="rp1" autocomplete="new-password" placeholder="New Password" aria-label="New password" required>${eye('rp1')}</label>
      <label class="lg-in">${IC.lock}<input type="password" id="rp2" autocomplete="new-password" placeholder="Confirm New Password" aria-label="Confirm new password" required>${eye('rp2')}</label>
      <div class="pw-req" id="pwReq"><b>${IC.info} Password requirements:</b><ul>${PW_RULES.map(([, l], i) => `<li data-r="${i}">${IC.check}${l}</li>`).join('')}</ul></div>
      <div class="err" id="lerr"></div><button class="btn red lg-btn">${IC.check} ${ui.authPurpose === 'invite' ? 'Set Password' : 'Update Password'}</button></form>
    <a href="#" class="lg-link" data-auth="login">${IC.back} Back to Login</a>`;
}
function viewResetDone() {
  return `${authLogo()}<div class="lg-okic ok">${IC.check}</div>
    ${
      ui.authPurpose === 'invite'
        ? `<h1 class="c">Your Account Is Ready!</h1>
    <p class="lg-note c">Your password is set. Log in with your e-mail address and the password you just chose.</p>`
        : `<h1 class="c">Password Updated Successfully!</h1>
    <p class="lg-note c">Your password has been reset and updated. You can now log in to your account using your new password. We’ve e-mailed you a note about this change.</p>`
    }
    <button type="button" class="btn red lg-btn" data-auth="login">${IC.lock} Go to Login</button>`;
}
function viewResetBad() {
  return `${authLogo()}<div class="lg-okic bad">${IC.x}</div>
    <h1 class="c">Link Not Valid</h1><p class="lg-note c">${esc(ui.authErr || 'This reset link has expired or has already been used.')}</p><p class="lg-note c">If this was an invitation to a new account, ask the owner to send a new one.</p>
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
        <div class="lg-row"><label class="lg-ck"><input type="checkbox" id="lr"> Remember me for 7 days</label><a href="#" id="lgForgot">Forgot password?</a></div>
        ${ui.loginOk ? `<div class="lg-ok" role="status">${IC.check} ${esc(ui.loginOk)}</div>` : ''}<div class="err" id="lerr" role="alert">${esc(ui.loginMsg || '')}</div><button class="btn red lg-btn">Login</button></form>
      <p class="lg-help"><a href="#" id="lgHelp">${IC.help} Need help? Contact support</a></p></div>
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
  $('#lgHelp').onclick = (e) => {
    e.preventDefault();
    helpModal();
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
    ui.loginOk = '';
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
/* ---------- Change Password (a page of its own; opened from the menu under your name) ---------- */
/** Step 2 of a password change for accounts that need it: the 6-digit code e-mailed to them. */
function pwCodeModal(sent, body) {
  modal(
    `<span class="mh-ic">${IC.mail}</span><span class="mh-t"><b>Check Your E-mail</b><small>Confirm it’s you</small></span>`,
    `<div class="pwcode"><p>We sent a 6-digit code to <b>${esc(sent.to || 'your e-mail')}</b>. It expires in ${sent.minutes || 10} minutes.</p>
      <input id="pcC" class="pwcode-in" inputmode="numeric" autocomplete="one-time-code" maxlength="7" placeholder="••••••" aria-label="6-digit code">
      <div class="err" id="pcE" role="alert"></div>
      <p class="muted">Didn’t get it? Check Spam/Junk, or <a href="#" id="pcR">send a new code</a>.</p></div>`,
    [
      { label: 'Cancel', cls: 'f-left' },
      {
        label: `${IC.check} Confirm & Update`,
        cls: 'primary red',
        fn: async (bg) => {
          const code = $('#pcC', bg).value.replace(/\D/g, '');
          if (code.length !== 6) throw new Error('Enter the 6-digit code from the e-mail.');
          const res = await API.post('auth.password', { ...body, code });
          API.csrf = res.csrf;
          setTimeout(pwDone, 0);
        },
      },
    ]
  );
  const bg = $$('.modal-bg').pop(),
    inp = $('#pcC', bg);
  inp.focus();
  inp.oninput = () => {
    inp.value = inp.value.replace(/\D/g, '').slice(0, 6);
    if (inp.value.length === 6) $('.primary', bg)?.click();
  };
  $('#pcR', bg).onclick = async (e) => {
    e.preventDefault();
    $('#pcE', bg).textContent = '';
    try {
      const r = await API.post('auth.password', body);
      toast(`New code sent to ${esc(r.to || 'your e-mail')}`);
      inp.value = '';
      inp.focus();
    } catch (x) {
      $('#pcE', bg).textContent = x.message;
    }
  };
}
function viewChangePassword() {
  const forced = App.me.must_change,
    eye = (id) => `<button type="button" class="lg-eye" data-eye="${id}" aria-label="Show password">${IC.eye}</button>`,
    fld = (id, label, ac, ph) => `<label class="sf"><span>${label} <i class="req">*</i></span><span class="pwin">${IC.lock}<input type="password" id="${id}" autocomplete="${ac}" placeholder="${ph}">${eye(id)}</span></label>`;
  return {
    title: 'Change Password',
    icon: IC.lock,
    crumb: 'Change Password',
    sub: forced ? 'Your password was set by the owner. Choose your own password before you continue.' : 'Choose a new password for your account.',
    html: `<form id="pwF" class="slw" autocomplete="on" novalidate><div class="pwg">
      <div class="panel rh">${panelH(IC.lock, 'Your Password')}<div class="ipb">
        ${forced ? `<div class="hint warn">${IC.info} You need to change your password before you can use the system.</div>` : ''}
        <input type="email" autocomplete="username" value="${esc(App.me.email || '')}" hidden>
        ${fld('pwC', forced ? 'Password you were given' : 'Current Password', 'current-password', 'Enter your current password')}
        <hr>
        ${fld('pwN', 'New Password', 'new-password', 'Enter a new password')}
        ${fld('pwR', 'Confirm New Password', 'new-password', 'Type the new password again')}
        <div class="pw-req" id="pwReq"><b>${IC.info} Your new password must:</b><ul>${PW_RULES.map(([, l], i) => `<li data-r="${i}">${IC.check}${l}</li>`).join('')}<li data-r="m">${IC.check}Match the confirmation</li><li data-r="d">${IC.check}Be different from your current password</li></ul>
          <small class="muted">It also can’t be one of your last 3 passwords; this is checked when you save.</small></div>
        <div class="err" id="pwErr" role="alert"></div>
      </div></div>
      <div class="panel rh">${panelH(IC.shieldCheck, 'Good to Know')}<div class="ipb">
        <ul class="setap pwnote">
          <li>${IC.shield}<span><b>You’ll log in again.</b> After saving, you are logged out here and log in with the new password.</span></li>
          <li>${IC.shield}<span><b>Other devices are logged out.</b> Any phone or computer still logged in to your account is logged out too.</span></li>
          ${App.pwCodeMe ? `<li>${IC.mail}<span><b>We’ll e-mail you a code.</b> To confirm it’s really you, enter the 6-digit code sent to ${esc(App.me.email || 'your e-mail')}.</span></li>` : ''}
          <li>${IC.shield}<span><b>No old passwords.</b> You can’t reuse your current password or any of your last 3.</span></li>
          <li>${IC.shield}<span><b>Forgot your current password?</b> Log out and use “Forgot password?” on the login page.</span></li>
        </ul>
      </div></div></div>
      <div class="src-acts plain">${forced ? `<button type="button" class="btn big" id="pwOut">${IC.back} Log out</button>` : `<button type="button" class="btn big" id="pwCancel">Cancel</button>`}<span class="grow"></span><button class="btn red big" id="pwSave" disabled>${IC.check} Update Password</button></div></form>`,
    bind: () => {
      const c = $('#pwC'),
        n = $('#pwN'),
        r = $('#pwR'),
        btn = $('#pwSave'),
        check = () => {
          const v = n.value,
            ok = {};
          PW_RULES.forEach(([re], i) => (ok[i] = re.test(v)));
          ok.m = !!v && v === r.value;
          ok.d = !!v && v !== c.value;
          Object.entries(ok).forEach(([k, y]) => $(`#pwReq [data-r="${k}"]`).classList.toggle('ok', y));
          btn.disabled = !c.value || !Object.values(ok).every(Boolean);
        };
      [c, n, r].forEach((el) => (el.oninput = check));
      $$('#pwF [data-eye]').forEach(
        (b) =>
          (b.onclick = () => {
            const p = $('#' + b.dataset.eye),
              show = p.type === 'password';
            p.type = show ? 'text' : 'password';
            b.innerHTML = show ? IC.eyeOff : IC.eye;
            b.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
          })
      );
      if ($('#pwCancel')) $('#pwCancel').onclick = () => history.length > 1 ? history.back() : (location.hash = '#/' + navFor()[0][0]);
      if ($('#pwOut')) $('#pwOut').onclick = () => $('#logout').click();
      $('#pwF').onsubmit = async (e) => {
        e.preventDefault();
        if (btn.disabled) return;
        $('#pwErr').textContent = '';
        btn.disabled = true;
        try {
          const res = await API.post('auth.password', { current: c.value, new: n.value, confirm: r.value });
          if (res.code_sent) {
            btn.disabled = false;
            return pwCodeModal(res, { current: c.value, new: n.value, confirm: r.value });
          }
          API.csrf = res.csrf;
          pwDone();
        } catch (x) {
          $('#pwErr').textContent = x.message;
          btn.disabled = false;
        }
      };
      check();
      c.focus();
    },
  };
}
/** "Password Changed" — then back to the login page. */
function pwDone() {
  const out = () => {
    App.me = null;
    App.S = null;
    ui.loginMsg = '';
    ui.loginOk = 'Password changed. Log in with your new password.';
    ui.auth = 'login';
    history.replaceState(null, '', location.pathname);
    render();
  };
  modal(
    '',
    `<div class="done"><div class="done-ic">${IC.check}</div><h2>Password Changed</h2><p>Your password has been updated.</p>
      <div class="done-note">${IC.info}<span>For your security you’ve been logged out on this and every other device. Log in again with your new password.</span></div></div>`,
    [{ label: `${IC.lock} Log In Again`, cls: 'primary red', fn: async () => out() }],
    'done-m'
  );
  // however the window is closed, go to the login page (this session has ended)
  const bg = $$('.modal-bg').pop();
  if (bg) new MutationObserver((m, o) => !document.body.contains(bg) && (o.disconnect(), App.me && out())).observe(document.body, { childList: true, subtree: true });
}
