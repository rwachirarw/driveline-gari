'use strict';

/* ================= SETTINGS (Figma, Dec 2026) =================
   Business Profile, Users & Roles, Sales Rules, Notifications and Lists & Options. Each page keeps
   its own group (cfg.profile, cfg.sales_rules, …), saved with settings.put; the owner saves,
   managers can look. */

const cfg = (k) => (S().cfg || {})[k] || {};
const CFG_DEF = {
  profile: () => ({
    business_name: S().settings.business_name,
    phone: S().settings.phone,
    town: S().settings.location,
    county: 'Uasin Gishu',
    mpesa_on: true,
    acc_format: 'sale',
    bank_on: false,
    cash_on: true,
    footer: `Thank you for choosing ${S().settings.business_name}.`,
    paper: 'a4',
  }),
  sales_rules: () => ({
    installments: true,
    plans: [3, 6, 12],
    min_deposit: S().settings.min_deposit,
    due_day: 'sale',
    late_fee: 2500,
    late_pct: S().settings.loan_penalty_rate,
    grace_days: S().settings.loan_grace_days,
    charge: 'missed',
    overdue_after: 1,
    remind_before: true,
    remind_on: true,
    remind_every: true,
    discount_pct: 3,
    discount_kes: 150000,
    approver: 'owner',
    ap_release: true,
    ap_reverse: true,
    ap_waive: true,
    ap_cancel: true,
    ap_below_cost: false,
    m_mpesa: true,
    m_bank: true,
    m_cash: true,
    m_cheque: false,
    banks: ['KCB', 'Equity', 'NCBA', 'Co-op'],
    sales_target: S().settings.sales_target || '',
  }),
  templates: () => ({ list: SET_TPL.map((t) => ({ ...t })) }),
  alerts: () => ({ overdue: true, payment: true, approval: true, sourced: true, tradein: false, daily: true }),
  lists: () => ({ makes: (typeof MAKES !== 'undefined' ? MAKES : []).map((m) => ({ name: m, show: true, models: [] })), colours: typeof COLOURS !== 'undefined' ? COLOURS.slice() : [], heard: (S().heard_from || []).slice(), locations: ['Main yard'], banks: ['KCB', 'Equity', 'NCBA', 'Co-op'] }),
};
const SET_TPL = [
  { k: 'receipt', t: 'Payment receipt', w: 'After every payment', mode: 'auto', by: ['sms'], body: '{business}: receipt {receipt_no}. Received {amount} from {first_name} for {car_reg}. Balance {balance}. Thank you.' },
  { k: 'reminder', t: 'Payment reminder', w: '3 days before due', mode: 'auto', by: ['sms', 'whatsapp'], body: 'Hello {first_name}, this is {business}. A friendly reminder that {amount_due} for {car_reg} is due on {due_date}. Pay via M-Pesa Paybill {paybill}, Account {sale_no}. Thank you.' },
  { k: 'overdue', t: 'Overdue notice', w: 'When a payment is late', mode: 'auto', by: ['sms', 'whatsapp'], body: 'Hello {first_name}, this is {business}. Your balance of {amount_due} for {car_reg} was due on {due_date}. Kindly pay via M-Pesa Paybill {paybill}, Account {sale_no}, or call {yard_phone}. Thank you.' },
  { k: 'collect', t: 'Car ready for collection', w: 'When handover is set', mode: 'manual', by: ['sms'], body: 'Hello {first_name}, your {car_reg} is ready for collection at {business}. Please bring your ID. Call {yard_phone} for any questions.' },
  { k: 'welcome', t: 'Welcome message', w: 'New customer saved', mode: 'auto', by: ['sms'], body: 'Welcome to {business}, {first_name}! Save this number. Call {yard_phone} whenever you need us.' },
  { k: 'thanks', t: 'Thank you after sale', w: 'Sale completed', mode: 'off', by: ['sms'], body: 'Hello {first_name}, thank you for buying your {car_reg} from {business}. We are here if you need anything.' },
];
const setGet = (k) => ({ ...CFG_DEF[k](), ...cfg(k) });
const setStamp = (k) => {
  const x = cfg(k);
  return x && x._at ? `<div class="slno set-st"><small>Last updated</small><b>${srcDate(x._at.slice(0, 10))} · ${esc(x._by || '')}</b></div>` : '';
};
async function setSave(k, val, msg) {
  const v = { ...val, _at: new Date(Date.now() + 3 * 3600e3).toISOString().slice(0, 19).replace('T', ' '), _by: App.me.name };
  await API.post('settings.put', { key: k, value: v });
  await loadState();
  render();
  toast(msg || 'Settings saved');
}
const setToggle = (name, on, dis) => `<label class="tgl"><input type="checkbox" name="${name}" ${on ? 'checked' : ''} ${dis ? 'disabled' : ''}><i></i></label>`;
const setRO = () => !isOwner();
/** Reads every [name] in a form into an object (checkboxes as true/false). */
function setCollect(root, o) {
  $$('[name]', root).forEach((el) => {
    if (el.dataset.skip) return;
    if (el.type === 'checkbox') o[el.name] = el.checked;
    else if (el.type === 'radio') {
      if (el.checked) o[el.name] = el.value;
    } else o[el.name] = el.value.trim();
  });
  return o;
}
function setFooter(note) {
  return `<div class="src-acts plain"><button type="button" class="btn big" id="setDiscard">Discard</button><span class="grow"></span><small class="muted">${setRO() ? 'Only the owner can change settings.' : note}</small><button type="button" class="btn red big" id="setSave" ${setRO() ? 'disabled' : ''}>${IC.check} Save Changes</button></div>`;
}

/* ---------- Business Profile ---------- */
function viewSetProfile() {
  const p = setGet('profile'),
    inp = (k, label, ph, req, extra = '') => `<label class="sf"><span>${label}${req ? ' <i class="req">*</i>' : ''}</span><input name="${k}" value="${esc(p[k] ?? '')}" placeholder="${esc(ph)}" ${extra} ${setRO() ? 'disabled' : ''}></label>`,
    pay = [p.mpesa_on && p.paybill ? `Pay via M-Pesa Paybill ${esc(p.paybill)}, Acc: Sale No.` : '', p.bank_on && p.bank ? `${esc(p.bank)} ${esc(p.branch || '')} · ${esc(p.bank_acc || '')}` : ''].filter(Boolean);
  return {
    title: 'Business Profile',
    icon: IC.cog,
    sub: 'Yard details that appear on receipts, agreements and customer messages.',
    head: setStamp('profile'),
    html: `<form id="setF" class="slw" autocomplete="off"><div class="slg">
      <div class="panel rh">${panelH(IC.cog, 'Business Details')}<div class="ipb">
        <div class="setlogo"><span>${brandHTML()}</span><div><b>Logo</b><small class="muted">The yard’s word mark, used on receipts</small></div></div>
        ${inp('business_name', 'Business Name', 'e.g. Driveline Motors Eldoret', 1)}
        <div class="sg2">${inp('phone', 'Main Phone', '0700 123 456', 1, 'inputmode="tel"')}${inp('phone2', 'Alternative Phone', 'Optional', 0, 'inputmode="tel"')}</div>
        ${inp('email', 'Email', 'sales@example.co.ke', 1, 'type="email"')}
        ${inp('address', 'Physical Address', 'e.g. Eldoret–Nakuru Highway, Eldoret', 1)}
        <div class="sg2">${inp('town', 'Town', 'Eldoret', 1)}<label class="sf"><span>County <i class="req">*</i></span><select name="county" ${setRO() ? 'disabled' : ''}>${opts(KE_COUNTIES, p.county)}</select></label></div>
        <div class="sg2">${inp('kra', 'KRA PIN', 'e.g. P052218843K', 1, 'autocapitalize="characters"')}${inp('reg_no', 'Business Reg. No.', 'e.g. PVT-7XUY2Q9')}</div>
        <div class="sg2">${inp('po_box', 'P.O. Box', 'e.g. 2011-30100, Eldoret')}${inp('hours', 'Opening Hours', 'Mon – Sat, 8:00 AM – 6:00 PM')}</div>
        <small class="muted">The P.O. Box is printed for the yard on the Sales Agreement.</small>
      </div></div>
      <div class="panel rh">${panelH(IC.office, 'Payment Accounts')}<div class="ipb">
        <div class="setsw"><span><i class="dotc g"></i><b>M-Pesa</b></span>${setToggle('mpesa_on', p.mpesa_on, setRO())}</div>
        <div class="sg2">${inp('paybill', 'Paybill Number', 'e.g. 522522', 1, 'inputmode="numeric"')}${inp('till', 'Till Number', 'Optional', 0, 'inputmode="numeric"')}</div>
        <label class="sf"><span>Account No. Format</span><select name="acc_format" ${setRO() ? 'disabled' : ''}>${opts([['sale', 'Sale No. without dashes, e.g. SAL202600019'], ['phone', 'Customer phone number'], ['id', 'Customer national ID']], p.acc_format)}</select><small class="muted">Customers type this as the Account No. when paying</small></label><hr>
        <div class="setsw"><span><i class="dotc p"></i><b>Bank Account</b></span>${setToggle('bank_on', p.bank_on, setRO())}</div>
        ${inp('bank', 'Bank', 'e.g. KCB Bank Kenya', 1)}${inp('bank_name', 'Account Name', 'e.g. Driveline Motors Ltd', 1)}
        <div class="sg2">${inp('bank_acc', 'Account Number', 'e.g. 1298 4471 02', 1)}${inp('branch', 'Branch', 'e.g. Eldoret Main')}</div><hr>
        <div class="setsw"><span><i class="dotc o"></i><b>Cash</b><small class="muted">Banked daily by the cashier</small></span>${setToggle('cash_on', p.cash_on, setRO())}</div>
      </div></div>
      <div class="panel rh">${panelH(IC.doc, 'Receipt Preview')}<div class="ipb">
        <small class="muted">How the top and bottom of every receipt look</small>
        <div class="rcpt mini"><div class="rcpt-h"><div><b class="brand-r">${esc(p.business_name || '')}</b><small>${esc([p.address, p.town].filter(Boolean).join(', '))}</small><small>${esc([p.phone, p.email].filter(Boolean).join(' · '))}</small>${p.kra ? `<small>KRA PIN ${esc(p.kra)}</small>` : ''}</div><div class="r"><b>RECEIPT</b><span>No. RCP-0000</span></div></div>
          <div class="rcpt-ph"><i></i><i></i><i></i></div><div class="rcpt-tot"><span>Amount Paid</span><b>KES 0,000,000</b></div>
          ${pay.length ? `<p class="rcpt-pay">${pay.join('<br>')}</p>` : ''}<p class="rcpt-ty">${esc(p.footer || '')}</p></div>
        ${inp('footer', 'Receipt Footer Message', 'Thank you for choosing us.')}
        <label class="sf"><span>Paper Size</span><select name="paper" ${setRO() ? 'disabled' : ''}>${opts([['a4', 'A4 (office printer)'], ['a5', 'A5 (half page)']], p.paper)}</select></label>
        <small class="muted set-n">Changes show on receipts issued after saving</small>
      </div></div></div>
      <div class="err" id="setErr"></div>${setFooter('Receipts and messages will use these details from now on.')}</form>`,
    bind: () => setBindPage('profile', p, (o) => {
      const need = [['business_name', 'business name'], ['phone', 'main phone'], ['email', 'email'], ['address', 'physical address'], ['town', 'town'], ['kra', 'KRA PIN']].filter(([k]) => !o[k]).map((x) => x[1]);
      if (o.mpesa_on && !o.paybill) need.push('Paybill number');
      if (o.bank_on && (!o.bank || !o.bank_acc || !o.bank_name)) need.push('bank, account name and number');
      return need.length ? `Please fill in ${need.join(', ')}.` : '';
    }),
  };
}
/** Discard / Save for a settings page whose fields are all inside #setF. */
function setBindPage(key, base, check, extra) {
  $('#setF').onsubmit = (e) => e.preventDefault();
  $('#setDiscard').onclick = () => render();
  $$('#setF input, #setF select').forEach((el) => el.addEventListener('change', () => $('#setF').classList.add('dirty')));
  const btn = $('#setSave');
  if (btn)
    btn.onclick = async () => {
      const o = setCollect($('#setF'), { ...base });
      if (extra) extra(o);
      const m = check ? check(o) : '';
      if (m) return ($('#setErr').textContent = m);
      btn.disabled = true;
      try {
        await setSave(key, o);
      } catch (x) {
        $('#setErr').textContent = x.message;
        btn.disabled = false;
      }
    };
}

/* ---------- Users & Roles ---------- */
const SET_ROLES = { owner: 'Owner', manager: 'Yard Manager', sales: 'Sales Staff' };
const SET_PERMS = [
  ['Vehicle Sourcing', { owner: 'vaea', manager: 'vae', sales: '' }],
  ['Inventory', { owner: 'vae', manager: 'vae', sales: 'v' }],
  ['Sales', { owner: 'vaea', manager: 'vae', sales: 'va' }],
  ['Customers', { owner: 'vae', manager: 'vae', sales: 'va' }],
  ['Payments', { owner: 'vaea', manager: 'va', sales: 'va' }],
  ['Reports', { owner: 'v', manager: 'v', sales: '' }],
  ['Settings', { owner: 'vae', manager: 'v', sales: '' }],
];
const SET_ROLE_PILL = { owner: 'purple', manager: 'bad', sales: 'info' };
const SET_ROLE_SUB = { owner: 'everything, and approves', manager: 'runs the yard day to day', sales: 'sells cars and records payments' };
function setWhen(t) {
  if (!t) return '';
  const d = String(t).slice(0, 10),
    tm = new Date(String(t).replace(' ', 'T')).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
  if (d === S().today) return `Today, ${tm}`;
  if (slDays(d, S().today) === 1) return `Yesterday, ${tm}`;
  return srcDate(d);
}
function viewSettingsUsers() {
  const role = ui.setRole || 'manager',
    q = (ui.setUq || '').toLowerCase(),
    list = ui.setUsers || null;
  if (!list && isOwner())
    API.get('users.list')
      .then((r) => {
        ui.setUsers = Array.isArray(r) ? r : r.users || [];
        render();
      })
      .catch((e) => toast(e.message, true));
  const users = (list || (S().users || []).map((u) => ({ ...u, active: u.active ? 1 : 0 }))).filter((u) => !q || [u.name, u.email, u.phone].join(' ').toLowerCase().includes(q)),
    n = users.filter((u) => u.role === role).length;
  return {
    title: 'Users & Roles',
    icon: IC.people,
    sub: 'Who can log in, and what each role is allowed to see and do.',
    head: setStamp('users'),
    html: `<div class="setg2 sug">
      <div class="panel rh">${panelH(IC.people, 'Staff Users')}
        <div class="setbar subar"><span class="qbox">${IC.search}<input type="search" id="suQ" value="${esc(ui.setUq || '')}" placeholder="Search staff by name or phone…"></span>${isOwner() ? `<button type="button" class="btn red" id="suAdd">${IC.plus} Add User</button>` : ''}</div>
        <table class="tbl sut"><thead><tr><th>Name</th><th>Role</th><th>Last Login</th><th>Active</th><th></th></tr></thead><tbody>${users
          .map(
            (u) => `<tr class="${u.active == 1 ? '' : 'off'}"><td><span class="slcu">${slAvatar(u.name)}<span><b>${esc(u.name)}${u.id === App.me.id ? ' <i class="sutag">You</i>' : ''}${u.active == 1 ? '' : ' <i class="sutag">Disabled</i>'}${u.active == 1 && u.pending == 1 && list ? ' <i class="sutag inv">Invite sent</i>' : u.active == 1 && !u.last_login && u.id !== App.me.id && list ? ' <i class="sutag inv">New</i>' : ''}</b><small class="muted">${esc(u.phone || u.email || '')}</small></span></span></td>
            <td><span class="pill ${SET_ROLE_PILL[u.role] || 'gray'}">${SET_ROLES[u.role] || u.role}</span></td><td class="${u.last_login ? '' : 'o'}">${u.last_login ? setWhen(u.last_login) : u.pending == 1 && u.invited_at ? `Invited ${setWhen(u.invited_at)}` : list ? 'Never logged in' : ''}</td>
            <td>${setToggle('act' + u.id, u.active == 1, !isOwner() || u.id === App.me.id || !list)}</td><td class="c">${isOwner() && list ? `<button type="button" class="ib plain" data-u="${u.id}" title="More" aria-label="More for ${esc(u.name)}">${IC.dots}</button>` : ''}</td></tr>`
          )
          .join('')}</tbody></table>
        ${
          App.mail
            ? `<div class="ipb pwcset"><b>${IC.mail} Confirm password changes with an e-mailed code</b><small class="muted">Before a password changes, a 6-digit code is e-mailed to the account and must be entered.</small>
          <div class="rchips">${[['managers', 'Owner & Yard Manager'], ['all', 'All users'], ['off', 'Off']].map(([k, l]) => `<button type="button" class="${App.pwCode === k ? 'on' : ''}" data-pwc="${k}" ${isOwner() ? '' : 'disabled'}>${l}</button>`).join('')}</div></div>`
            : ''
        }
        <div class="ipb"><div class="hint info">${App.mail ? 'New users get an e-mail link to choose their own password. Everyone gets an e-mail when their password changes.' : 'New users log in with their e-mail and the first password you set, then must choose their own.'} Disabled users keep their history.</div></div>
      </div>
      <div class="panel rh">${panelH(IC.shieldCheck, 'Role Permissions')}
        <div class="ipb"><div class="rchips">${Object.entries(SET_ROLES).map(([k, l]) => `<button type="button" class="${role === k ? 'on' : ''}" data-role="${k}">${l}</button>`).join('')}</div>
        <small class="muted">${SET_ROLES[role]} · ${pl(n, 'user')} · ${SET_ROLE_SUB[role]}</small></div>
        <table class="tbl perm"><thead><tr><th>Module</th><th class="c">View</th><th class="c">Add</th><th class="c">Edit</th><th class="c">Approve</th></tr></thead><tbody>${SET_PERMS.map(
          ([m, r]) => `<tr class="${r[role] ? '' : 'dim'}"><td>${m}</td>${'vaea'.split('').map((_, i) => `<td class="c"><span class="ck ${r[role][i] ? 'on' : ''}">${r[role][i] ? IC.check : ''}</span></td>`).join('')}</tr>`
        ).join('')}</tbody></table>
        <div class="ipb"><b>Needs the owner’s approval</b>
        <ul class="setap"><li>${IC.shield} Reversing a payment</li><li>${IC.shield} Sales and payments recorded by staff</li><li>${IC.shield} Releasing a car before full payment</li><li>${IC.shield} Selling below the lowest price</li></ul></div>
      </div></div>
      <div class="src-acts plain"><span class="grow"></span><small class="muted">Changes apply the next time each user logs in.</small></div>`,
    bind: () => {
      $('#suQ').onsearch = $('#suQ').onchange = (e) => {
        ui.setUq = e.target.value;
        render();
      };
      $$('[data-role]').forEach(
        (b) =>
          (b.onclick = () => {
            ui.setRole = b.dataset.role;
            render();
          })
      );
      if ($('#suAdd')) $('#suAdd').onclick = () => setUserModal(null);
      $$('[data-pwc]').forEach(
        (b) =>
          (b.onclick = async () => {
            if (b.classList.contains('on')) return;
            try {
              await API.post('settings.pw_code', { mode: b.dataset.pwc });
              App.pwCode = b.dataset.pwc;
              render();
              toast(b.dataset.pwc === 'off' ? 'Password changes no longer need a code' : `Code required for ${b.textContent.toLowerCase()}`);
            } catch (x) {
              toast(x.message, true);
            }
          })
      );
      $$('[name^="act"]').forEach(
        (c) =>
          (c.onchange = async () => {
            const u = users.find((x) => x.id === +c.name.slice(3));
            try {
              await API.post('users.save', { id: u.id, name: u.name, email: u.email, phone: u.phone || '', role: u.role, password: '', active: c.checked ? 1 : '' });
              ui.setUsers = null;
              await loadState();
              render();
              toast(`${esc(u.name)} ${c.checked ? 'can log in again' : 'is disabled'}`);
            } catch (x) {
              c.checked = !c.checked;
              toast(x.message, true);
            }
          })
      );
      $$('[data-u]').forEach(
        (b) =>
          (b.onclick = (e) => {
            e.stopPropagation();
            const u = users.find((x) => x.id === +b.dataset.u);
            $$('.smenu').forEach((m) => m.remove());
            const m = document.createElement('div');
            m.className = 'smenu';
            m.innerHTML = `<button type="button" data-a="edit">${IC.edit} Edit user</button>${
              App.mail && u.id !== App.me.id && u.active == 1 ? `<button type="button" data-a="link">${IC.mail} ${u.pending == 1 ? 'Resend invitation' : 'E-mail a reset link'}</button>` : ''
            }<button type="button" data-a="pw">${IC.key} Set a new password</button>`;
            document.body.appendChild(m);
            const r = b.getBoundingClientRect();
            m.style.top = r.bottom + window.scrollY + 4 + 'px';
            m.style.left = Math.max(8, r.right + window.scrollX - 230) + 'px';
            const off = (ev) => {
              if (!m.contains(ev.target)) {
                m.remove();
                document.removeEventListener('mousedown', off);
              }
            };
            setTimeout(() => document.addEventListener('mousedown', off), 0);
            m.onclick = (ev) => {
              const a = ev.target.closest('[data-a]');
              if (!a) return;
              m.remove();
              if (a.dataset.a === 'link') return setLinkModal(u);
              setUserModal(u, a.dataset.a === 'pw');
            };
          })
      );
    },
  };
}
/** E-mail a user a one-time link: a fresh invitation if they never set a password, otherwise a reset. */
function setLinkModal(u) {
  const inv = u.pending == 1;
  modal(
    `<span class="mh-ic">${IC.mail}</span><span class="mh-t"><b>${inv ? 'Resend Invitation' : 'E-mail a Reset Link'}</b><small>${esc(u.name)}</small></span>`,
    `<p>We’ll e-mail <b>${esc(u.email || '')}</b> a one-time link to ${inv ? 'choose their password' : 'set a new password'}. It expires in 24 hours.</p>
      <div class="hint info">${IC.info} ${inv ? 'Any earlier invitation link stops working.' : 'Their current password keeps working until they use the link. You never see the new password.'}</div>`,
    [
      { label: 'Cancel', cls: 'f-left' },
      {
        label: `${IC.send || IC.mail} Send Link`,
        cls: 'primary red',
        fn: async () => {
          await API.post('users.send_link', { id: u.id });
          ui.setUsers = null;
          await loadState();
          render();
          toast(`Link sent to ${esc(u.email || u.name)}`);
        },
      },
    ]
  );
}
function setUserModal(u, pwOnly) {
  modal(
    `<span class="mh-ic">${IC.user}</span><span class="mh-t"><b>${u ? 'Edit User' : 'Add User'}</b><small>${u ? esc(u.email || '') : 'They log in with this email'}</small></span>`,
    `<div class="sg2 cqa">
      <label class="field"><span>Full Name <i class="req">*</i></span><input id="uN" value="${esc(u ? u.name : '')}"></label>
      <label class="field"><span>Email <i class="req">*</i></span><input id="uE" type="email" value="${esc(u ? u.email || '' : '')}"></label>
      <label class="field"><span>Phone</span><input id="uP" inputmode="tel" value="${esc(u ? u.phone || '' : '')}"></label>
      <label class="field"><span>Role <i class="req">*</i></span><select id="uR">${opts(Object.entries(SET_ROLES), u ? u.role : 'sales')}</select></label>
      ${
        !u && App.mail
          ? `<div class="field upw"><span>Password <i class="req">*</i></span><div class="upw-o">
          <label><input type="radio" name="uMode" value="link" checked><span><b>E-mail them a link (recommended)</b><small class="muted">They choose their own password. The link expires in 24 hours.</small></span></label>
          <label><input type="radio" name="uMode" value="manual"><span><b>Set a first password myself</b><small class="muted">For staff without e-mail. They must change it at first login.</small></span></label></div></div>`
          : ''
      }
      <label class="field ${pwOnly ? 'hl' : ''}" id="uWf" ${!u && App.mail ? 'hidden' : ''}><span>${u ? 'New Password (leave blank to keep)' : 'First Password <i class="req">*</i>'}</span><span class="pwin">${IC.lock}<input id="uW" type="password" autocomplete="new-password" placeholder="At least 8 characters"><button type="button" class="lg-eye" data-eye="uW" aria-label="Show password">${IC.eye}</button></span><small class="muted">${u && u.id === App.me.id ? 'You’ll be logged out and log in with the new password.' : `They must change it the first time they log in.${u && App.mail ? ' They’ll get an e-mail saying it was changed.' : ''}`}</small></label>
      <div class="field"><span>&nbsp;</span><label class="setsw box"><span><b>Account active</b><small class="muted">Turn off to stop this user logging in</small></span>${setToggle('uActive', !u || u.active == 1).replace('name="uActive"', 'name="uActive" id="uA"')}</label></div></div>`,
    [
      { label: 'Cancel', cls: 'f-left' },
      {
        label: `${IC.check} Save User`,
        cls: 'primary red',
        fn: async (bg) => {
          if (dupBlocked(bg)) throw new Error(dupBlocked(bg));
          const mode = $('[name="uMode"]:checked', bg)?.value || 'manual';
          const res = await API.post('users.save', { id: u ? u.id : '', name: $('#uN', bg).value, email: $('#uE', bg).value, phone: $('#uP', bg).value, role: $('#uR', bg).value, password: mode === 'link' ? '' : $('#uW', bg).value, pw_mode: u ? '' : mode, active: $('#uA', bg).checked ? 1 : '' });
          ui.setUsers = null;
          await loadState();
          render();
          toast(res && res.invited ? `Invitation sent to ${esc($('#uE', bg).value.trim())}` : 'User saved');
        },
      },
    ],
    'wide'
  );
  const bg = $$('.modal-bg').pop();
  $$('[data-eye]', bg).forEach(
    (b) =>
      (b.onclick = () => {
        const p = $('#' + b.dataset.eye, bg),
          show = p.type === 'password';
        p.type = show ? 'text' : 'password';
        b.innerHTML = show ? IC.eyeOff : IC.eye;
        b.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
      })
  );
  $$('[name="uMode"]', bg).forEach(
    (r) =>
      (r.onchange = () => {
        $('#uWf', bg).hidden = r.value === 'link' && r.checked;
        if (!$('#uWf', bg).hidden) $('#uW', bg).focus();
      })
  );
  dupWatch(bg, {
    uP: (v) => {
      const o = (ui.setUsers || S().users || []).find((x) => (!u || x.id !== u.id) && dupKey(x.phone) && dupKey(x.phone) === dupKey(v));
      return o ? { kind: 'warn', msg: `<b>${esc(o.name)}</b> already uses this phone number.` } : null;
    },
    uE: (v) => {
      const o = (ui.setUsers || []).find((x) => (!u || x.id !== u.id) && String(x.email || '').toLowerCase() === v.trim().toLowerCase());
      return o ? { kind: 'bad', msg: `<b>${esc(o.name)}</b> already logs in with this email.` } : null;
    },
  });
}

/* ---------- Sales Rules ---------- */
function viewSettingsRules() {
  const r = setGet('sales_rules'),
    ro = setRO() ? 'disabled' : '',
    num = (k, unit, ph = '', pre = '') => `<span class="kes">${pre ? `<b>${pre}</b>` : ''}<input name="${k}" inputmode="decimal" value="${esc(r[k] ?? '')}" placeholder="${ph}" ${ro}>${unit ? `<small>${unit}</small>` : ''}</span>`,
    sw = (k, t, d) => `<div class="setsw box"><span><b>${t}</b><small class="muted">${d}</small></span>${setToggle(k, r[k], setRO())}</div>`,
    S_ = S(),
    nextNo = (list) => Math.max(0, ...list.map((x) => x.id)) + 1,
    rows = [
      ['Sale', `SAL-${S_.today.slice(0, 4)}-`, String(nextNo(S_.sales || [])).padStart(5, '0')],
      ['Receipt', 'RCP-', String(nextNo((S_.sales || []).flatMap((s) => s.payments))).padStart(4, '0')],
      ['Customer', 'CUS-', String(nextNo(S_.customers || [])).padStart(5, '0')],
      ['Stock (Inventory)', 'INV-', String(nextNo(S_.cars || [])).padStart(5, '0')],
      ['Sourcing', `SRC-${S_.today.slice(0, 4)}-`, String(nextNo(S_.sourcings || [])).padStart(6, '0')],
    ];
  return {
    title: 'Sales Rules',
    icon: IC.shield,
    sub: 'The limits and defaults that New Sale, Record Payment and reminders follow.',
    head: setStamp('sales_rules'),
    html: `<form id="setF" class="slw" autocomplete="off"><div class="slg">
      <div class="panel rh">${panelH(IC.list, 'Installments')}<div class="ipb">
        <div class="setsw"><b>Allow installment sales</b>${setToggle('installments', r.installments, setRO())}</div>
        <div class="sf"><span>Plan Lengths Offered <i class="req">*</i></span><span class="setpl">${[3, 6, 9, 12, 18, 24].map((m) => `<label class="${r.plans.includes(m) ? 'on' : ''}"><input type="checkbox" data-skip="1" data-plan="${m}" ${r.plans.includes(m) ? 'checked' : ''} ${ro}>${m} mo</label>`).join('')}</span></div>
        <div class="sg2"><label class="sf"><span>Minimum Deposit <i class="req">*</i></span>${num('min_deposit', '%')}</label><label class="sf"><span>Due Day</span><select name="due_day" ${ro}>${opts([['sale', 'Sale date'], ['first', '1st of the month'], ['fifth', '5th of the month']], r.due_day)}</select></label></div><hr>
        <b>Late Payments</b>
        <div class="sg2"><label class="sf"><span>Late Fee <i class="req">*</i></span>${num('late_fee', 'flat', '0', 'KES')}</label><label class="sf"><span>Grace Period</span>${num('grace_days', 'days')}</label></div>
        <div class="sg2"><label class="sf"><span>Charge Late Fee</span><select name="charge" ${ro}>${opts([['missed', 'Once per missed installment'], ['monthly', 'Every month while overdue']], r.charge)}</select></label><label class="sf"><span>Or a rate</span>${num('late_pct', '% / month')}</label></div>
        <label class="sf"><span>Mark as Overdue After</span><select name="overdue_after" ${ro}>${opts([['1', '1 day past due date'], ['3', '3 days past due date'], ['7', '7 days past due date']], String(r.overdue_after))}</select></label><hr>
        <b>Reminders</b>
        <label class="pychk"><input type="checkbox" name="remind_before" ${r.remind_before ? 'checked' : ''} ${ro}> Before due date: 3 days</label><label class="pychk"><input type="checkbox" name="remind_on" ${r.remind_on ? 'checked' : ''} ${ro}> On the due date</label><label class="pychk"><input type="checkbox" name="remind_every" ${r.remind_every ? 'checked' : ''} ${ro}> Every 3 days while overdue</label>
      </div></div>
      <div class="panel rh">${panelH(IC.shield, 'Discounts & Approvals')}<div class="ipb">
        <div class="sg2"><label class="sf"><span>Staff Discount Limit <i class="req">*</i></span>${num('discount_pct', '%')}</label><label class="sf"><span>Or up to</span>${num('discount_kes', '', '0', 'KES')}</label></div>
        <small class="muted">Whichever is lower. Above this needs approval.</small>
        <label class="sf"><span>Discounts Above the Limit Approved By <i class="req">*</i></span><select name="approver" ${ro}>${opts([['owner', 'Owner'], ['manager', 'Yard Manager']], r.approver)}</select></label><hr>
        <b>Always Ask for Approval</b>
        ${sw('ap_release', 'Release car before full payment', 'Installment or bank sales')}${sw('ap_reverse', 'Reverse a payment', 'Wrong amount or customer')}${sw('ap_waive', 'Waive a late fee', 'Customer goodwill')}${sw('ap_cancel', 'Cancel a completed sale', 'Refund handled separately')}${sw('ap_below_cost', 'Sell below cost price', 'Cost from sourcing record')}
        <div class="hint warn">${IC.info} Approvals wait for the owner in the notification bell.</div>
        <label class="sf"><span>Monthly Sales Target</span>${num('sales_target', '', 'e.g. 60000000', 'KES')}<small class="muted">Shown on the Sales Dashboard</small></label>
      </div></div>
      <div class="panel rh">${panelH(IC.list, 'Numbering & Methods')}<div class="ipb">
        <b>Record Numbers</b><table class="tbl setno"><thead><tr><th>Record</th><th>Prefix</th><th class="r">Next No.</th></tr></thead><tbody>${rows.map(([a, b, c]) => `<tr><td>${a}</td><td><span class="pfx">${b}</span></td><td class="r"><b class="r">${c}</b></td></tr>`).join('')}</tbody></table>
        <b>Payment Methods Offered</b>
        ${[['m_mpesa', 'M-Pesa', 'g'], ['m_bank', 'Bank transfer', 'p'], ['m_cash', 'Cash', 'o'], ['m_cheque', 'Cheque', 'gray']].map(([k, l, c]) => `<div class="setsw"><span><i class="dotc ${c}"></i>${l}</span>${setToggle(k, r[k], setRO())}</div>`).join('')}
        <b>Partner Banks (Financer)</b><div class="setbanks">${r.banks.map((b, i) => `<span class="pill purple">${esc(b)}${setRO() ? '' : `<a href="#" data-rmb="${i}">×</a>`}</span>`).join('')}${setRO() ? '' : '<a href="#" id="addBank" class="pill gray">+ Add</a>'}</div>
      </div></div></div>
      <div class="err" id="setErr"></div>${setFooter('New rules apply to sales and payments made after saving.')}</form>`,
    bind: () => {
      $$('[data-plan]').forEach((c) => (c.onchange = () => c.parentNode.classList.toggle('on', c.checked)));
      $$('[data-rmb]').forEach(
        (a) =>
          (a.onclick = (e) => {
            e.preventDefault();
            r.banks.splice(+a.dataset.rmb, 1);
            ui.setRules = r;
            a.parentNode.remove();
          })
      );
      if ($('#addBank'))
        $('#addBank').onclick = (e) => {
          e.preventDefault();
          const n = prompt('Bank or financer name');
          if (n && n.trim()) {
            r.banks.push(n.trim());
            e.target.insertAdjacentHTML('beforebegin', `<span class="pill purple">${esc(n.trim())}</span>`);
          }
        };
      setBindPage(
        'sales_rules',
        r,
        (o) => (!o.plans.length && o.installments ? 'Offer at least one plan length.' : o.min_deposit === '' ? 'Enter the minimum deposit.' : ''),
        (o) => {
          o.plans = $$('[data-plan]').filter((c) => c.checked).map((c) => +c.dataset.plan);
          o.banks = r.banks;
          ['min_deposit', 'late_fee', 'late_pct', 'grace_days', 'discount_pct', 'discount_kes', 'sales_target'].forEach((k) => (o[k] = o[k] === '' ? '' : num_(o[k])));
          o.overdue_after = +o.overdue_after;
        }
      );
    },
  };
}
const num_ = (v) => Number(String(v).replace(/[^\d.]/g, '')) || 0;

/* ---------- Notifications ---------- */
function viewSettingsNotify() {
  const t = setGet('templates'),
    al = setGet('alerts'),
    list = t.list,
    cur = list.find((x) => x.k === ui.setTpl) || list.find((x) => x.k === 'overdue') || list[0],
    prof = setGet('profile'),
    ex = slList().find((s) => num(s.balance) > 0) || slList()[0],
    c = ex ? car(ex.car_id) || {} : {},
    fill = (b) =>
      b
        .replace(/\{first_name\}/g, ex ? ex.buyer_name.split(' ')[0] : 'Peter')
        .replace(/\{amount_due\}|\{amount\}|\{balance\}/g, ex ? KES(ex.balance) : 'KES 860,000')
        .replace(/\{car_reg\}/g, c.plate || 'KDB 552T')
        .replace(/\{due_date\}/g, ex && ex.next_due ? srcDate(ex.next_due) : srcDate(S().today))
        .replace(/\{sale_no\}/g, ex ? ex.ref.replace(/-/g, '') : 'SAL202600017')
        .replace(/\{receipt_no\}/g, 'RCP-0415')
        .replace(/\{paybill\}/g, prof.paybill || '—')
        .replace(/\{yard_phone\}/g, prof.phone || S().settings.phone || '')
        .replace(/\{business\}/g, prof.business_name || App.business),
    n = cur.body.length,
    fields = ['first_name', 'amount_due', 'car_reg', 'due_date', 'sale_no', 'paybill', 'yard_phone', 'business'],
    alertRow = (k, t2, who) => `<div class="setsw"><span><b>${t2}</b><small class="muted">→ ${who}</small></span>${setToggle('al_' + k, al[k], setRO())}</div>`;
  return {
    title: 'Notifications',
    icon: IC.bell,
    sub: 'Messages sent to customers, alerts sent to staff, and the SMS account.',
    head: setStamp('templates'),
    html: `<form id="setF" class="slw" autocomplete="off"><div class="slg ntg">
      <div class="panel rh">${panelH(IC.chat, 'Message Templates')}<div class="ipb">
        <small class="muted">Used by Contact and receipts</small>
        ${list.map((x) => `<button type="button" class="nttpl ${x === cur ? 'on' : ''}" data-tpl="${x.k}"><span><b>${esc(x.t)}</b><small>${esc(x.w)}</small></span><i class="pill ${x.mode === 'auto' ? 'good' : x.mode === 'manual' ? 'info' : 'gray'} sm">${{ auto: 'Auto', manual: 'Manual', off: 'Off' }[x.mode]}</i></button>`).join('')}
      </div></div>
      <div class="panel rh">${panelH(IC.edit, 'Edit: ' + esc(cur.t))}<div class="ipb">
        <div class="sf"><span>Send By <i class="req">*</i></span><span class="setpl">${[['sms', 'SMS'], ['whatsapp', 'WhatsApp'], ['email', 'Email']].map(([k, l]) => `<label class="${cur.by.includes(k) ? 'on' : ''}"><input type="checkbox" data-skip="1" data-by="${k}" ${cur.by.includes(k) ? 'checked' : ''} ${setRO() ? 'disabled' : ''}>${l}</label>`).join('')}</span></div>
        <div class="sg2"><label class="sf"><span>When to Send</span><input data-skip="1" id="ntW" value="${esc(cur.w)}" ${setRO() ? 'disabled' : ''}></label><label class="sf"><span>Mode</span><select data-skip="1" id="ntM" ${setRO() ? 'disabled' : ''}>${opts([['auto', 'Auto'], ['manual', 'Manual'], ['off', 'Off']], cur.mode)}</select></label></div>
        <label class="sf"><span>Message <i class="req">*</i></span><textarea data-skip="1" id="ntB" rows="5" ${setRO() ? 'disabled' : ''}>${esc(cur.body)}</textarea><small class="muted r-al" id="ntN">${n} characters · ${Math.max(1, Math.ceil(n / 160))} SMS</small></label>
        <small class="muted">Insert field</small><div class="ntf">${fields.map((f) => `<button type="button" data-f="${f}">{${f}}</button>`).join('')}</div>
        <div class="sfh2"><b>Preview</b><small class="muted">${ex ? `Using ${esc(ex.buyer_name)} · ${esc(ex.ref)}` : 'Sample customer'}</small></div>
        <div class="ntprev"><p id="ntP">${esc(fill(cur.body))}</p></div>
      </div></div>
      <div class="panel rh">${panelH(IC.bell, 'Staff Alerts & SMS')}<div class="ipb">
        <b>Alert staff when…</b>
        ${alertRow('overdue', 'A payment goes overdue', 'Yard Manager')}${alertRow('payment', 'A payment is recorded', 'Owner')}${alertRow('approval', 'An approval is needed', 'Owner')}${alertRow('sourced', 'A sourced car arrives', 'Yard Manager')}${alertRow('tradein', 'A trade-in needs valuing', 'Yard Manager')}${alertRow('daily', 'Daily summary at 7 PM', 'Owner')}
        <small class="muted">Alerts show in the notification bell.</small><hr>
        <b>SMS Account</b>
        <div class="hint warn">${IC.info} No SMS account is connected yet, so messages open on your phone (SMS or WhatsApp) with the text ready. Automatic SMS needs a provider such as Africa’s Talking; ask Shilingi Labs to connect one.</div>
        <label class="sf"><span>Sender Name</span><input name="sender" value="${esc(al.sender || 'DRIVELINE')}" maxlength="11" ${setRO() ? 'disabled' : ''}></label>
      </div></div></div>
      <div class="err" id="setErr"></div>${setFooter('Template changes apply to the next message sent.')}</form>`,
    bind: () => {
      const body = $('#ntB'),
        upd = () => {
          cur.body = body.value;
          cur.w = $('#ntW').value;
          cur.mode = $('#ntM').value;
          cur.by = $$('[data-by]').filter((x) => x.checked).map((x) => x.dataset.by);
          $('#ntP').textContent = fill(cur.body);
          $('#ntN').textContent = `${cur.body.length} characters · ${Math.max(1, Math.ceil(cur.body.length / 160))} SMS`;
          ui.setTplDraft = t;
        };
      if (ui.setTplDraft) Object.assign(t, ui.setTplDraft);
      body.oninput = upd;
      $('#ntW').oninput = $('#ntM').onchange = upd;
      $$('[data-by]').forEach((x) => (x.onchange = () => (x.parentNode.classList.toggle('on', x.checked), upd())));
      $$('[data-f]').forEach(
        (b) =>
          (b.onclick = () => {
            const p = body.selectionStart || body.value.length;
            body.value = body.value.slice(0, p) + `{${b.dataset.f}}` + body.value.slice(p);
            upd();
            body.focus();
          })
      );
      $$('[data-tpl]').forEach(
        (b) =>
          (b.onclick = () => {
            upd();
            ui.setTpl = b.dataset.tpl;
            render();
          })
      );
      $('#setF').onsubmit = (e) => e.preventDefault();
      $('#setDiscard').onclick = () => {
        ui.setTplDraft = null;
        render();
      };
      const btn = $('#setSave');
      if (btn)
        btn.onclick = async () => {
          upd();
          if (list.some((x) => !x.body.trim())) return ($('#setErr').textContent = 'A message cannot be empty.');
          btn.disabled = true;
          try {
            const a = { ...al };
            Object.keys(CFG_DEF.alerts()).forEach((k) => (a[k] = $(`[name="al_${k}"]`).checked));
            a.sender = $('[name="sender"]').value.trim().toUpperCase();
            await API.post('settings.put', { key: 'alerts', value: a });
            ui.setTplDraft = null;
            await setSave('templates', { list }, 'Notifications saved');
          } catch (x) {
            $('#setErr').textContent = x.message;
            btn.disabled = false;
          }
        };
    },
  };
}

/* ---------- Lists & Options ---------- */
const SET_LISTS = {
  makes: ['Car Makes & Models', 'makes and models'],
  colours: ['Colours', 'colours'],
  heard: ['How They Heard About Us', 'sources'],
  locations: ['Yard Locations', 'locations'],
  banks: ['Partner Banks', 'banks'],
};
function viewSettingsLists() {
  const L = setGet('lists'),
    k = ui.setList || 'makes',
    makes = L.makes,
    mk = makes.find((m) => m.name === ui.setMake) || makes[0],
    stock = (pred) => invCars().filter((c) => c.status !== 'sold' && pred(c)).length,
    count = (key) => (key === 'makes' ? `${makes.length} makes · ${sum(makes.map((m) => (m.models || []).length))} models` : `${(L[key] || []).length} items`);
  return {
    title: 'Lists & Options',
    icon: IC.list,
    sub: 'The choices that appear in dropdowns across the system.',
    head: setStamp('lists'),
    html: `<form id="setF" class="slw" autocomplete="off"><div class="slg lsg">
      <div class="panel rh">${panelH(IC.list, 'Lists')}<div class="ipb">${Object.entries(SET_LISTS)
        .map(([key, [t]]) => `<button type="button" class="nttpl ${key === k ? 'on' : ''}" data-l="${key}"><span><b>${t}</b><small>${count(key)}</small></span>${IC.chevR}</button>`)
        .join('')}</div></div>
      ${
        k === 'makes'
          ? `<div class="panel rh">${panelH(IC.car, 'Car Makes')}<div class="ipb">
              ${setRO() ? '' : `<div class="setbar"><input id="lsNew" placeholder="Add a make, e.g. Isuzu"><button type="button" class="btn red sm" id="lsAdd">Add</button></div>`}
              ${makes.map((m, i) => `<div class="lsrow ${m === mk ? 'on' : ''}" data-mk="${esc(m.name)}"><span><b>${esc(m.name)}</b><small class="muted">${(m.models || []).length} models · ${stock((c) => c.make === m.name)} in stock</small></span>${setToggle('mk' + i, m.show !== false, setRO())}</div>`).join('')}
              <small class="muted">Turn off to hide a make without deleting it.</small></div></div>
            <div class="panel rh">${panelH(IC.car, esc(mk ? mk.name : '') + ' Models')}<div class="ipb">
              ${setRO() || !mk ? '' : `<div class="setbar"><input id="lmNew" placeholder="Add a ${esc(mk.name)} model…"><select id="lmBody">${opts(['SUV', 'Saloon', 'Hatchback', 'Station Wagon', 'Pickup', 'Van', 'Minivan'], 'SUV')}</select><button type="button" class="btn red sm" id="lmAdd">Add</button></div>`}
              <table class="tbl lsm"><thead><tr><th>Model</th><th>Body Type</th><th class="c">In Stock</th><th class="c">Show</th></tr></thead><tbody>${(mk ? mk.models || [] : []).map((x, i) => `<tr><td><b>${esc(x.name)}</b></td><td class="muted">${esc(x.body || '')}</td><td class="c">${stock((c) => c.make === mk.name && c.model === x.name)}</td><td class="c">${setToggle('md' + i, x.show !== false, setRO())}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">No models listed yet. Models typed on forms still work.</td></tr>'}</tbody></table></div></div>`
          : `<div class="panel rh lswide">${panelH(IC.list, SET_LISTS[k][0])}<div class="ipb">
              ${setRO() ? '' : `<div class="setbar"><input id="lsNew" placeholder="Add to ${SET_LISTS[k][1]}…"><button type="button" class="btn red sm" id="lsAdd">Add</button></div>`}
              <ul class="lsl">${(L[k] || []).map((x, i) => `<li><span>${esc(x)}</span>${setRO() ? '' : `<button type="button" class="ib sm" data-rm="${i}" title="Remove">${IC.x}</button>`}</li>`).join('') || '<li class="muted">Nothing here yet.</li>'}</ul></div></div>`
      }</div>
      <div class="err" id="setErr"></div>${setFooter('New items appear in dropdowns straight away.')}</form>`,
    bind: () => {
      const keep = () => (ui.setListsDraft = L);
      if (ui.setListsDraft) Object.assign(L, ui.setListsDraft);
      $$('[data-l]').forEach(
        (b) =>
          (b.onclick = () => {
            keep();
            ui.setList = b.dataset.l;
            render();
          })
      );
      $$('[data-mk]').forEach(
        (r) =>
          (r.onclick = (e) => {
            if (e.target.closest('.tgl')) return;
            keep();
            ui.setMake = r.dataset.mk;
            render();
          })
      );
      $$('[name^="mk"]').forEach((c) => (c.onchange = () => ((makes[+c.name.slice(2)].show = c.checked), keep())));
      $$('[name^="md"]').forEach((c) => (c.onchange = () => ((mk.models[+c.name.slice(2)].show = c.checked), keep())));
      if ($('#lsAdd'))
        $('#lsAdd').onclick = () => {
          const v = $('#lsNew').value.trim();
          if (!v) return;
          if (k === 'makes') {
            if (!makes.some((m) => m.name.toLowerCase() === v.toLowerCase())) makes.push({ name: v, show: true, models: [] });
          } else if (!(L[k] || []).includes(v)) (L[k] = L[k] || []).push(v);
          keep();
          render();
        };
      if ($('#lmAdd'))
        $('#lmAdd').onclick = () => {
          const v = $('#lmNew').value.trim();
          if (!v) return;
          mk.models = mk.models || [];
          if (!mk.models.some((x) => x.name.toLowerCase() === v.toLowerCase())) mk.models.push({ name: v, body: $('#lmBody').value, show: true });
          keep();
          render();
        };
      $$('[data-rm]').forEach(
        (b) =>
          (b.onclick = () => {
            L[k].splice(+b.dataset.rm, 1);
            keep();
            render();
          })
      );
      $('#setF').onsubmit = (e) => e.preventDefault();
      $('#setDiscard').onclick = () => {
        ui.setListsDraft = null;
        render();
      };
      const btn = $('#setSave');
      if (btn)
        btn.onclick = async () => {
          btn.disabled = true;
          try {
            ui.setListsDraft = null;
            await setSave('lists', L, 'Lists saved');
          } catch (x) {
            $('#setErr').textContent = x.message;
            btn.disabled = false;
          }
        };
    },
  };
}

/* Saved lists and rules feed the rest of the app: makes, colours, sources, methods, plans, banks. */
function cfgApply() {
  const L = cfg('lists'),
    R = cfg('sales_rules');
  try {
    if (L.makes && L.makes.length && typeof MAKES !== 'undefined') {
      MAKES.length = 0;
      L.makes.filter((m) => m.show !== false).forEach((m) => MAKES.push(m.name));
    }
    if (L.colours && L.colours.length && typeof COLOURS !== 'undefined') {
      COLOURS.length = 0;
      L.colours.forEach((c) => COLOURS.push(c));
    }
    if (L.heard && L.heard.length) S().heard_from = L.heard;
    if (R.m_mpesa !== undefined) {
      SL_METHODS.length = 0;
      [['mpesa', 'M-Pesa', R.m_mpesa], ['bank', 'Bank Transfer', R.m_bank], ['cash', 'Cash', R.m_cash], ['cheque', 'Cheque', R.m_cheque]].forEach(([k, l, on]) => on && SL_METHODS.push([k, l]));
      if (!SL_METHODS.length) SL_METHODS.push(['cash', 'Cash']);
    }
  } catch (e) {}
}
