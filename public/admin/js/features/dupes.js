'use strict';

/* ================= Duplicate checks while typing (Dec 2026) =================
   A detail that can belong to one record only (a vehicle's registration, chassis, engine or
   logbook number; a customer's National ID or KRA PIN) shows a red note and blocks saving.
   A detail that is often shared (a phone number, a seller who sold to the yard before) shows a
   note with a one-click "use these details". The server checks the blocking ones again on save. */

const dupKey = (v) =>
  String(v ?? '')
    .replace(/[^A-Za-z0-9]/g, '')
    .toUpperCase();
/** The note under a field: kind 'bad' blocks saving, 'warn' only informs. */
function dupNote(input, hit) {
  const box = input.closest('.sf, .field, label') || input.parentNode;
  let n = box.querySelector(':scope > .dupn');
  if (!hit) {
    if (n) n.remove();
    box.classList.remove('dupbad');
    return;
  }
  if (!n) {
    n = document.createElement('small');
    box.appendChild(n);
  }
  n.className = 'dupn ' + hit.kind;
  n.innerHTML = `${hit.kind === 'bad' ? IC.warn : IC.info}<span>${hit.msg}${hit.act ? ` <a href="#">${esc(hit.act.label)}</a>` : ''}</span>`;
  box.classList.toggle('dupbad', hit.kind === 'bad');
  if (hit.act)
    n.querySelector('a').onclick = (e) => {
      e.preventDefault();
      hit.act.fn();
    };
}
/** Watches fields: specs = { fieldName: (value) => hit | null }. */
function dupWatch(root, specs) {
  Object.entries(specs).forEach(([name, find]) => {
    const el = $(`[name="${name}"]`, root) || $('#' + name, root);
    if (!el) return;
    let t;
    const run = () => dupNote(el, dupKey(el.value).length >= 3 ? find(el.value) : null);
    el.addEventListener('input', () => {
      clearTimeout(t);
      t = setTimeout(run, 450);
    });
    el.addEventListener('change', run);
    if (el.value) run();
  });
}
/** A message for the first blocking duplicate in the form, or ''. */
function dupBlocked(root) {
  const b = $('.dupbad .dupn', root);
  return b ? b.querySelector('span').textContent.replace(/ (View|Use) .*$/, '') : '';
}

/* ---- vehicles ---- */
const DUP_CAR = { plate: 'Registration', chassis: 'Chassis number', engine_no: 'Engine number', logbook_no: 'Logbook number' };
function dupCar(field, v, self = {}) {
  const k = dupKey(v),
    c = (S().cars || []).find((x) => x.status !== 'sold' && x.id !== self.car_id && dupKey(x[field]) === k);
  if (c)
    return {
      kind: 'bad',
      msg: `${DUP_CAR[field]} ${esc(v)} is already in the register: ${esc(c.plate || '')} ${esc(invName(c))} (${esc(c.stock_no || '')}).`,
      act: { label: 'View vehicle', fn: () => invGo('inventory-vehicle', c.id) },
    };
  const s = (S().sourcings || []).find((x) => ['pending', 'draft'].includes(x.status) && x.id !== self.id && dupKey(x[field]) === k);
  if (s) return { kind: 'bad', msg: `${DUP_CAR[field]} ${esc(v)} is already on sourcing record ${esc(s.ref)}${s.status === 'draft' ? ' (a draft)' : ''}.` };
  return null;
}
/* ---- people on sourcing records: a seller or owner seen before ---- */
function dupPerson(role, field, v, f, root) {
  const k = dupKey(v),
    pre = ['seller', 'owner'],
    hits = [];
  (S().sourcings || []).forEach((s) => {
    if (s.id === f.d.id || s.status === 'void') return;
    pre.forEach((p) => s[`${p}_name`] && dupKey(s[`${p}_${field}`]) === k && hits.push([s, p]));
  });
  if (!hits.length) return null;
  const [s, p] = hits[0],
    name = s[`${p}_name`],
    same = dupKey(name) === dupKey($(`[name="${role}_name"]`, root)?.value);
  if (same) return null;
  return {
    kind: 'warn',
    msg: `Already used by <b>${esc(name)}</b> on ${esc(s.ref)}${hits.length > 1 ? ` and ${pl(hits.length - 1, 'other record')}` : ''}.`,
    act: {
      label: `Use ${name.split(' ')[0]}’s details`,
      fn: () => {
        ['name', 'id_no', 'kra', 'phone'].forEach((x) => {
          const el = $(`[name="${role}_${x}"]`, root);
          if (el && s[`${p}_${x}`]) {
            el.value = s[`${p}_${x}`];
            el.dispatchEvent(new Event('input', { bubbles: true }));
          }
          if (el) dupNote(el, null);
        });
        if (f && f.d) ['name', 'id_no', 'kra', 'phone'].forEach((x) => s[`${p}_${x}`] && (f.d[`${role}_${x}`] = s[`${p}_${x}`]));
      },
    },
  };
}
function srcDupWatch(root, f) {
  const self = { id: f.d.id, car_id: f.d.car_id },
    specs = {};
  Object.keys(DUP_CAR).forEach((k) => (specs[k] = (v) => dupCar(k, v, self)));
  ['seller', 'owner', 'buyer'].forEach((role) =>
    ['id_no', 'kra', 'phone'].forEach((x) => (specs[`${role}_${x}`] = (v) => (role === 'buyer' ? null : dupPerson(role, x, v, f, root))))
  );
  dupWatch(root, specs);
}

/* ---- customers ---- */
const DUP_CU = { id_no: ['National ID', 'bad'], kra: ['KRA PIN', 'bad'], phone: ['phone number', 'warn'] };
function dupCustomer(field, v, selfId, onUse) {
  const k = dupKey(v),
    c = (S().customers || []).find((x) => x.id !== selfId && dupKey(x[field]) === k);
  if (!c) return null;
  const [l, kind] = DUP_CU[field];
  return {
    kind,
    msg: kind === 'bad' ? `This ${l} is already on <b>${esc(c.name)}</b> (${esc(c.ref)}).` : `<b>${esc(c.name)}</b> (${esc(c.ref)}) also uses this ${l}.`,
    act: onUse ? { label: `Use ${c.name.split(' ')[0]}`, fn: () => onUse(c) } : { label: 'View customer', fn: () => custOpen(c.id) },
  };
}
