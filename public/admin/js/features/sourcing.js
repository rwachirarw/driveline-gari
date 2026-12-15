'use strict';

/* ================= VEHICLE SOURCING (BP-001) =================
   Laid out after the Driveline Figma file (Nov 2026): Sourcing Dashboard, a one-page
   "Add Sourced Vehicle" form with a review step, Sourcing Records with filters, the record
   details, and editing a saved record.

   A record is a draft until it is saved. Saving sends it to the owner for approval (the owner's
   own records are approved at once); once approved it becomes a car in the inventory and the two
   stay linked. On screen the stages read:
     Pending Inventory  waiting for approval
     Registered         approved, the car is in the inventory
     Closed / Sold      approved, and the car has been sold */

const srcList = () => S().sourcings || [];
const SRC_STAGE = {
  registered: ['Registered', 'good'],
  pending: ['Pending Inventory', 'warn'],
  closed: ['Closed / Sold', 'bad'],
  draft: ['Draft', 'gray'],
  rejected: ['Not approved', 'bad'],
};
function srcStage(r) {
  if (r.status === 'approved') {
    const st = r.car_status || (r.car_id && car(r.car_id) ? car(r.car_id).status : null);
    return st === 'sold' ? 'closed' : 'registered';
  }
  return SRC_STAGE[r.status] ? r.status : 'draft';
}
const sourcingPill = (r) => {
  const [l, c] = SRC_STAGE[srcStage(r)];
  return `<span class="pill ${c}">${l}</span>`;
};
const srcOwn = (r) => (r.ownership === 'yard' ? 'Yard-Owned' : 'Third-Party');
const srcLoc = (r) => (r.location === 'offsite' ? 'Offsite' : 'In Yard');
const srcVehicle = (r) => [r.make, r.model].filter(Boolean).join(' ') || 'Vehicle';
const srcOwnPill = (r) =>
  `<span class="pill ${r.ownership === 'yard' ? 'own-y' : 'own-t'}">${srcOwn(r)}</span>`;
const srcLocPill = (r) =>
  `<span class="pill ${r.location === 'offsite' ? 'loc-o' : 'loc-y'}">${r.location === 'offsite' ? IC.pin : IC.car}${srcLoc(r)}</span>`;
const srcKES = (v) => (v == null || v === '' ? '—' : KES(v));
const srcWhen = (s) =>
  s
    ? `${srcDate(s)}, ${new Date(String(s).replace(' ', 'T')).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}`
    : '—';
const srcMB = (b) => (b ? (b / 1048576).toFixed(1) + ' MB' : '');
const srcFileKind = (n) => (/\.pdf$/i.test(n || '') ? 'PDF' : 'Image');
const srcMonth = (p) =>
  'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')[+p.slice(5, 7) - 1] + ' ' + p.slice(0, 4);
/** 06 Nov 2026 (the browser's en-GB short month gives "Sept"). */
const srcDate = (s) => (s ? `${String(s).slice(8, 10)} ${srcMonth(String(s).slice(0, 7))}` : '—');
const srcTrans = (t) => ({ automatic: 'Automatic', manual: 'Manual', cvt: 'CVT' })[t] || t || '';
// The server sends {automatic: 'Automatic', ...}; accept a plain list too.
const srcTransOpts = () => {
  const t = S().sourcing_transmissions;
  if (Array.isArray(t) && t.length) return t.map((k) => [k, srcTrans(k)]);
  if (t && typeof t === 'object' && Object.keys(t).length) return Object.entries(t).map(([k, v]) => [k, v || srcTrans(k)]);
  return ['automatic', 'manual', 'cvt'].map((k) => [k, srcTrans(k)]);
};
const srcKm = (v) => (v == null || v === '' ? '' : Number(v).toLocaleString('en-US') + ' km');
const srcSold = () => srcList().filter((r) => ['pending', 'approved'].includes(r.status));

/* ---------- the record form (Add Sourced Vehicle and Edit Sourcing Record) ---------- */
function srcBlank() {
  return {
    step: 0,
    id: null,
    file: null,
    onFile: false,
    fileName: '',
    fileSize: 0,
    d: {
      ownership: '',
      location: '',
      buyer_type: 'staff',
      sourcing_date: S().today,
    },
  };
}
function srcForm() {
  if (!ui.src) ui.src = srcBlank();
  return ui.src;
}
/** Open a draft (or a record that was not approved) in the form. */
function srcOpen(r) {
  ui.src = {
    step: 1,
    id: r.id,
    file: null,
    onFile: !!r.agreement_file,
    fileName: r.agreement_name || '',
    fileSize: r.agreement_size || 0,
    agr: r.agreement_gen || null,
    d: { ...r, buyer_type: r.buyer_type || 'staff' },
  };
  location.hash = '#/sourcing-add';
  render();
}

const srcReq = '<i class="req">*</i>';
/* Required for saving (BP-001). Colour, engine and logbook numbers are required by the business
   process even though the mock-up leaves them unmarked. */
const SRC_REQUIRED = {
  plate: 'registration number',
  make: 'make',
  model: 'model',
  color: 'colour',
  ownership: 'ownership',
  location: 'vehicle location',
  sourcing_date: 'sourcing date',
  agreed_price: 'agreed price',
};
/* Yard Owned: the yard buys the car from a seller now */
const SRC_YARD_REQ = {
  seller_name: "seller's full name",
  seller_id_no: "seller's national ID",
  seller_phone: "seller's phone number",
  buyer_name: "buyer's full name",
  buyer_id_no: "buyer's national ID",
  buyer_phone: "buyer's phone number",
  deposit: 'amount paid',
  arrangement: 'payment arrangement',
};
/* Third-Party: the yard sells the car for its owner, who is paid after the sale */
const SRC_OWNER_REQ = {
  owner_name: "owner's full name",
  owner_id_no: "owner's national ID",
  owner_phone: "owner's phone number",
};
const srcReqFor = (d) => ({ ...SRC_REQUIRED, ...(d.ownership === 'third' ? SRC_OWNER_REQ : SRC_YARD_REQ) });

function srcFieldsHTML(f, edit) {
  const d = f.d,
    third = d.ownership === 'third',
    yrs = [];
  for (let y = +S().today.slice(0, 4) + 1; y >= 1980; y--) yrs.push(String(y));
  const lab = (k, label, req) =>
    `<span>${label}${req ?? srcReqFor(d)[k] ? srcReq : ''}</span>`;
  const inp = (k, label, ph, extra = '', req) =>
    `<label class="sf" data-k="${k}">${lab(k, label, req)}<input name="${k}" value="${esc(d[k] ?? '')}" placeholder="${esc(ph)}" ${extra}></label>`;
  const sel = (k, label, list, ph, req) =>
    `<label class="sf" data-k="${k}">${lab(k, label, req)}<select name="${k}">${opts(list, d[k] ? String(d[k]) : '', ph)}</select></label>`;
  const radios = (k, label, list) =>
    `<div class="sf" data-k="${k}">${lab(k, label)}<span class="sradios">${list.map(([v, l]) => `<label><input type="radio" name="${k}" value="${v}" ${d[k] === v ? 'checked' : ''}> ${l}</label>`).join('')}</span></div>`;
  const money = (k, label, extra = '', req) =>
    `<label class="sf" data-k="${k}">${lab(k, label, req)}<span class="kes"><b>KES</b><input name="${k}" inputmode="decimal" value="${d[k] != null && d[k] !== '' ? esc(K(d[k])) : ''}" placeholder="0.00" ${extra}></span></label>`;
  const sec = (id, ic, title, right = '') =>
    `<div class="fsec" id="${id}"><h3>${ic}<b>${title}</b>${right}</h3></div>`;
  const bal =
    d.agreed_price != null && d.agreed_price !== ''
      ? K(Math.max(0, num(d.agreed_price) - num(d.deposit)))
      : '';
  const fileCard = f.file
    ? `<div class="sfile">${IC.doc}<b>${esc(f.file.name)}</b><span>${srcMB(f.file.size)}</span><button type="button" class="btn sm" data-pick>${IC.upload} Replace</button></div>`
    : f.onFile
      ? `<div class="sfile"><i class="ftag">${srcFileKind(f.fileName)}</i><b>${esc(f.fileName || 'Agreement')}</b><span>${srcMB(f.fileSize)}</span><button type="button" class="btn sm" data-pick>${IC.upload} Replace</button></div>`
      : `<div class="sdrop" data-pick>${IC.upload}<span>Drag &amp; drop the agreement here or <u>browse</u></span></div>`;
  return `<div class="sform">
    ${sec('fs-veh', IC.car, 'Vehicle Details')}
    <div class="sg">
      ${inp('plate', 'Registration Number', 'e.g. KDA 123A', 'maxlength="12" autocapitalize="characters"')}
      ${sel('make', 'Make', MAKES, 'Select make')}
      ${inp('model', 'Model', 'e.g. Prado')}
      ${inp('color', 'Colour', 'e.g. White', 'list="srcColours"')}
      ${inp('chassis', 'Chassis Number', 'Enter chassis number', 'autocapitalize="characters"')}
      ${inp('engine_no', 'Engine No.', 'Enter engine number', 'autocapitalize="characters"')}
      ${inp('logbook_no', 'Log Book No.', 'Enter log book number', 'autocapitalize="characters"')}
      ${sel('year', 'Year of Manufacture', yrs, 'Select year')}
      ${radios('location', 'Vehicle Location', [['yard', 'In Yard'], ['offsite', 'Offsite']])}
      <label class="sf" data-k="mileage">${lab('mileage', 'Mileage (km)')}<span class="kes km"><input name="mileage" inputmode="numeric" value="${d.mileage != null && d.mileage !== '' ? esc(K(d.mileage).replace(/\.00$/, '')) : ''}" placeholder="e.g. 85,000"><b>km</b></span></label>
      <label class="sf" data-k="sourcing_date">${lab('sourcing_date', 'Sourcing Date')}<input type="date" name="sourcing_date" value="${esc(d.sourcing_date || S().today)}" max="${S().today}"></label>
      ${sel('transmission', 'Transmission', srcTransOpts(), 'Select transmission', false)}
    </div>
    <datalist id="srcColours">${COLOURS.map((c) => `<option value="${esc(c)}">`).join('')}</datalist>
    ${
      third
        ? `${sec('fs-own', IC.user, 'Owner Details', '<small>(The yard receives this car to sell for the owner; it is not bought)</small>')}
    <div class="sg">
      ${inp('owner_name', 'Owner’s Full Name', 'Enter owner’s full name')}
      ${inp('owner_id_no', 'Owner’s National ID', 'Enter national ID')}
      ${inp('owner_kra', 'Owner’s KRA PIN', 'Enter KRA PIN', 'maxlength="11" autocapitalize="characters"')}
      ${inp('owner_phone', 'Owner’s Phone Number', 'e.g. 0722 123 456', 'inputmode="tel"')}
    </div>
    <div class="hint info sinfo">${IC.info} Third-party car: no payment is made to the owner now. The owner is paid the agreed price after the car is sold.</div>
    ${sec('fs-terms', IC.doc, 'Agreed Price and Documents')}
    <div class="sg">
      <div class="sf" data-k="agreed_price">${lab('agreed_price', 'Agreed Price (to owner)')}<span class="kes"><b>KES</b><input name="agreed_price" inputmode="decimal" value="${d.agreed_price != null && d.agreed_price !== '' ? esc(K(d.agreed_price)) : ''}" placeholder="0.00"></span><small class="muted sfh">Paid to the owner once the car is sold</small></div>
      <div class="sf w3" data-k="agreement"><span>Owner Agreement (signed) <small class="opt">(optional)</small><small class="auto">PDF, JPG or PNG · max 10 MB</small></span>${fileCard}<input type="file" id="srcFile" accept="application/pdf,image/jpeg,image/png" hidden></div>
    </div>`
        : `${sec('fs-sel', IC.user, 'Seller / Supplier Details', '<small>(Who the yard is buying the car from)</small>')}
    <div class="sg">
      ${inp('seller_name', 'Seller’s Full Name', 'Enter seller’s full name')}
      ${inp('seller_id_no', 'Seller’s National ID', 'Enter national ID', 'inputmode="numeric"')}
      ${inp('seller_kra', 'Seller’s KRA PIN', 'Enter KRA PIN', 'maxlength="11" autocapitalize="characters"')}
      ${inp('seller_phone', 'Seller’s Phone Number', 'e.g. 0722 123 456', 'inputmode="tel"')}
    </div>
    ${sec('fs-buy', IC.user, 'Buyer Details', `<small>(Yard staff or owner who buys for the yard)</small><span class="sradio"><span>Buyer Type${srcReq}</span>${[['staff', 'Yard Staff'], ['owner', 'Business Owner']].map(([v, l]) => `<label><input type="radio" name="buyer_type" value="${v}" ${(d.buyer_type || 'staff') === v ? 'checked' : ''}> ${l}</label>`).join('')}</span>`)}
    <div class="sg">
      ${inp('buyer_name', 'Buyer’s Full Name', 'Enter buyer’s full name')}
      ${inp('buyer_id_no', 'Buyer’s National ID', 'Enter national ID', 'inputmode="numeric"')}
      ${inp('buyer_kra', 'Buyer’s KRA PIN', 'Enter KRA PIN', 'maxlength="11" autocapitalize="characters"')}
      ${inp('buyer_phone', 'Buyer’s Phone Number', 'e.g. 0722 123 456', 'inputmode="tel"')}
    </div>
    ${sec('fs-terms', IC.doc, 'Terms and Documents')}
    <div class="sg">
      ${money('agreed_price', 'Agreed Price')}
      ${money('deposit', 'Amount Paid')}
      <label class="sf"><span>Balance <small class="auto">Auto-calculated</small></span><span class="kes ro"><b>KES</b><input id="srcBal" value="${bal}" placeholder="0.00" readonly tabindex="-1"></span></label>
      ${money('commission', 'Commission', '', false)}
      <label class="sf w2" data-k="arrangement">${lab('arrangement', 'Payment Arrangement')}<input name="arrangement" maxlength="500" value="${esc(d.arrangement || '')}" placeholder="e.g. Balance within 30 days"></label>
      <div class="sf w2" data-k="agreement"><div class="agr-in">${srcAgrSlot(f)}</div><input type="file" id="srcFile" accept="application/pdf,image/jpeg,image/png" hidden></div>
    </div>`
    }
  </div>`;
}
const srcMoney = (v) => {
  const x = String(v ?? '').replace(/[^\d.]/g, '');
  return x === '' ? '' : x;
};
/** Read the form fields inside `root` into f.d. */
function srcCollect(root, f) {
  const d = f.d;
  $$('[name]', root).forEach((el) => {
    if (el.type === 'radio') {
      if (el.checked) d[el.name] = el.value;
      return;
    }
    if (el.type === 'file') return;
    let v = el.value.trim();
    if (['agreed_price', 'deposit', 'commission'].includes(el.name)) v = srcMoney(v);
    if (el.name === 'mileage') v = v.replace(/\D/g, '');
    if (
      [
        'plate',
        'chassis',
        'engine_no',
        'logbook_no',
        'seller_kra',
        'owner_kra',
        'buyer_kra',
      ].includes(el.name)
    )
      v = v.toUpperCase();
    d[el.name] = v;
  });
  if (d.ownership !== 'third') d.owner_name = d.owner_id_no = d.owner_kra = d.owner_phone = '';
  else {
    d.seller_name = d.seller_id_no = d.seller_kra = d.seller_phone = '';
    d.buyer_name = d.buyer_id_no = d.buyer_kra = d.buyer_phone = '';
    d.deposit = '0';
    d.commission = d.arrangement = '';
  }
}
/** Mark the missing or wrong fields. Returns a message, or '' when the record can be saved. */
function srcValidate(root, f, needFile = true) {
  const d = f.d,
    bad = {},
    phone = (p) => /^(?:\+?254|0)[17]\d{8}$/.test(String(p || '').replace(/[\s-]/g, '')),
    kra = (p) => !p || /^[AP]\d{9}[A-Z]$/.test(String(p).replace(/\s/g, ''));
  const req = srcReqFor(d);
  Object.entries(req).forEach(([k, l]) => {
    if (!String(d[k] ?? '').trim()) bad[k] = l;
  });
  ['seller_phone', 'buyer_phone', 'owner_phone'].forEach((k) => {
    if (d[k] && !phone(d[k])) bad[k] = bad[k] || 'a valid phone number';
  });
  ['seller_kra', 'owner_kra', 'buyer_kra'].forEach((k) => {
    if (!kra(d[k])) bad[k] = 'a valid KRA PIN';
  });
  // the agreement is optional (Richard, 4 Dec 2026); it can be attached later
  $$('.sf.bad', root).forEach((x) => x.classList.remove('bad'));
  Object.keys(bad).forEach((k) => {
    const el = $(`[data-k="${k}"]`, root);
    if (el) el.classList.add('bad');
  });
  const miss = Object.values(bad);
  if (miss.length) {
    const first = $('.sf.bad', root);
    if (first) first.scrollIntoView({ block: 'center', behavior: 'smooth' });
    return `Please fill in ${miss.slice(0, 4).join(', ')}${miss.length > 4 ? ` and ${miss.length - 4} more` : ''}.`;
  }
  if (num(d.deposit) > num(d.agreed_price)) {
    $(`[data-k="deposit"]`, root)?.classList.add('bad');
    return 'The deposit cannot be more than the agreed price.';
  }
  const key = (s) =>
      String(s || '')
        .replace(/[^A-Za-z0-9]/g, '')
        .toUpperCase(),
    dup = S().cars.find(
      (c) =>
        c.status !== 'sold' &&
        c.id !== d.car_id &&
        ((c.plate && key(c.plate) === key(d.plate)) ||
          (c.chassis && key(c.chassis) === key(d.chassis)))
    );
  if (dup)
    return `This vehicle is already in the register: ${esc(carName(dup))} ${esc(dup.plate || '')} (${esc(dup.stock_no || '')}).`;
  if (typeof dupBlocked === 'function' && dupBlocked(root)) return esc(dupBlocked(root));
  return '';
}
/** The record as the API expects it. */
function srcPayload(f) {
  const d = f.d;
  const keys = [
    'plate',
    'make',
    'model',
    'year',
    'mileage',
    'transmission',
    'color',
    'chassis',
    'engine_no',
    'logbook_no',
    'ownership',
    'location',
    'seller_name',
    'seller_id_no',
    'seller_kra',
    'seller_phone',
    'seller_address',
    'owner_name',
    'owner_id_no',
    'owner_kra',
    'owner_phone',
    'buyer_type',
    'buyer_name',
    'buyer_id_no',
    'buyer_kra',
    'buyer_phone',
    'agreed_price',
    'deposit',
    'commission',
    'arrangement',
    'sourcing_date',
    'remarks',
  ];
  const o = { id: f.id };
  keys.forEach((k) => (o[k] = d[k] ?? ''));
  o.buyer_type = d.buyer_type || 'staff';
  return o;
}
async function srcUpload(f) {
  if (!f.file) return;
  const fd = new FormData();
  fd.append('id', f.id);
  fd.append('file', f.file);
  await API.upload('sourcing.upload', fd);
  f.fileName = f.file.name;
  f.fileSize = f.file.size;
  f.onFile = true;
  f.file = null;
}
/** Save the form as a draft on the server (and the agreement, when one was chosen). */
async function srcSaveDraft() {
  const f = srcForm();
  const r = await API.post('sourcing.save', srcPayload(f));
  f.id = r.id;
  await srcUpload(f);
  return r;
}
/** Live behaviour shared by the add form and the edit window. */
function bindSrcFields(root, f, onErr) {
  const calc = () => {
    if (!$('#srcBal', root)) return;
    const p = num(srcMoney($('[name="agreed_price"]', root).value)),
      dep = num(srcMoney($('[name="deposit"]', root).value));
    $('#srcBal', root).value = p ? K(Math.max(0, p - dep)) : '';
  };
  $$('.kes input[name]', root).forEach((el) => {
    el.addEventListener('input', calc);
    el.addEventListener('blur', () => {
      const v = srcMoney(el.value);
      el.value = v ? K(v) : '';
    });
    el.addEventListener('focus', () => (el.value = srcMoney(el.value)));
  });
  /* switching Yard Owned / Third-Party swaps the party and payment sections */
  $$('[name="ownership"]', root).forEach((r) =>
    r.addEventListener('change', () => {
      srcCollect(root, f);
      const form = $('.sform', root);
      form.outerHTML = srcFieldsHTML(f, !!f.editing);
      bindSrcFields(root, f, onErr);
    })
  );
  $$('input, select', root).forEach((el) =>
    el.addEventListener('input', () => el.closest('.sf')?.classList.remove('bad'))
  );
  const fileIn = $('#srcFile', root),
    take = (file) => {
      if (!file) return;
      if (tooBig(file, 10)) return onErr('The file is over 10 MB.');
      if (!/\.(pdf|jpe?g|png)$/i.test(file.name)) return onErr('The agreement must be a PDF, JPG or PNG.');
      f.file = file;
      const slot = $('[data-k="agreement"]', root);
      slot.classList.remove('bad');
      onErr('');
      if ($('.agr-in', slot)) return srcAgrRefresh(root, f, onErr);
      $('.sfile, .sdrop', slot).outerHTML =
        `<div class="sfile">${IC.doc}<b>${esc(file.name)}</b><span>${srcMB(file.size)}</span><button type="button" class="btn sm" data-pick>${IC.upload} Replace</button></div>`;
      $('[data-pick]', slot).onclick = () => fileIn.click();
      onErr('');
    };
  $$('[data-pick]', root).forEach((b) => (b.onclick = () => fileIn.click()));
  fileIn.onchange = (e) => take(e.target.files[0]);
  srcAgrBind(root, f, onErr);
  // "ready to generate" follows the form as it is filled in
  $$('input, select', $('.sform', root)).forEach((el) => {
    if (el.type === 'file') return;
    el.addEventListener('change', () => srcAgrRefresh(root, f, onErr));
  });
  const slot = $('[data-k="agreement"]', root);
  slot.addEventListener('dragover', (e) => {
    e.preventDefault();
    slot.classList.add('over');
  });
  slot.addEventListener('dragleave', () => slot.classList.remove('over'));
  slot.addEventListener('drop', (e) => {
    e.preventDefault();
    slot.classList.remove('over');
    take(e.dataTransfer.files[0]);
  });
  if (typeof srcDupWatch === 'function') srcDupWatch(root, f);
}

/* ---------- generated Sales Agreement (Figma, 15 Dec 2026) ----------
   Yard Owned only: Generate Agreement fills the Driveline template from the form; after printing and
   signing, the signed copy is uploaded. Status: Not added → Awaiting signed copy → Signed. */
const srcAgrReady = (d) => !!(d.plate && d.make && d.model && d.seller_name && num(d.agreed_price) > 0 && String(d.deposit ?? '') !== '');
const srcRefOf = (f) => {
  const r = f.id && srcRec(f.id);
  return r ? r.ref : f.ref || '';
};
function srcAgrSlot(f) {
  const d = f.d,
    ready = srcAgrReady(d),
    file = f.file || f.onFile,
    fresh = f.agr && ready ? agrFromSourcing(d, srcRefOf(f) || f.agr.ref) : null,
    stale = f.agr && fresh && agrKey({ ...fresh, ref: f.agr.ref }) !== agrKey(f.agr);
  const right = f.file
    ? `<div class="sfile">${IC.doc}<b>${esc(f.file.name)}</b><span>${srcMB(f.file.size)}</span><button type="button" class="btn sm" data-pick>${IC.upload} Replace</button></div>`
    : f.onFile
      ? `<div class="sfile"><i class="ftag">${srcFileKind(f.fileName)}</i><b>${esc(f.fileName || 'Signed copy')}</b><span>${srcMB(f.fileSize)}</span><button type="button" class="btn sm" data-pick>${IC.upload} Replace</button></div>`
      : `<div class="sdrop" data-pick>${IC.upload}<span>Upload signed copy · <u>browse</u></span></div>`;
  const left = f.agr
    ? `<div class="agr-card ${file ? 'signed' : ''}">${IC.doc}<span class="t"><b>Sales Agreement</b><small>${file ? 'Signed copy attached' : 'Awaiting signed copy'}</small></span><button type="button" class="lnk" data-agr-view>View</button><button type="button" class="lnk" data-agr-gen ${ready ? '' : 'disabled'}>Regenerate</button></div>`
    : `<button type="button" class="agr-gen" data-agr-gen ${ready ? '' : 'disabled'} title="${ready ? 'Open the agreement preview' : 'Fill in the seller, vehicle and prices first'}">${IC.doc} Generate Agreement</button>`;
  return `<span class="agr-lab"><span>Sourcing Agreement <small class="opt">(optional)</small></span>${
    f.agr ? agrPill(f.agr, file) : ready ? '<small class="agr-ready">✓ Details filled · ready to generate</small>' : '<small class="agr-ready no">Fill in seller, vehicle and prices to generate</small>'
  }</span><div class="agr-two ${f.agr ? 'has' : ''}">${left}${right}</div>${
    stale ? `<div class="agr-stale">${IC.info} The form changed after the agreement was generated. Click Regenerate and print the new copy.</div>` : ''
  }`;
}
function srcAgrRefresh(root, f, onErr) {
  const box = $('[data-k="agreement"] .agr-in', root);
  if (!box) return;
  srcCollect(root, f);
  box.innerHTML = srcAgrSlot(f);
  const fileIn = $('#srcFile', root);
  $$('[data-pick]', box).forEach((b) => (b.onclick = () => fileIn.click()));
  srcAgrBind(root, f, onErr);
}
function srcAgrBind(root, f, onErr) {
  const box = $('[data-k="agreement"] .agr-in', root);
  if (!box) return;
  const view = $('[data-agr-view]', box);
  if (view) view.onclick = () => agrModal(f.agr, { sub: `Generated for ${f.agr.ref || 'this record'}` });
  const gen = $('[data-agr-gen]', box);
  if (!gen) return;
  gen.onclick = async () => {
    srcCollect(root, f);
    const d = f.d;
    if (!srcAgrReady(d)) return onErr('Fill in the vehicle, the seller and the prices first.');
    gen.disabled = true;
    try {
      // the agreement carries the record number, so an unsaved form is kept as a draft first
      if (!f.id) {
        const r = await API.post('sourcing.save', srcPayload(f));
        f.id = r.id;
        f.ref = r.ref;
        await loadState();
        const h = $('.page-t h1');
        if (h && !$('.draft-b', h)) h.insertAdjacentHTML('beforeend', `<span class="pill draft-b">Draft · ${esc(r.ref)}</span>`);
      }
      const data = agrFromSourcing(d, srcRefOf(f));
      onErr('');
      agrModal(data, {
        sub: `Filled in from this form · ${[d.plate, d.make, d.model].filter(Boolean).join(' ')} · seller ${d.seller_name}`,
        attachLabel: 'Attach to Record',
        onAttach: async (x) => {
          await API.post('sourcing.agreement_gen', { id: f.id, data: x });
          f.agr = x;
          if (document.body.contains(root)) srcAgrRefresh(root, f, onErr);
          else render();
          toast(`Agreement attached to ${esc(x.ref)} · awaiting the signed copy`);
        },
      });
    } catch (x) {
      onErr(esc(x.message));
    } finally {
      gen.disabled = false;
    }
  };
}

/* ---------- Add Sourced Vehicle (Figma, 1 Dec 2026) ----------
   Step 0: choose Yard Owned or Third-Party. Step 1: the form for that type. Step 2: review. */
const SRC_TYPES = {
  yard: {
    t: 'Yard Owned',
    s: 'The yard is buying this car',
    items: ['Vehicle details', 'Seller / supplier details', 'Buyer (yard staff or owner)', 'Price, amount paid and balance', 'Sourcing agreement (optional)'],
  },
  third: {
    t: 'Third-Party',
    s: 'We’re selling this car for its owner',
    items: ['Vehicle details', 'Owner details', 'Agreed price (paid to owner after sale)', 'Signed owner agreement (optional)'],
  },
};
function srcTypeHTML(f) {
  const sel = f.d.ownership;
  return `<div class="panel stype"><h3 class="stype-q">What kind of sourcing is this?${srcReq}</h3><p class="muted">Pick one. The form for that type opens below, and you can change it later.</p>
    <div class="stype-g">${Object.entries(SRC_TYPES)
      .map(
        ([k, x]) => `<label class="stype-c ${k}${sel === k ? ' on' : ''}"><input type="radio" name="stype" value="${k}" ${sel === k ? 'checked' : ''}><i class="stype-tag">Selected</i>
      <span class="stype-ic">${IC.car}<i>${k === 'yard' ? 'KES' : IC.user}</i></span><b>${x.t}</b><em>${x.s}</em>
      <small>You’ll fill in</small><ul>${x.items.map((t) => `<li>${IC.check} ${t}</li>`).join('')}</ul></label>`
      )
      .join('')}</div>
    <div class="hint sinfo2">${IC.info} Not sure? If the yard pays for the car now, choose Yard Owned. If the owner is paid only after it sells, choose Third-Party.</div></div>`;
}
function srcReviewHTML(f) {
  const d = f.d,
    third = d.ownership === 'third',
    rows = (list) =>
      list
        .filter(Boolean)
        .map(([l, v, cls]) => `<div class="rv"><span>${l}:</span><b class="${cls || ''}">${v == null || v === '' ? '—' : esc(v)}</b></div>`)
        .join(''),
    box = (ic, t, sec, body, cls = '') =>
      `<div class="rbox ${cls}"><div class="rbox-h">${ic}<b>${t}</b><button type="button" class="btn sm" data-edit="${sec}">${IC.edit} Edit</button></div>${body}</div>`,
    bal = d.agreed_price != null && d.agreed_price !== '' ? Math.max(0, num(d.agreed_price) - num(d.deposit)) : null,
    file = f.file
      ? { name: f.file.name, size: f.file.size, url: URL.createObjectURL(f.file) }
      : f.onFile
        ? { name: f.fileName || 'Agreement', size: f.fileSize, url: `api/?r=sourcing.file&id=${f.id}` }
        : null,
    fileBox = file
      ? `<div class="rfile2"><div class="rf-top"><i class="ftag">${srcFileKind(file.name)}</i><div><b>${esc(file.name)}</b><span>${srcFileKind(file.name)} · ${srcMB(file.size)}</span></div></div><div class="rf-acts"><a class="btn sm" href="${file.url}" target="_blank" rel="noopener">View</a>${f.file ? `<a class="btn sm" href="${file.url}" download="${esc(file.name)}">Download</a>` : `<a class="btn sm" href="${file.url}&download=1">Download</a>`}</div></div>`
      : '<div class="muted">No agreement uploaded yet.</div>',
    after = third
      ? `No payment is made to ${esc(d.owner_name || 'the owner')} now. They are paid the agreed ${esc(srcKES(d.agreed_price))} after the car is sold.`
      : num(d.deposit) > 0
        ? `A payment of ${esc(KES(d.deposit))} to ${esc(d.seller_name || 'the seller')} is recorded${bal ? `, and the ${esc(KES(bal))} balance is tracked until paid` : ''}.`
        : `No payment is recorded yet. The ${esc(KES(bal || 0))} owed to ${esc(d.seller_name || 'the seller')} is tracked until paid.`;
  const veh = box(
    IC.car,
    'Vehicle Details',
    'fs-veh',
    rows([
      ['Registration Number', d.plate],
      ['Make', d.make],
      ['Model', d.model],
      ['Colour', d.color],
      ['Year of Manufacture', d.year],
      ['Mileage', srcKm(d.mileage)],
      ['Transmission', srcTrans(d.transmission)],
      ['Chassis Number', d.chassis],
      ['Engine No.', d.engine_no],
      ['Log Book No.', d.logbook_no],
      ['Vehicle Location', srcLoc(d)],
      ['Status', 'Pending Inspection', 'o'],
      ['Sourcing Date', srcDate(d.sourcing_date)],
    ])
  );
  const parties = third
    ? `${box(IC.user, 'Owner Details', 'fs-own', rows([['Full Name', d.owner_name], ['National ID', d.owner_id_no], ['KRA PIN', d.owner_kra], ['Phone Number', d.owner_phone]]))}
       <div class="tp-box">${IC.info}<div><b>Third-party car, not bought by the yard</b><span>No payment is recorded now. ${esc(d.owner_name || 'The owner')} is paid the agreed price after the car is sold. The logbook stays with the owner until the sale, unless agreed otherwise.</span></div></div>`
    : `${box(IC.user, 'Seller / Supplier Details', 'fs-sel', rows([['Full Name', d.seller_name], ['National ID', d.seller_id_no], ['KRA PIN', d.seller_kra], ['Phone Number', d.seller_phone]]))}
       ${box(IC.user, 'Buyer Details', 'fs-buy', rows([['Buyer Type', d.buyer_type === 'owner' ? 'Business Owner' : 'Yard Staff'], ['Full Name', d.buyer_name], ['National ID', d.buyer_id_no], ['KRA PIN', d.buyer_kra], ['Phone Number', d.buyer_phone]]))}`;
  const terms = box(
    IC.list,
    third ? 'Agreed Price and Documents' : 'Terms and Documents',
    'fs-terms',
    `<div class="rterms"><div>${
      third
        ? `<div class="tp-price"><small>Agreed Price (to owner)</small><b>${esc(srcKES(d.agreed_price))}</b><span>Paid to ${esc(d.owner_name || 'the owner')} once the car is sold</span></div><p class="muted tp-note">Anything the car sells for above this is the yard’s income.</p>`
        : rows([
            ['Agreed Price', srcKES(d.agreed_price)],
            ['Amount Paid', srcKES(d.deposit), 'g'],
            ['Balance', bal != null ? KES(bal) : '', bal ? 'r' : ''],
            ['Commission', num(d.commission) ? KES(d.commission) : ''],
            ['Payment Arrangement', d.arrangement],
          ])
    }</div><div>${!third && f.agr ? `<div class="agr-card ${file ? 'signed' : ''}" style="margin-bottom:10px">${IC.doc}<span class="t"><b>Sales Agreement (generated)</b><small>${file ? 'Signed copy attached' : 'Awaiting signed copy'}</small></span><button type="button" class="lnk" id="srcAgrV">View</button></div>` : ''}${fileBox}${third ? `<p class="muted tp-sig">Signed by ${esc(d.owner_name || 'the owner')} and ${esc(App.me?.name || 'you')} · ${esc(srcDate(d.sourcing_date))}</p>` : ''}<div class="safter"><b>After saving</b><span>${after}</span></div></div></div>`,
    'wide'
  );
  return `<div class="panel rpanel"><h3 class="rpanel-h">${IC.list} Review Details</h3>
    <div class="rgrid fg rgrid2">${veh}<div class="rcol">${parties}</div>${terms}</div></div>`;
}
function viewSourcingAdd() {
  const f = srcForm(),
    step = f.step,
    review = step === 2,
    third = f.d.ownership === 'third';
  return {
    title: 'Add Sourced Vehicle',
    icon: IC.target,
    badge: review || f.id ? `<span class="pill draft-b">Draft${f.id ? ` · ${esc(srcRefOf(f))}` : ''}</span>` : '',
    sub: step === 0 ? 'Start by choosing how the yard is getting this car.' : review ? 'Review the captured details before saving.' : `Fill in the details below to register a ${third ? 'third-party' : 'yard-owned'} vehicle.`,
    head: step > 0 ? `<span class="stype-pill ${third ? 'third' : ''}"><i></i>Sourcing type: ${third ? 'Third-Party' : 'Yard Owned'}<a href="#" id="srcType">Change</a></span>` : '',
    html: `<form id="srcF" class="srcw" autocomplete="off" novalidate>
      ${f.d.reject_reason ? `<div class="hint warn">Not approved: ${esc(f.d.reject_reason)}. Correct the details and save again.</div>` : ''}
      ${
        step === 0
          ? srcTypeHTML(f)
          : review
            ? srcReviewHTML(f)
            : `<div class="panel spanel">${srcFieldsHTML(f)}
        <div class="src-acts in"><span class="muted req-n">${srcReq} Required fields</span><span class="grow"></span><button type="button" class="btn big" id="srcCancel">Cancel</button><button type="button" class="btn big" id="srcDraft">${IC.save} Save as Draft</button><button type="button" class="btn red big" id="srcNext">Review Details ${IC.chevR}</button></div></div>`
      }
      <div class="err" id="srcErr"></div>
      ${
        step === 0
          ? `<div class="src-acts plain"><span class="grow"></span><small class="muted" id="srcPickN">${f.d.ownership ? '' : 'Select a sourcing type to continue'}</small><button type="button" class="btn big" id="srcCancel">Cancel</button><button type="button" class="btn red big" id="srcCont" ${f.d.ownership ? '' : 'disabled'}>${f.d.ownership ? `Continue as ${SRC_TYPES[f.d.ownership].t}` : 'Continue'} ${IC.chevR}</button></div>`
          : review
            ? `<div class="src-acts plain"><button type="button" class="btn big" id="srcBack">${IC.back} Back</button><span class="grow"></span><button type="button" class="btn big" id="srcDraft">Save as Draft</button><button type="button" class="btn red big" id="srcSave">${IC.check} Save Vehicle</button></div>`
            : ''
      }
    </form>`,
    bind: bindSourcingAdd,
  };
}
function bindSourcingAdd() {
  const f = srcForm(),
    root = $('#srcF'),
    err = (m) => {
      $('#srcErr').innerHTML = m || '';
      if (m) $('#srcErr').scrollIntoView({ block: 'nearest' });
    },
    collect = () => {
      if (f.step === 1) srcCollect(root, f);
    },
    cancel = () => {
      ui.src = null;
      location.hash = '#/sourcing-records';
    };
  root.onsubmit = (e) => e.preventDefault();
  if ($('#srcCancel')) $('#srcCancel').onclick = cancel;
  if (f.step === 0) {
    $$('[name="stype"]').forEach(
      (r) =>
        (r.onchange = () => {
          f.d.ownership = r.value;
          $$('.stype-c').forEach((c) => c.classList.toggle('on', c.contains(r)));
          $('#srcCont').disabled = false;
          $('#srcCont').innerHTML = `Continue as ${SRC_TYPES[r.value].t} ${IC.chevR}`;
          $('#srcPickN').textContent = '';
        })
    );
    $('#srcCont').onclick = () => {
      if (!f.d.ownership) return;
      f.step = 1;
      render();
      window.scrollTo(0, 0);
    };
    return;
  }
  if (f.step === 1) {
    bindSrcFields(root, f, err);
    if (ui.srcJump) {
      const el = $('#' + ui.srcJump);
      ui.srcJump = null;
      if (el) setTimeout(() => el.scrollIntoView({ block: 'start' }), 0);
    }
    /* "Save Vehicle" on the form checks everything, then shows the review. */
    $('#srcNext').onclick = () => {
      collect();
      const m = srcValidate(root, f);
      if (m) return err(m);
      f.step = 2;
      render();
      window.scrollTo(0, 0);
    };
  } else {
    $$('[data-edit]').forEach(
      (b) =>
        (b.onclick = () => {
          ui.srcJump = b.dataset.edit;
          f.step = 1;
          render();
        })
    );
    if ($('#srcAgrV')) $('#srcAgrV').onclick = () => agrModal(f.agr, { sub: `Generated for ${f.agr.ref || 'this record'}` });
    $('#srcBack').onclick = () => {
      f.step = 1;
      render();
      window.scrollTo(0, 0);
    };
  }
  if ($('#srcType'))
    $('#srcType').onclick = (e) => {
      e.preventDefault();
      collect();
      srcChangeType(f);
    };
  $('#srcDraft').onclick = async (e) => {
    collect();
    if (!String(f.d.plate || '').trim()) return err('Enter the registration number before saving a draft.');
    e.currentTarget.disabled = true;
    try {
      const r = await srcSaveDraft();
      ui.src = null;
      await loadState();
      location.hash = '#/sourcing-records';
      render();
      toast(`Draft ${esc(r.ref)} saved`);
    } catch (x) {
      err(esc(x.message));
      e.target.disabled = false;
    }
  };
  if ($('#srcSave'))
    $('#srcSave').onclick = async (e) => {
      const btn = e.currentTarget;
      btn.disabled = true;
      try {
        await srcSaveDraft();
        const r = await API.post('sourcing.submit', { id: f.id });
        const d = { ...f.d };
        ui.src = null;
        await loadState();
        render();
        srcSuccess(r, d);
      } catch (x) {
        err(esc(x.message));
        btn.disabled = false;
      }
    };
}
/** "Change sourcing type?": says what is kept and what is cleared before switching. */
const SRC_KEEP = ['Vehicle details', 'Sourcing date', 'Vehicle location'];
const SRC_CLEAR = {
  yard: (d) => [`Seller details${d.seller_name ? ` (${d.seller_name})` : ''}`, `Buyer details${d.buyer_name ? ` (${d.buyer_name})` : ''}`, 'Price, amount paid, balance', 'Sourcing agreement file'],
  third: (d) => [`Owner details${d.owner_name ? ` (${d.owner_name})` : ''}`, 'Agreed price', 'Owner agreement file'],
};
function srcChangeType(f) {
  const d = f.d,
    from = d.ownership || 'yard',
    to = from === 'yard' ? 'third' : 'yard',
    keys = from === 'yard' ? ['seller_name', 'seller_id_no', 'seller_phone', 'buyer_name', 'agreed_price', 'deposit', 'arrangement'] : ['owner_name', 'owner_id_no', 'owner_phone', 'agreed_price'],
    hasData = keys.some((k) => String(d[k] ?? '').trim()) || f.file || f.onFile,
    go = () => {
      d.ownership = to;
      if (from === 'yard') ['seller_name', 'seller_id_no', 'seller_kra', 'seller_phone', 'buyer_name', 'buyer_id_no', 'buyer_kra', 'buyer_phone', 'deposit', 'commission', 'arrangement'].forEach((k) => (d[k] = ''));
      else ['owner_name', 'owner_id_no', 'owner_kra', 'owner_phone'].forEach((k) => (d[k] = ''));
      d.agreed_price = '';
      f.file = null;
      f.step = 1;
      render();
      window.scrollTo(0, 0);
    };
  if (!hasData) return go();
  const li = (list, ic) => list.map((t) => `<li>${ic} ${esc(t)}</li>`).join('');
  modal(
    '',
    `<div class="chg-t"><div class="chg-ic">${IC.warn || IC.info}</div><h2>Change sourcing type?</h2>
      <p>You are switching from ${SRC_TYPES[from].t} to ${SRC_TYPES[to].t}.</p>
      <div class="chg-g"><div class="kept"><b>Kept</b><ul>${li(SRC_KEEP, IC.check)}</ul></div><div class="cleared"><b>Cleared</b><ul>${li(SRC_CLEAR[from](d), '×')}</ul></div></div>
      <small class="muted">You will fill in the ${to === 'third' ? 'owner details and agreed price' : 'seller, buyer and payment details'} next.</small></div>`,
    [
      { label: `Keep ${SRC_TYPES[from].t}`, cls: 'f-left' },
      { label: `Switch to ${SRC_TYPES[to].t}`, cls: 'primary red', fn: async () => setTimeout(go, 0) },
    ],
    'done-m chg-m'
  );
}
/** The confirmation window with the reference (BP-001 step 12). */
function srcDone(title, sub, rows, note, actions) {
  const bg = modal(
    '',
    `<div class="done"><div class="done-ic">${IC.check}</div><h2>${title}</h2><p>${sub}</p>
      <div class="done-rows">${rows.map(([ic, l, v, ref]) => `<div>${ic}<span>${l}</span><b class="${ref ? 'ref' : ''}">${esc(v || '—')}</b></div>`).join('')}</div>
      <div class="done-note">${IC.info}<span>${note}</span></div></div>`,
    actions,
    'done-m'
  );
  return bg;
}
function srcSuccess(r, d) {
  const ok = r.status === 'approved',
    rec = srcList().find((x) => x.ref === r.ref) || {},
    third = d.ownership === 'third',
    paid = num(d.deposit),
    bal = Math.max(0, num(d.agreed_price) - paid),
    who = third ? d.owner_name : d.seller_name,
    due = rec.due_date ? ` is due by ${srcDate(rec.due_date)}` : ' is tracked until paid',
    row = (ic, l, v) => `<div>${ic}<span>${l}</span><b>${v}</b></div>`;
  const note = !ok
    ? 'The record has been sent to the owner for approval. The car joins the inventory once it is approved.'
    : third
      ? `No payment was recorded. ${esc(who || 'The owner')} is paid ${esc(KES(d.agreed_price))} when the car is sold. It is now in inventory, waiting for inspection.`
      : `The car is now in inventory, waiting for inspection.${bal ? ` The ${esc(KES(bal))} balance to ${esc(who || 'the seller')}${esc(due)}.` : ''}`;
  modal(
    '',
    `<div class="done"><div class="done-ic">${IC.check}</div><h2>${ok ? 'Vehicle Saved Successfully!' : 'Sent for Approval'}</h2><p>${esc(d.plate || 'The vehicle')} has been added to Sourcing Records.</p>
      <div class="done-rows">
        ${row(IC.tag, 'Sourcing No.:', `<span class="ref">${esc(r.ref)}</span>`)}
        ${row(IC.car, 'Vehicle:', `${esc(d.plate || '')} · ${esc(srcVehicle(d))}`)}
        ${row(IC.garage || IC.car, 'Sourcing Type:', srcOwnPill(d))}
        ${row(IC.user, third ? 'Owner:' : 'Seller:', esc(who || '—'))}
        ${
          third
            ? row(IC.tag, 'Agreed Price:', `${esc(KES(d.agreed_price))} <small class="muted">after sale</small>`)
            : row(IC.tag, 'Paid / Balance:', `<span class="g">${esc(KES(paid))}</span>${bal ? ` <small class="r">· ${esc(srcShort(bal))} due</small>` : ''}`)
        }
        ${row(IC.check, 'Vehicle Status:', ok ? '<span class="pill warn">Pending Inspection</span>' : '<span class="pill warn">Pending Approval</span>')}
      </div>
      <div class="done-note">${IC.info}<span>${note}</span></div></div>`,
    [
      rec.id ? { label: `${IC.eye} View Record`, fn: async () => setTimeout(() => srcModal(srcList().find((x) => x.id === rec.id)), 0) } : null,
      {
        label: `${IC.plus} Add Another`,
        fn: async () => {
          ui.src = null;
          location.hash = '#/sourcing-add';
          render();
        },
      },
      ok && r.car_id
        ? { label: `${IC.check} Inspect Vehicle Now`, cls: 'primary red', fn: async () => invGo('inventory-inspect', r.car_id) }
        : { label: `${IC.list} Back to Records`, cls: 'primary', fn: async () => (location.hash = '#/sourcing-records') },
    ].filter(Boolean),
    'done-m'
  );
  if (location.hash !== '#/sourcing-records') location.hash = '#/sourcing-records';
}
/** 2,900,000 -> 2.9M */
const srcShort = (v) => {
  v = num(v);
  return v >= 1e6 ? +(v / 1e6).toFixed(2) + 'M' : v >= 1e3 ? +(v / 1e3).toFixed(1) + 'K' : String(v);
};

/* ---------- Sourcing Dashboard ---------- */
const SRC_PERIODS = {
  month: 'This Month',
  quarter: 'Last 3 Months',
  year: 'This Year',
  all: 'All Time',
};
function srcPeriodRange(k, today) {
  const m = today.slice(0, 7);
  if (k === 'month') return [m + '-01', today, addMonthsP(m, -1) + '-01', m + '-01'];
  if (k === 'quarter') return [addMonthsP(m, -2) + '-01', today, addMonthsP(m, -5) + '-01', addMonthsP(m, -2) + '-01'];
  if (k === 'year') {
    const y = today.slice(0, 4);
    return [y + '-01-01', today, +y - 1 + '-01-01', y + '-01-01'];
  }
  return ['0000-00-00', today, null, null];
}
function viewSourcing() {
  const per = ui.srcPer || 'month',
    today = S().today,
    [from, to, pFrom, pTo] = srcPeriodRange(per, today),
    all = srcSold(),
    inP = (r) => (r.sourcing_date || '') >= from && (r.sourcing_date || '') <= to,
    list = all.filter(inP),
    prev = pFrom ? all.filter((r) => (r.sourcing_date || '') >= pFrom && (r.sourcing_date || '') < pTo).length : null,
    stage = (s) => list.filter((r) => srcStage(r) === s).length,
    value = sum(list.map((r) => r.agreed_price)),
    yard = list.filter((r) => r.location !== 'offsite').length,
    off = list.length - yard,
    change = prev ? Math.round(((list.length - prev) / prev) * 100) : null,
    label = per === 'month' ? `${SRC_PERIODS[per]} (${srcMonth(today.slice(0, 7))})` : SRC_PERIODS[per],
    recent = [...srcList()]
      .sort((a, b) => String(b.updated_at || b.created_at).localeCompare(String(a.updated_at || a.created_at)))
      .slice(0, 4),
    act = (r) =>
      ({
        registered: 'Added to the inventory',
        closed: 'Vehicle sold',
        pending: 'Pending inventory completion',
        draft: 'Draft sourcing record saved',
        rejected: 'Not approved: ' + (r.reject_reason || 'needs correction'),
      })[srcStage(r)],
    donut = (id, center) =>
      `<div class="donut"><canvas id="${id}"></canvas><div class="donut-c"><b>${center}</b><span>Vehicles</span></div></div>`,
    legend = (items) =>
      `<ul class="lgd">${items.map(([c, l, n]) => `<li><i style="background:${c}"></i>${l} – ${n}</li>`).join('')}</ul>`,
    tileF = (cls, ic, l, v, extra = '') =>
      `<div class="stile ${cls}"><span class="stile-ic">${ic}</span><div><span>${l}</span><b>${v}</b></div>${extra}</div>`;
  return {
    title: 'Vehicle Sourcing Dashboard',
    crumb: 'Sourcing Dashboard',
    icon: IC.target,
    sub: 'Overview of sourcing performance, status and activities.',
    head: `<label class="per">${IC.cal}<select id="srcPer" aria-label="Period">${Object.entries(SRC_PERIODS)
      .map(([k, l]) => `<option value="${k}" ${k === per ? 'selected' : ''}>${k === per ? esc(label) : l}</option>`)
      .join('')}</select></label>`,
    html: `<div class="stiles">
        ${tileF('s-red', IC.car, 'Total Sourced', list.length, change != null && per !== 'all' ? `<em class="${change >= 0 ? 'up' : 'down'}">${change >= 0 ? '↑' : '↓'} ${change >= 0 ? '+' : ''}${change}%<small>vs ${per === 'month' ? 'last month' : 'previous period'}</small></em>` : '')}
        ${tileF('s-blue', IC.coins, 'Sourcing Value', 'KES ' + (value >= 1e6 ? (value / 1e6).toFixed(1) + 'M' : short(value)))}
        ${tileF('s-green', IC.garage, 'In Yard', yard)}
        ${tileF('s-amber', IC.pin, 'Offsite <small>(With Owner)</small>', off)}
        ${tileF('s-purple', IC.clipCheck, 'Pending Inventory', stage('pending'))}
      </div>
      <div class="sdash">
        <div class="panel">${panelH(IC.trend, 'Monthly Sourcing Trend')}<div class="chart-box"><canvas id="srcTrend"></canvas></div></div>
        <div class="panel">${panelH(IC.pie, 'Sourcing Status')}${donut('srcSt', list.length)}${legend([['#1e8e3e', 'Registered', stage('registered')], ['#f2b705', 'Pending Inventory', stage('pending')], ['#d93025', 'Closed / Sold', stage('closed')]])}</div>
        <div class="panel">${panelH(IC.pin, 'Vehicle Location')}${donut('srcLoc', list.length)}${legend([['#a3141c', 'In Yard', yard], ['#d6d9de', 'Offsite', off]])}</div>
      </div>
      <div class="sdash2">
        <div class="panel">${panelH(IC.doc, 'Recent Sourcing Activities', '<a class="plink" href="#/sourcing-records">View All Records →</a>')}
          ${recent.length ? `<ul class="sacts">${recent.map((r) => `<li data-src="${r.id}"><span class="a-ic">${IC.car}</span><div><b>${esc(srcVehicle(r))} – ${esc(r.plate || 'No plate')}</b><span>${esc(act(r))}</span></div><time>${IC.cal}${esc(srcWhen(r.updated_at || r.created_at))}</time>${sourcingPill(r)}</li>`).join('')}</ul>` : '<div class="empty">No sourcing records yet. Use <b>Add Sourced Vehicle</b> to register the first one.</div>'}</div>
        <div class="panel">${panelH(IC.bolt, 'Quick Actions')}
          <div class="qa"><a href="#/sourcing-add" class="hot" id="srcNew">${IC.plus}<span>Add Sourced Vehicle</span>${IC.chevR}</a>
          <a href="#/sourcing-records">${IC.list}<span>View Sourcing Records</span>${IC.chevR}</a>
          <button type="button" id="srcRep">${IC.chart}<span>Generate Sourcing Report</span>${IC.chevR}</button></div></div>
      </div>`,
    bind: () => {
      $('#srcPer').onchange = (e) => {
        ui.srcPer = e.target.value;
        render();
      };
      $('#srcNew').onclick = () => (ui.src = null);
      $('#srcRep').onclick = () => srcReport(list, label);
      $$('[data-src]').forEach(
        (li) => (li.onclick = () => srcModal(srcList().find((r) => r.id === +li.dataset.src)))
      );
      if (!window.Chart) return;
      const months = [4, 3, 2, 1, 0].map((i) => addMonthsP(today.slice(0, 7), -i)),
        inM = (p) => all.filter((r) => (r.sourcing_date || '').startsWith(p));
      charts.push(
        new Chart($('#srcTrend'), {
          type: 'bar',
          data: {
            labels: months.map(srcMonth),
            datasets: [
              {
                type: 'line',
                order: 1,
                label: 'Sourcing Value (KES M)',
                data: months.map((p) => +(sum(inM(p).map((r) => r.agreed_price)) / 1e6).toFixed(1)),
                borderColor: '#111827',
                backgroundColor: '#fff',
                pointBorderColor: '#111827',
                pointRadius: 4,
                borderWidth: 1.5,
                yAxisID: 'v',
              },
              {
                label: 'Vehicles Sourced',
                data: months.map((p) => inM(p).length),
                backgroundColor: '#e02424',
                borderRadius: 2,
                maxBarThickness: 34,
                order: 2,
                yAxisID: 'n',
              },
            ],
          },
          options: {
            maintainAspectRatio: false,
            plugins: {
              legend: {
                position: 'bottom',
                reverse: true,
                labels: { boxWidth: 10, font: { size: 11 } },
              },
            },
            scales: {
              n: { position: 'left', beginAtZero: true, ticks: { precision: 0 }, title: { display: true, text: 'Vehicles Sourced', font: { size: 10 } } },
              v: { position: 'right', beginAtZero: true, grid: { display: false }, title: { display: true, text: 'Sourcing Value (KES M)', font: { size: 10 } } },
              x: { grid: { display: false } },
            },
          },
        })
      );
      const ring = (id, data, colors) =>
        charts.push(
          new Chart($('#' + id), {
            type: 'doughnut',
            data: { datasets: [{ data: data.some(Boolean) ? data : [1], backgroundColor: data.some(Boolean) ? colors : ['#eceef1'], borderWidth: 2, borderColor: '#fff' }] },
            options: {
              cutout: '62%',
              maintainAspectRatio: false,
              plugins: { legend: { display: false }, tooltip: { enabled: data.some(Boolean) } },
            },
          })
        );
      ring('srcSt', [stage('registered'), stage('pending'), stage('closed')], ['#1e8e3e', '#f2b705', '#d93025']);
      ring('srcLoc', [yard, off], ['#a3141c', '#d6d9de']);
    },
  };
}
/** "Generate Sourcing Report": a printable list for the chosen period. */
function srcReport(list, label) {
  const t = (k) => sum(list.map((r) => r[k]));
  printHTML(`<div class="doc"><h1>${esc(App.business)}: Vehicle Sourcing Report</h1><p>${esc(label)} · printed ${srcDate(S().today)} · ${pl(list.length, 'vehicle')}</p>
    <table><thead><tr><th>Ref</th><th>Vehicle</th><th>Reg. no.</th><th>Seller / Owner</th><th>Ownership</th><th>Location</th><th>Status</th><th>Date</th><th style="text-align:right">Agreed (KES)</th><th style="text-align:right">Balance (KES)</th></tr></thead>
    <tbody>${list.map((r) => `<tr><td>${esc(r.ref)}</td><td>${esc(srcVehicle(r))}</td><td>${esc(r.plate || '')}</td><td>${esc((r.ownership === 'third' ? r.owner_name : r.seller_name) || '')}</td><td>${srcOwn(r)}</td><td>${srcLoc(r)}</td><td>${SRC_STAGE[srcStage(r)][0]}</td><td>${srcDate(r.sourcing_date)}</td><td style="text-align:right">${K(r.agreed_price)}</td><td style="text-align:right">${K(r.balance)}</td></tr>`).join('')}</tbody>
    <tfoot><tr><th colspan="8">Total</th><th style="text-align:right">${K(t('agreed_price'))}</th><th style="text-align:right">${K(t('balance'))}</th></tr></tfoot></table></div>`);
}

/* ---------- Sourcing Records ---------- */
/* What the records list shows as the status: the car's own stage once it is in the inventory
   (Pending Inspection, Available, Reserved, Sold), otherwise where the record is. */
function srcKey(r) {
  if (r.status === 'void') return 'void';
  if (r.status === 'draft' || r.status === 'rejected') return r.status;
  if (r.status === 'pending') return 'approval';
  const c = r.car_id ? car(r.car_id) : null;
  if (c) return invStage(c);
  return r.car_status === 'sold' ? 'sold' : 'pending';
}
const SRC_KEYS = {
  pending: 'Pending Inspection',
  attention: 'Needs Attention',
  available: 'Available',
  reserved: 'Reserved',
  sold: 'Sold',
  approval: 'Pending Approval',
  draft: 'Draft',
  rejected: 'Not approved',
  void: 'Voided',
};
function srcStatusPill(r) {
  const k = srcKey(r);
  if (INV_STAGE[k]) return invPill(k);
  const cls = { approval: 'warn', draft: 'gray', rejected: 'bad', void: 'gray' }[k] || 'gray';
  return `<span class="pill ${cls}">${SRC_KEYS[k]}</span>`;
}
const srcOverdue = (r) => r.due_date && r.owed > 0 && r.due_date < S().today;
/** The small line under the price in the list. */
function srcPriceSub(r) {
  if (r.ownership === 'third')
    return r.payments > 0 && !r.owed ? '<small class="g">Owner paid</small>' : '<small class="muted">To owner after sale</small>';
  if (r.agreed_price == null) return '';
  if (!r.owed) return '<small class="g">Paid in full</small>';
  return srcOverdue(r) ? `<small class="r">Overdue · ${K(r.owed).replace(/\.00$/, '')}</small>` : `<small class="muted">Balance · ${K(r.owed).replace(/\.00$/, '')}</small>`;
}
/** Why a record cannot be voided, or '' when it can. */
function srcVoidBlock(r) {
  if (r.status === 'void') return 'Already voided';
  if (srcKey(r) === 'sold') return 'Car sold: it cannot be voided';
  if (r.payments > 0 || (r.ownership === 'yard' && r.status !== 'draft' && num(r.deposit) > 0)) return 'Has payments: reverse them first';
  return '';
}
const SRC_PER_PAGE = 10;
function srcFilter() {
  const F = ui.srcF || {},
    qq = (F.q || '').toLowerCase().trim();
  return srcList().filter(
    (r) =>
      (F.st === 'void' ? r.status === 'void' : r.status !== 'void') &&
      (!F.own || r.ownership === F.own) &&
      (!F.loc || r.location === F.loc) &&
      (!F.st || F.st === 'void' || srcKey(r) === F.st) &&
      (!F.from || (r.sourcing_date || '') >= F.from) &&
      (!F.to || (r.sourcing_date || '') <= F.to) &&
      (!qq ||
        [r.ref, r.plate, r.make, r.model, r.seller_name, r.owner_name, r.chassis]
          .join(' ')
          .toLowerCase()
          .includes(qq))
  );
}
function viewSourcingRecords() {
  const F = ui.srcF || {},
    live = srcList().filter((r) => r.status !== 'void'),
    n = (...k) => live.filter((r) => k.includes(srcKey(r))).length,
    list = srcFilter(),
    pages = Math.max(1, Math.ceil(list.length / SRC_PER_PAGE)),
    page = Math.min(ui.srcPage || 1, pages),
    shown = list.slice((page - 1) * SRC_PER_PAGE, page * SRC_PER_PAGE),
    sel = (id, label, list_, cur) =>
      `<label class="ff"><span>${label}</span><select id="${id}"><option value="">All</option>${list_.map(([v, l]) => `<option value="${v}" ${cur === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>`,
    tileF = (cls, ic, l, v) =>
      `<div class="stile ${cls}"><span class="stile-ic">${ic}</span><div><span>${l}</span><b>${v}</b></div></div>`;
  return {
    title: 'Sourcing Records',
    icon: IC.target,
    sub: 'View, search and manage all vehicle sourcing transactions.',
    head: `<a class="btn red" href="#/sourcing-add" id="srcNew">${IC.plus} Add Sourced Vehicle</a>`,
    html: `<div class="stiles t4">
        ${tileF('s-red', IC.car, 'Total Records', live.length)}
        ${tileF('s-amber', IC.clock, 'Pending Inspection', n('pending', 'attention'))}
        ${tileF('s-green', IC.check, 'In Stock', n('available', 'reserved'))}
        ${tileF('s-blue', IC.clipCheck, 'Sold', n('sold'))}
      </div>
      <form class="panel sfilters" id="srcFl">
        <label class="ff q"><span>Search</span><span class="qbox">${IC.search}<input type="search" id="fQ" value="${esc(F.q || '')}" placeholder="Ref, reg. no., make, seller or owner…"></span></label>
        ${sel('fOwn', 'Sourcing Type', [['yard', 'Yard Owned'], ['third', 'Third-Party']], F.own)}
        ${sel('fLoc', 'Location', [['yard', 'In Yard'], ['offsite', 'Offsite']], F.loc)}
        ${sel('fSt', 'Status', Object.entries(SRC_KEYS), F.st)}
        <label class="ff"><span>Date From</span><input type="date" id="fFrom" value="${esc(F.from || '')}"></label>
        <label class="ff"><span>Date To</span><input type="date" id="fTo" value="${esc(F.to || '')}"></label>
        <div class="ff-b"><button class="btn red">${IC.search} Search</button><button type="button" class="btn" id="fReset">${IC.refresh} Reset</button></div>
      </form>
      <div class="panel">${panelH(IC.car, 'Sourcing Records', `<span class="muted">${pl(list.length, 'record')}${F.st === 'void' ? '' : ' · voided records hidden'}</span>`)}
        ${
          shown.length
            ? `<div class="tbl-wrap"><table class="tbl srct"><thead><tr><th>Sourcing Ref</th><th>Vehicle</th><th>Seller / Owner</th><th>Type</th><th>Price (KES)</th><th>Status</th><th>Date</th><th class="c">Actions</th></tr></thead><tbody>${shown
                .map((r) => {
                  const who = r.ownership === 'third' ? [r.owner_name, r.owner_phone] : [r.seller_name, r.seller_phone];
                  return `<tr class="${r.status === 'void' ? 'voided' : ''}"><td class="nw"><a href="#" class="sref" data-view="${r.id}">${esc(r.ref)}</a><div class="muted">${esc(r.plate || '—')}</div></td>
                  <td><span class="vcell"><i>${IC.car}</i><span><b>${esc(srcVehicle(r))}</b><small class="loc ${r.location === 'offsite' ? 'o' : ''}">${IC.pin}${srcLoc(r)}</small></span></span></td>
                  <td><b>${esc(who[0] || '—')}</b><div class="muted">${esc(who[1] || '')}</div></td>
                  <td>${srcOwnPill(r)}</td>
                  <td class="nw"><b class="num">${r.agreed_price != null ? K(r.agreed_price).replace(/\.00$/, '') : '—'}</b><div>${srcPriceSub(r)}</div></td>
                  <td>${srcStatusPill(r)}</td><td class="nw">${srcDate(r.sourcing_date)}</td>
                  <td class="nw c"><span class="iacts"><button type="button" class="ib" data-view="${r.id}" title="View" aria-label="View ${esc(r.ref)}">${IC.eye}</button>${r.status === 'void' ? '' : `<button type="button" class="ib" data-edit-src="${r.id}" title="Edit" aria-label="Edit ${esc(r.ref)}">${IC.edit}</button><button type="button" class="ib" data-more="${r.id}" title="More" aria-label="More actions for ${esc(r.ref)}">⋯</button>`}</span></td></tr>`;
                })
                .join('')}</tbody></table></div>`
            : `<div class="empty">${srcList().length ? 'No records match these filters.' : 'No sourcing records yet. Use <b>Add Sourced Vehicle</b> to register the first one.'}</div>`
        }
        ${list.length ? srcPager(list.length, page, pages) : ''}
      </div>`,
    bind: () => {
      $('#srcNew').onclick = () => (ui.src = null);
      $('#srcFl').onsubmit = (e) => {
        e.preventDefault();
        ui.srcF = {
          q: $('#fQ').value,
          own: $('#fOwn').value,
          loc: $('#fLoc').value,
          st: $('#fSt').value,
          from: $('#fFrom').value,
          to: $('#fTo').value,
        };
        ui.srcPage = 1;
        render();
      };
      $('#fReset').onclick = () => {
        ui.srcF = {};
        ui.srcPage = 1;
        render();
      };
      $$('[data-pg]').forEach(
        (b) =>
          (b.onclick = () => {
            ui.srcPage = +b.dataset.pg;
            render();
          })
      );
      bindSrcRows();
    },
  };
}
function srcPager(total, page, pages) {
  const nums = [];
  for (let p = 1; p <= pages; p++)
    if (p === 1 || p === pages || Math.abs(p - page) <= 2) nums.push(p);
    else if (nums[nums.length - 1] !== '…') nums.push('…');
  return `<div class="spager"><span>Showing <b>${(page - 1) * SRC_PER_PAGE + 1} – ${Math.min(total, page * SRC_PER_PAGE)}</b> of <b>${total}</b> records</span><div class="pg">
    <button type="button" data-pg="${page - 1}" ${page === 1 ? 'disabled' : ''} aria-label="Previous page">${IC.chevL}</button>${nums.map((p) => (p === '…' ? '<span>…</span>' : `<button type="button" data-pg="${p}" class="${p === page ? 'on' : ''}">${p}</button>`)).join('')}<button type="button" data-pg="${page + 1}" ${page === pages ? 'disabled' : ''} aria-label="Next page">${IC.chevR}</button></div></div>`;
}
const srcRec = (id) => srcList().find((r) => r.id === +id);
/** Record a payment to the seller (or the owner after a third-party sale). */
function srcPay(r) {
  const c = r && r.car_id ? car(r.car_id) : null;
  if (!c) return toast('The car is not in the inventory yet, so payments cannot be recorded.');
  payoutModal(c);
}
/** The "⋯" menu on a row. */
function srcMore(btn, r) {
  $$('.smenu').forEach((m) => m.remove());
  const block = srcVoidBlock(r),
    canPay = r.car_id && car(r.car_id) && r.owed > 0 && (r.ownership === 'yard' || srcKey(r) === 'sold'),
    m = document.createElement('div');
  m.className = 'smenu';
  m.innerHTML = `${canPay ? `<button type="button" data-a="pay">${IC.plus} Record Payment to ${r.ownership === 'yard' ? 'Seller' : 'Owner'}</button>` : ''}
    <button type="button" data-a="print">${IC.print} Print Record</button>
    ${['draft', 'rejected'].includes(r.status) ? `<button type="button" data-a="del" class="r">${IC.trash} Delete Draft</button>` : `<button type="button" data-a="void" class="r" ${block || !isManagerUp() ? 'disabled' : ''}>${IC.x} Void Record${block ? `<small>${esc(block)}</small>` : ''}</button>`}`;
  document.body.appendChild(m);
  const b = btn.getBoundingClientRect();
  m.style.top = b.bottom + window.scrollY + 4 + 'px';
  m.style.left = Math.max(8, b.right + window.scrollX - 230) + 'px';
  const off = (e) => {
    if (!m.contains(e.target)) {
      m.remove();
      document.removeEventListener('mousedown', off);
    }
  };
  setTimeout(() => document.addEventListener('mousedown', off), 0);
  m.onclick = (e) => {
    const a = e.target.closest('[data-a]');
    if (!a || a.disabled) return;
    m.remove();
    const k = a.dataset.a;
    if (k === 'pay') srcPay(r);
    if (k === 'print') srcPrint(r);
    if (k === 'void') srcVoid(r);
    if (k === 'del')
      confirmBox('Delete this draft?', `Delete ${esc(r.ref)} (${esc(srcVehicle(r))} ${esc(r.plate || '')})? The activity log keeps a note of it.`, 'Delete', async () => {
        await API.post('sourcing.delete', { id: r.id });
        await refresh('Draft deleted');
      });
  };
}
const isManagerUp = () => ['owner', 'manager'].includes(App.me?.role);
function bindSrcRows() {
  $$('[data-view]').forEach(
    (b) =>
      (b.onclick = (e) => {
        e.preventDefault();
        srcModal(srcRec(b.dataset.view));
      })
  );
  $$('[data-edit-src]').forEach((b) => (b.onclick = () => srcEdit(srcRec(b.dataset.editSrc))));
  $$('[data-more]').forEach(
    (b) =>
      (b.onclick = (e) => {
        e.stopPropagation();
        srcMore(b, srcRec(b.dataset.more));
      })
  );
}

/* ---------- Void a record (Figma 04, frame 05) ---------- */
function srcVoid(r) {
  const block = srcVoidBlock(r);
  if (block) return toast(block);
  const reasons = S().sourcing_void_reasons || ['Entered by mistake', 'Duplicate record', 'Owner withdrew the car', 'Deal cancelled', 'Other'],
    c = r.car_id ? car(r.car_id) : null,
    who = r.ownership === 'third' ? r.owner_name : r.seller_name;
  const bg = modal(
    '',
    `<div class="void-t"><div class="void-ic">${IC.x}</div><h2>Void this sourcing record?</h2>
      <p class="muted">${esc(r.ref)} · ${esc(srcVehicle(r))} · ${esc(r.plate || '')}${who ? ' · ' + esc(who) : ''}</p></div>
      <div class="void-what"><b>What happens</b><ul>
        <li>The record is marked Voided and hidden from lists and reports.</li>
        <li>It stays in the record history and can no longer be edited.</li>
        ${c ? `<li>${esc(r.plate || 'The car')} is removed from the inventory (${esc(c.stock_no || '')}).</li>` : ''}
      </ul></div>
      <label class="field"><span>Reason ${srcReq}</span><select id="vR"><option value="">Select a reason</option>${reasons.map((x) => `<option>${esc(x)}</option>`).join('')}</select></label>
      <label class="field"><span>Notes <small class="muted">(optional)</small></span><textarea id="vN" rows="2" maxlength="500" placeholder="Add any detail that explains the void"></textarea></label>
      <label class="field"><span>Type VOID to confirm ${srcReq}</span><input id="vC" autocomplete="off" placeholder="VOID"></label>
      <div class="hint warn">${IC.info} Only managers can void records. A record with payments to a seller or owner can’t be voided: reverse the payment first.</div>`,
    [
      { label: 'Cancel', cls: 'f-left' },
      {
        label: `${IC.x} Void Record`,
        cls: 'primary red',
        fn: async (bg) => {
          const reason = $('#vR', bg).value,
            confirm = $('#vC', bg).value.trim();
          if (!reason) throw new Error('Choose the reason for voiding.');
          if (confirm !== 'VOID') throw new Error('Type VOID in capitals to confirm.');
          await API.post('sourcing.void', { id: r.id, reason, note: $('#vN', bg).value.trim(), confirm });
          await refresh(`${r.ref} voided`);
        },
      },
    ],
    'done-m void-m'
  );
  $('#vR', bg).focus();
}

/* ---------- Sourcing Record Details (Figma 04, frames 03 and 04) ---------- */
function srcPayments(r) {
  const c = r.car_id ? car(r.car_id) : null,
    list = (c && c.payouts ? c.payouts : []).filter((x) => x.approval !== 'rejected').map((x) => ({ ...x }));
  if (r.ownership === 'yard' && num(r.deposit) > 0)
    list.unshift({ date: r.sourcing_date, amount: r.deposit, method: 'At sourcing', reference: '', by_name: r.by_name, approval: 'approved' });
  return list;
}
function srcModal(r) {
  if (!r) return;
  const c = r.car_id ? car(r.car_id) : null,
    yard = r.ownership === 'yard',
    draft = ['draft', 'rejected'].includes(r.status),
    voided = r.status === 'void',
    pays = srcPayments(r),
    last = pays[pays.length - 1],
    rows = (list) =>
      list
        .filter(Boolean)
        .map(([l, v, cls]) => `<div class="rv"><span>${l}:</span><b class="${cls || ''}">${v == null || v === '' ? '—' : esc(v)}</b></div>`)
        .join(''),
    box = (ic, t, body, right = '', cls = '') => `<div class="rbox ${cls}"><div class="rbox-h">${ic}<b>${t}</b>${right}</div>${body}</div>`,
    stat = (l, v, sub = '', cls = '') => `<div class="dstat"><span>${l}</span><b class="${cls}">${v}</b>${sub ? `<small>${sub}</small>` : ''}</div>`,
    over = srcOverdue(r),
    fileRow = r.agreement_file
      ? `<div class="dfile"><i class="ftag">${srcFileKind(r.agreement_name)}</i><div><b>${esc(r.agreement_name || 'Agreement')}</b><span>${srcFileKind(r.agreement_name)}${r.agreement_size ? ' · ' + srcMB(r.agreement_size) : ''}</span></div><a class="ib" href="api/?r=sourcing.file&id=${r.id}" target="_blank" rel="noopener" title="View" aria-label="View agreement">${IC.eye}</a><a class="ib" href="api/?r=sourcing.file&id=${r.id}&download=1" title="Download" aria-label="Download agreement">${IC.dl}</a></div>`
      : `<div class="muted">${r.agreement_gen ? 'Signed copy not uploaded yet.' : 'No agreement uploaded.'}</div>`;
  const genRow = r.agreement_gen
    ? `<div class="dfile"><i class="ftag">DOC</i><div><b>Sales Agreement (generated)</b><span>${agrPill(r.agreement_gen, r.agreement_file)} · ${esc(agrWhen(r.agreement_gen.generated_at))}</span></div><button type="button" class="ib" id="srcAgrV" title="View" aria-label="View the generated agreement">${IC.eye}</button><button type="button" class="ib" id="srcAgrP" title="Print" aria-label="Print the generated agreement">${IC.print}</button></div>`
    : '';
  const vehicle = box(
    IC.car,
    'Vehicle Details',
    rows([
      ['Registration Number', r.plate],
      ['Make', r.make],
      ['Model', r.model],
      ['Colour', r.color],
      ['Year of Manufacture', r.year],
      ['Mileage', srcKm(r.mileage)],
      ['Transmission', srcTrans(r.transmission)],
      ['Chassis Number', r.chassis],
      ['Engine No.', r.engine_no],
      ['Log Book No.', r.logbook_no],
      ['Vehicle Location', srcLoc(r)],
    ])
  );
  const canPay = !voided && c && r.owed > 0 && (yard || srcKey(r) === 'sold');
  const payTable = `<table class="tbl ptbl"><thead><tr><th>Date</th><th>Amount (KES)</th><th>Method</th><th>Reference</th><th>Recorded by</th></tr></thead><tbody>${
    pays.length
      ? pays
          .map((x) => `<tr><td class="nw">${srcDate(x.date)}</td><td class="num">${K(x.amount).replace(/\.00$/, '')}${x.approval === 'pending' ? ' <small class="muted">(awaiting approval)</small>' : ''}</td><td>${esc(x.method ? (x.method === 'At sourcing' ? x.method : x.method[0].toUpperCase() + x.method.slice(1)) : '—')}</td><td>${esc(x.reference || '—')}</td><td>${esc(x.by_name || '—')}</td></tr>`)
          .join('')
      : '<tr><td colspan="5" class="muted">No payments recorded yet.</td></tr>'
  }</tbody></table>${r.owed > 0 && yard ? `<div class="pbal ${over ? 'r' : ''}">Balance ${esc(KES(r.owed))}${r.due_date ? ` · ${over ? 'was due' : 'due'} ${srcDate(r.due_date)}` : ''}${over ? ` · ${Math.round((D(S().today) - D(r.due_date)) / 864e5)} days overdue` : ''}</div>` : ''}`;
  const body = yard
    ? `<div class="dstats">
        ${stat('Agreed Price', srcKES(r.agreed_price))}
        ${stat('Paid to Seller', srcKES(r.paid), pays.length ? `${pl(pays.length, 'payment')} · ${srcDate(last.date)}` : '', 'g')}
        ${stat('Balance to Seller', srcKES(r.owed), r.owed > 0 && r.due_date ? `${over ? 'Overdue · was due' : 'Due'} ${srcDate(r.due_date)}` : r.owed ? '' : 'Paid in full', r.owed > 0 ? 'r' : 'g')}
        ${stat('Sourcing Date', srcDate(r.sourcing_date), c ? `Inventory: ${esc(c.stock_no || '')}` : '')}
      </div>
      <div class="rgrid fg">${vehicle}<div class="rcol">
        ${box(IC.user, 'Seller / Supplier Details', rows([['Full Name', r.seller_name], ['National ID', r.seller_id_no], ['KRA PIN', r.seller_kra], ['Phone Number', r.seller_phone]]))}
        ${box(IC.user, 'Buyer Details', r.buyer_type ? rows([['Buyer Type', (S().sourcing_buyers || {})[r.buyer_type] || (r.buyer_type === 'owner' ? 'Business Owner' : 'Yard Staff')], ['Full Name', r.buyer_name], ['National ID', r.buyer_id_no], ['KRA PIN', r.buyer_kra], ['Phone Number', r.buyer_phone]]) : '<div class="muted">No buyer recorded.</div>')}
      </div>
      ${box(IC.tag, 'Payments to Seller', payTable, canPay ? `<button type="button" class="btn sm red-o" id="srcPayB">${IC.plus} Record Payment</button>` : '', 'wide2')}
      ${box(IC.doc, 'Terms and Documents', rows([['Commission', num(r.commission) ? KES(r.commission) : ''], ['Payment Arrangement', r.arrangement]]) + genRow + fileRow)}
      </div>`
    : `<div class="dstats">
        ${stat('Agreed Price (to owner)', srcKES(r.agreed_price), 'Paid to owner after the sale')}
        ${stat('Paid to Owner', r.payments > 0 ? srcKES(r.payments) : 'After the sale', r.payments > 0 ? '' : 'Nothing paid yet', 'g')}
        ${stat('Sourcing Date', srcDate(r.sourcing_date))}
        ${stat('Inventory Record', c ? `<a href="#" id="srcInv">${esc(c.stock_no || 'Open')}</a>` : '—', c ? 'View in inventory ›' : '')}
      </div>
      <div class="rgrid fg">${vehicle}<div class="rcol">
        ${box(IC.user, 'Owner Details', rows([['Full Name', r.owner_name], ['National ID', r.owner_id_no], ['KRA PIN', r.owner_kra], ['Phone Number', r.owner_phone]]))}
        <div class="tp-box">${IC.info}<div><b>Third-party car, not bought by the yard</b><span>No seller, buyer or payment is recorded for this car. ${esc(r.owner_name || 'The owner')} is paid the agreed price after the car is sold. Anything the car sells for above ${esc(srcKES(r.agreed_price))} is the yard’s income.</span></div></div>
      </div>
      ${box(IC.doc, 'Agreed Price and Owner Agreement', `<div class="rterms"><div class="tp-price"><small>Agreed Price (to owner)</small><b>${esc(srcKES(r.agreed_price))}</b><span>Paid after sale</span></div><div>${fileRow}<p class="muted tp-sig">Signed by ${esc(r.owner_name || 'the owner')} and ${esc(r.by_name || '—')} · ${esc(srcDate(r.sourcing_date))}</p></div></div>${pays.length ? payTable : ''}`, canPay ? `<button type="button" class="btn sm red-o" id="srcPayB">${IC.plus} Record Payment</button>` : '', 'wide')}
      </div>`;
  const bg = modal(
    `<span class="mh-ic">${IC.car}</span><span class="mh-t"><b>Sourcing Record Details</b><small><em>${esc(r.ref)}</em> · Created ${esc(srcWhen(r.created_at))}${r.by_name ? ' by ' + esc(r.by_name) : ''}</small></span><span class="mh-p">${srcStatusPill(r)}${srcOwnPill(r)}${srcLocPill(r)}</span>`,
    `${r.status === 'rejected' && r.reject_reason ? `<div class="hint warn">Not approved: ${esc(r.reject_reason)}</div>` : ''}
    ${voided ? `<div class="hint warn">Voided ${esc(srcWhen(r.voided_at))}: ${esc(r.void_reason || '')}${r.void_note ? ' · ' + esc(r.void_note) : ''}</div>` : ''}
    ${body}
    ${r.remarks ? `<div class="hint">${esc(r.remarks)}</div>` : ''}
    ${r.updated_at ? `<div class="muted dby">Last updated ${esc(srcWhen(r.updated_at))}${r.edited_name ? ' by ' + esc(r.edited_name) : ''}</div>` : ''}`,
    [
      { label: 'Close', cls: 'f-left' },
      draft
        ? {
            label: `${IC.trash} Delete`,
            cls: 'danger',
            fn: async () => {
              await API.post('sourcing.delete', { id: r.id });
              await refresh('Record deleted');
            },
          }
        : null,
      /* The owner approves or turns down a record a manager saved (it then joins the inventory). */
      isOwner() && r.status === 'pending'
        ? {
            label: `${IC.x} Not Approve`,
            cls: 'danger',
            fn: async () =>
              setTimeout(
                () =>
                  confirmBox(
                    'Not approve this record?',
                    `<b>${esc(r.ref)}</b> · ${esc(srcVehicle(r))} ${esc(r.plate || '')}<br>It goes back to the manager to correct. Give the reason.`,
                    'Not Approve',
                    async (why) => {
                      await API.post('approvals.decide', { type: 'sourcing', id: r.id, approve: false, reason: why });
                      await refresh('Sent back to the manager');
                    },
                    true
                  ),
                0
              ),
          }
        : null,
      isOwner() && r.status === 'pending'
        ? {
            label: `${IC.check} Approve`,
            cls: 'primary',
            fn: async () => {
              await API.post('approvals.decide', { type: 'sourcing', id: r.id, approve: true });
              await refresh(`${r.ref} approved and added to the inventory`);
            },
          }
        : null,
      { label: `${IC.print} Print Record`, fn: async () => (srcPrint(r), false) },
      voided
        ? null
        : {
            label: `${IC.edit} ${draft ? (r.status === 'rejected' ? 'Correct and Save Again' : 'Continue Draft') : 'Edit Record'}`,
            cls: isOwner() && r.status === 'pending' ? '' : 'primary red',
            fn: async () => setTimeout(() => srcEdit(r), 0),
          },
    ].filter(Boolean),
    'xwide'
  );
  bg.classList.add('src-m');
  if ($('#srcAgrV', bg)) $('#srcAgrV', bg).onclick = () => agrModal(r.agreement_gen, { sub: `${r.ref} · ${[r.plate, r.make, r.model].filter(Boolean).join(' ')}` });
  if ($('#srcAgrP', bg)) $('#srcAgrP', bg).onclick = () => agrPrint(r.agreement_gen);
  if ($('#srcPayB', bg))
    $('#srcPayB', bg).onclick = () => {
      bg._close();
      srcPay(r);
    };
  if ($('#srcInv', bg))
    $('#srcInv', bg).onclick = (e) => {
      e.preventDefault();
      bg._close();
      invGo('inventory-vehicle', c.id);
    };
}
function srcPrint(r) {
  const row = (l, v) => `<tr><th>${l}</th><td>${esc(v == null || v === '' ? '—' : v)}</td></tr>`;
  printHTML(`<div class="doc"><h1>Sourcing Record ${esc(r.ref)}</h1><p>${esc(App.business)} · ${SRC_KEYS[srcKey(r)]} · created ${esc(srcWhen(r.created_at))}</p>
    <h2>Vehicle</h2><table>${row('Registration', r.plate)}${row('Make / model', srcVehicle(r))}${row('Chassis number', r.chassis)}${row('Engine number', r.engine_no)}${row('Log book number', r.logbook_no)}${row('Colour', r.color)}${row('Year', r.year)}${row('Mileage', srcKm(r.mileage))}${row('Transmission', srcTrans(r.transmission))}${row('Sourcing type', srcOwn(r))}${row('Location', srcLoc(r))}</table>
    <h2>Seller / supplier</h2><table>${row('Name', r.seller_name)}${row('National ID', r.seller_id_no)}${row('KRA PIN', r.seller_kra)}${row('Phone', r.seller_phone)}</table>
    ${r.ownership !== 'yard' ? `<h2>Third-party owner</h2><table>${row('Name', r.owner_name)}${row('National ID', r.owner_id_no)}${row('KRA PIN', r.owner_kra)}${row('Phone', r.owner_phone)}</table>` : ''}
    ${r.buyer_type ? `<h2>Buyer</h2><table>${row('Buyer type', (S().sourcing_buyers || {})[r.buyer_type])}${row('Name', r.buyer_name)}${row('National ID', r.buyer_id_no)}${row('KRA PIN', r.buyer_kra)}${row('Phone', r.buyer_phone)}</table>` : ''}
    <h2>Terms</h2><table>${row('Agreed price', srcKES(r.agreed_price))}${row('Deposit paid', srcKES(r.deposit))}${row('Balance', srcKES(r.balance))}${row('Commission', num(r.commission) ? KES(r.commission) : '')}${row('Payment arrangement', r.arrangement)}${row('Sourcing date', srcDate(r.sourcing_date))}${row('Agreement', r.agreement_name || (r.agreement_file ? 'On file' : 'Not uploaded'))}</table></div>`);
}

/* ---------- Edit Sourcing Record: a full page (Figma 04, frames 06 to 08) ---------- */
function srcEdit(r) {
  if (!r) return;
  if (['draft', 'rejected'].includes(r.status)) return srcOpen(r);
  if (r.status === 'void') return toast('A voided record cannot be edited.');
  ui.srcEd = {
    id: r.id,
    file: null,
    onFile: !!r.agreement_file,
    fileName: r.agreement_name || '',
    fileSize: r.agreement_size || 0,
    agr: r.agreement_gen || null,
    d: { ...r, buyer_type: r.buyer_type || 'staff' },
    orig: r.ownership,
    editing: true,
  };
  if (location.hash === '#/sourcing-edit') render();
  else location.hash = '#/sourcing-edit';
}
function viewSourcingEdit() {
  const f = ui.srcEd,
    r = f && srcRec(f.id);
  if (!f || !r) {
    setTimeout(() => (location.hash = '#/sourcing-records'), 0);
    return { title: 'Edit Sourcing Record', html: '<div class="empty">Choose a record to edit in Sourcing Records.</div>', bind: () => {} };
  }
  const third = f.d.ownership === 'third';
  return {
    title: 'Edit Sourcing Record',
    icon: IC.edit,
    badge: srcStatusPill(r),
    crumbs: [['sourcing-records', 'Sourcing Records']],
    crumb: `Edit ${esc(r.ref)}`,
    sub: `<em class="ref">${esc(r.ref)}</em> · ${esc(srcVehicle(r))} · ${esc(r.plate || '')} · Last updated ${esc(srcWhen(r.updated_at || r.created_at))}${r.edited_name || r.by_name ? ' by ' + esc(r.edited_name || r.by_name) : ''}`,
    head: `<span class="stype-pill ${third ? 'third' : ''}"><i></i>Sourcing type: ${third ? 'Third-Party' : 'Yard Owned'}<a href="#" id="srcType">Change</a></span>`,
    html: `<form id="srcE" class="srcw" autocomplete="off" novalidate><div class="panel spanel">
      ${r.car_id ? '<div class="hint">This vehicle is in the inventory. Changes to the vehicle and the seller or owner are copied to its inventory record.</div>' : ''}
      ${srcFieldsHTML(f, true)}
      <label class="sf w4 sreason" data-k="reason"><span>Reason for change <small class="auto">(saved in the record history)</small></span><input name="reason" id="srcWhy" maxlength="300" placeholder="e.g. Agreed price changed after renegotiation with the seller"></label>
      <div class="src-acts in"><span class="muted req-n">${srcReq} Required fields</span><span class="grow"></span><button type="button" class="btn big" id="srcCancel">Cancel</button><button type="button" class="btn red big" id="srcSaveE">${IC.check} Save Changes</button></div>
      <div class="err" id="srcErr"></div></div></form>`,
    bind: () => {
      const root = $('#srcE'),
        err = (m) => ($('#srcErr').innerHTML = m || '');
      root.onsubmit = (e) => e.preventDefault();
      /* Amount Paid comes from recorded payments, so it is locked here (unless the type changes). */
      const dep = $('[data-k="deposit"]', root);
      if (dep && f.orig === 'yard') {
        dep.classList.add('locked');
        $('input', dep).readOnly = true;
        $('span', dep).insertAdjacentHTML('beforeend', '<small class="auto">From recorded payments</small>');
        $('.kes', dep).insertAdjacentHTML('beforeend', `<i class="lock">${IC.lock || '🔒'}</i>`);
      }
      bindSrcFields(root, f, err);
      $('#srcCancel').onclick = () => {
        ui.srcEd = null;
        location.hash = '#/sourcing-records';
      };
      $('#srcType').onclick = (e) => {
        e.preventDefault();
        srcCollect(root, f);
        srcChangeType(f);
      };
      $('#srcSaveE').onclick = async (e) => {
        const btn = e.currentTarget;
        srcCollect(root, f);
        const m = srcValidate(root, f);
        if (m) return err(m);
        btn.disabled = true;
        try {
          const res = await API.post('sourcing.update', { ...srcPayload(f), reason: $('#srcWhy').value.trim(), new_file: f.file ? f.file.name : '' });
          await srcUpload(f);
          ui.srcEd = null;
          await loadState();
          location.hash = '#/sourcing-records';
          render();
          srcSaved(srcRec(r.id) || { ...r, ...f.d }, res);
        } catch (x) {
          err(esc(x.message));
          btn.disabled = false;
        }
      };
    },
  };
}
function srcSaved(r, res) {
  const ch = res.changes || [],
    v = (x) => esc(x == null || x === '' ? '—' : x);
  modal(
    '',
    `<div class="done"><div class="done-ic">${IC.check}</div><h2>Changes Saved</h2><p>${esc(r.ref)} · ${esc(srcVehicle(r))} · ${esc(r.plate || '')} has been updated.</p>
      ${
        ch.length
          ? `<table class="tbl chg"><thead><tr><th>What changed</th><th>Before</th><th>After</th></tr></thead><tbody>${ch
              .map((c) => `<tr><td><b>${esc(c.label)}</b></td><td class="muted">${v(c.from)}</td><td class="g">→ ${v(c.to)}${c.auto ? ' <small class="muted">auto-calculated</small>' : ''}</td></tr>`)
              .join('')}</tbody></table>`
          : ''
      }
      ${res.reason ? `<div class="chg-why"><b>Reason:</b> ${esc(res.reason)}<small>Saved by ${esc(res.by || App.me?.name || '')} · ${esc(srcWhen(res.updated_at))} · logged in the record history</small></div>` : `<div class="done-note">${IC.info}<span>Saved by ${esc(res.by || App.me?.name || '')} · ${esc(srcWhen(res.updated_at))}. The change is logged in the record history.</span></div>`}</div>`,
    [
      { label: `${IC.eye} View Record`, fn: async () => setTimeout(() => srcModal(srcRec(r.id)), 0) },
      { label: `${IC.edit} Edit Again`, fn: async () => setTimeout(() => srcEdit(srcRec(r.id)), 0) },
      { label: `${IC.list} Back to Records`, cls: 'primary red' },
    ],
    'done-m'
  );
}

/** Amount in words for the agreement wording, e.g. "Five hundred and forty thousand shillings". */
function amountWords(n) {
  n = Math.round(num(n));
  if (!n) return '';
  const a =
      'one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(
        ' '
      ),
    t = 'twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
  const h = (x) => {
    let s = '';
    if (x >= 100) {
      s = a[Math.floor(x / 100) - 1] + ' hundred';
      x %= 100;
      if (x) s += ' and ';
    }
    if (x >= 20) s += t[Math.floor(x / 10) - 2] + (x % 10 ? '-' + a[(x % 10) - 1] : '');
    else if (x) s += a[x - 1];
    return s;
  };
  const parts = [];
  [
    [1e9, 'billion'],
    [1e6, 'million'],
    [1e3, 'thousand'],
  ].forEach(([v, l]) => {
    if (n >= v) {
      parts.push(h(Math.floor(n / v)) + ' ' + l);
      n %= v;
    }
  });
  if (n) parts.push((parts.length && n < 100 ? 'and ' : '') + h(n));
  const s = parts.join(' ');
  return s[0].toUpperCase() + s.slice(1) + ' shillings';
}

