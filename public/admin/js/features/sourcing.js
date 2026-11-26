'use strict';

/* ================= VEHICLE SOURCING (BP-001) =================
   Dashboard, the four-step "Add Sourced Vehicle" form with its review screen, and the records.
   A record is a draft until it is saved for approval; once approved it becomes a car in the
   inventory and the two stay linked. */

const SRC_STEPS = ['Vehicle', 'Parties', 'Terms', 'Documents', 'Review'];
const SRC_CLS = { draft: 'gray', pending: 'warn', approved: 'good', rejected: 'bad' };
const srcList = () => S().sourcings || [];
const sourcingPill = (r) =>
  `<span class="pill ${SRC_CLS[r.status] || 'gray'}">${esc((S().sourcing_status || {})[r.status] || r.status)}</span>`;
const srcOwn = (r) => (r.ownership === 'yard' ? 'Yard-Owned' : 'Third-Party');
const srcLoc = (r) => (S().locations || {})[r.location] || 'In yard';
const srcVehicle = (r) => [r.year, r.make, r.model].filter(Boolean).join(' ') || 'Vehicle';

/** A new, empty form. */
function srcBlank() {
  return {
    step: 1,
    id: null,
    file: null,
    onFile: false,
    fileName: '',
    d: { ownership: 'yard', location: 'yard', buyer_on: true, buyer_type: 'owner' },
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
    d: { ...r, buyer_on: !!r.buyer_type, buyer_type: r.buyer_type || 'owner' },
  };
  location.hash = '#/sourcing-add';
}

/* ---------- the form ---------- */
const srcReq = '<i class="req">*</i>';
const srcField = (label, ctl, req = true, cls = '') =>
  `<label class="sf ${cls}"><span>${label}${req ? srcReq : ''}</span>${ctl}</label>`;
const srcInput = (id, d, ph, extra = '') =>
  `<input id="${id}" value="${esc(d ?? '')}" placeholder="${esc(ph)}" ${extra}>`;
const srcRadio = (name, list, cur) =>
  `<div class="sr">${list.map(([v, l]) => `<label><input type="radio" name="${name}" value="${v}" ${cur === v ? 'checked' : ''}> ${esc(l)}</label>`).join('')}</div>`;

function srcStepper(step) {
  const shown = step === 5 ? ['Vehicle', 'Parties', 'Terms', 'Review'] : SRC_STEPS.slice(0, 4),
    at = step === 5 ? 4 : step;
  return `<ol class="stepper">${shown
    .map((l, i) => {
      const n = i + 1,
        cls = n < at ? 'done' : n === at ? 'on' : '';
      return `<li class="${cls}"><button type="button" data-step="${n === 4 && step === 5 ? 5 : n}" ${n > at ? 'disabled' : ''}><b>${n < at ? IC.check : n}</b><span>${l}</span></button></li>`;
    })
    .join('')}</ol>`;
}

function srcStepHTML(f) {
  const d = f.d,
    yrs = [];
  for (let y = +S().today.slice(0, 4) + 1; y >= 1980; y--) yrs.push(String(y));
  if (f.step === 1)
    return `<div class="panel">${panelH(IC.car, 'Vehicle &amp; ownership', '<span class="sstep">Step 1 of 4</span>')}
      <div class="sg">
        ${srcField('Registration Number', srcInput('sPlate', d.plate, 'KXX 123X', 'maxlength="12"'))}
        ${srcField('Vehicle Make', `<select id="sMake">${opts(MAKES, d.make || '', 'Select make')}</select>`)}
        ${srcField('Model', srcInput('sModel', d.model, 'e.g. Prado'))}
        ${srcField('Chassis Number', srcInput('sChassis', d.chassis, 'Enter chassis number'))}
        ${srcField('Engine No.', srcInput('sEngine', d.engine_no, 'Enter engine number'))}
        ${srcField('Log book No.', srcInput('sLogbook', d.logbook_no, 'Enter log book number'))}
        ${srcField('Colour', `<select id="sColour">${opts(COLOURS, d.color || '', 'Select colour')}</select>`)}
        ${srcField('Year of Manufacture', `<select id="sYear">${opts(yrs, d.year ? String(d.year) : '', 'Select year')}</select>`, false)}
      </div>
      <div class="sline"><span>Ownership${srcReq}</span>${srcRadio(
        'sOwn',
        [
          ['yard', 'Yard-Owned'],
          ['third', 'Third-Party'],
        ],
        d.ownership
      )}</div>
      <div class="sline"><span>Vehicle Location${srcReq}</span>${srcRadio(
        'sLoc',
        [
          ['yard', 'In Yard'],
          ['offsite', 'Offsite'],
        ],
        d.location
      )}</div></div>`;
  if (f.step === 2)
    return `<div class="panel">${panelH(IC.people, 'Seller, Owner &amp; Buyer', '<span class="sstep">Step 2 of 4</span>')}
      <h3 class="sh">Seller / Supplier Details</h3>
      <div class="sg g3">
        ${srcField("Seller's Full Name", srcInput('sSeller', d.seller_name, "Enter seller's full name"))}
        ${srcField('Seller National ID / KRA PIN', srcInput('sSellerId', d.seller_id_no, "Enter seller's national ID or KRA PIN"))}
        ${srcField('Phone Number', srcInput('sSellerPh', d.seller_phone, 'e.g. 0722 123 456', 'inputmode="tel"'))}
        ${srcField('Address', srcInput('sSellerAd', d.seller_address, 'Town, estate or P.O. Box'), false, 'wide')}
      </div>
      ${
        d.ownership === 'third'
          ? `<div class="sbox"><h3 class="sh red">${IC.people} Third-Party Owner Details <small>(Required if Third-Party Owned)</small></h3>
        <div class="sg">
          ${srcField("Owner's Full Name", srcInput('sOwner', d.owner_name, "Enter owner's full name"))}
          ${srcField('Owner National ID / Business Registration', srcInput('sOwnerId', d.owner_id_no, "Enter owner's national ID or business registration no."))}
        </div></div>`
          : ''
      }
      <label class="scheck"><input type="checkbox" id="sBuyerOn" ${d.buyer_on ? 'checked' : ''}> <b>Buyer Details</b> <span class="muted">(who bought the vehicle for the yard)</span></label>
      <div id="sBuyerBox" ${d.buyer_on ? '' : 'hidden'}>
        <div class="sline"><span>Buyer Type${srcReq}</span>${srcRadio('sBuyerT', Object.entries(S().sourcing_buyers || { owner: 'Business Owner', staff: 'Yard Staff' }), d.buyer_type || 'owner')}</div>
        <div class="sg g3">
          ${srcField("Buyer's Full Name", srcInput('sBuyer', d.buyer_name, "Enter buyer's full name"))}
          ${srcField('Buyer National ID', srcInput('sBuyerId', d.buyer_id_no, "Enter buyer's national ID"))}
          ${srcField('Buyer Phone Number', srcInput('sBuyerPh', d.buyer_phone, 'e.g. 0722 123 456', 'inputmode="tel"'))}
        </div></div></div>`;
  if (f.step === 3)
    return `<div class="panel">${panelH(IC.cash, 'Pricing &amp; payment', '<span class="sstep">Step 3 of 4</span>')}
      <div class="sg g4">
        ${srcField('Agreed Price (KES)', `<input type="number" id="sPrice" min="0" step="any" value="${esc(d.agreed_price ?? '')}" placeholder="0.00">`)}
        ${srcField('Deposit (KES)', `<input type="number" id="sDeposit" min="0" step="any" value="${esc(d.deposit ?? '')}" placeholder="0.00">`)}
        ${srcField('Balance (KES)', `<input id="sBalance" value="" readonly tabindex="-1"><small>Auto-calculated (Agreed Price – Deposit)</small>`)}
        ${srcField('Commission (KES)', `<input type="number" id="sComm" min="0" step="any" value="${esc(d.commission ?? '')}" placeholder="0.00">`, false)}
        ${srcField('Sourcing Date', `<input type="date" id="sDate" value="${esc(d.sourcing_date || S().today)}" max="${S().today}">`)}
      </div>
      <div class="swords" id="sWords"></div>
      ${srcField('Payment Arrangement', `<textarea id="sArr" placeholder="e.g. Balance within 30 days">${esc(d.arrangement || '')}</textarea>`, true, 'wide')}</div>`;
  if (f.step === 4)
    return `<div class="panel">${panelH(IC.doc, 'Agreement upload', '<span class="sstep">Step 4 of 4</span>')}
      <div class="sf"><span>Upload Agreement${srcReq}</span></div>
      <label class="drop sdrop">${IC.upload}<b>Upload Agreement</b><span>PDF, JPG or PNG — maximum 10 MB</span>
        <input type="file" id="sFile" accept="application/pdf,image/jpeg,image/png" hidden>
        <span class="drop-f" id="sFn">${f.file ? esc(f.file.name) : f.onFile ? `${esc(f.fileName || 'Agreement')} is on file. Choose a file to replace it.` : 'No file selected'}</span></label>
      ${srcField('Additional Remarks', `<textarea id="sRem" placeholder="Enter any additional remarks (if any)">${esc(d.remarks || '')}</textarea>`, false, 'wide')}</div>`;
  /* review */
  const row = (l, v) =>
      `<div class="rv"><span>${l}:</span><b>${v == null || v === '' ? '—' : esc(v)}</b></div>`,
    box = (ic, t, step, body) =>
      `<div class="rbox"><div class="rbox-h">${ic}<b>${t}</b><button type="button" class="btn sm" data-step="${step}">${IC.edit} Edit</button></div>${body}</div>`,
    bal =
      d.agreed_price != null && d.agreed_price !== '' ? num(d.agreed_price) - num(d.deposit) : null;
  return `<div class="panel">${panelH(IC.clip, 'Review Details', '<span class="sstep">Step 4 of 4</span>')}
    <div class="rgrid">
      ${box(IC.car, 'Vehicle Details', 1, row('Registration Number', d.plate) + row('Vehicle Make', d.make) + row('Model', d.model) + row('Chassis Number', d.chassis) + row('Engine No.', d.engine_no) + row('Log book No.', d.logbook_no) + row('Colour', d.color) + (d.year ? row('Year', d.year) : '') + row('Ownership', srcOwn(d)) + row('Vehicle Location', d.location === 'offsite' ? 'Offsite' : 'In Yard'))}
      ${box(IC.people, 'Seller / Supplier Details', 2, row("Seller's Full Name", d.seller_name) + row('Seller National ID / KRA PIN', d.seller_id_no) + row('Phone Number', d.seller_phone) + (d.seller_address ? row('Address', d.seller_address) : ''))}
      ${d.ownership === 'third' ? box(IC.people, 'Third-Party Owner Details', 2, row("Owner's Full Name", d.owner_name) + row('Owner National ID / Business Registration', d.owner_id_no)) : ''}
      ${d.buyer_on ? box(IC.people, 'Buyer Details', 2, row('Buyer Type', (S().sourcing_buyers || {})[d.buyer_type]) + row("Buyer's Full Name", d.buyer_name) + row('Buyer National ID', d.buyer_id_no) + row('Buyer Phone Number', d.buyer_phone)) : ''}
      ${box(IC.cash, 'Sourcing Terms', 3, row('Agreed Price', d.agreed_price != null && d.agreed_price !== '' ? KES(d.agreed_price) : '') + row('Deposit', d.deposit != null && d.deposit !== '' ? KES(d.deposit) : '') + row('Balance', bal != null ? KES(bal) : '') + (num(d.commission) ? row('Commission', KES(d.commission)) : '') + row('Sourcing Date', fmtD(d.sourcing_date || S().today)) + row('Payment Arrangement', d.arrangement))}
      ${box(
        IC.doc,
        'Agreement Document',
        4,
        f.file
          ? `<div class="rfile">${IC.doc}<div><b>${esc(f.file.name)}</b><span>${(f.file.size / 1048576).toFixed(1)} MB · ready to upload</span></div></div>`
          : f.onFile && f.id
            ? `<div class="rfile">${IC.doc}<div><b>${esc(f.fileName || 'Agreement')}</b><span>On file</span></div><a class="btn sm" href="api/?r=sourcing.file&id=${f.id}" target="_blank" rel="noopener">${IC.eye} View</a><a class="btn sm" href="api/?r=sourcing.file&id=${f.id}&download=1">${IC.dl} Download</a></div>`
            : '<div class="muted">No agreement uploaded yet.</div>'
      )}
      ${d.remarks ? box(IC.list, 'Additional Remarks', 4, `<div class="rv"><b>${esc(d.remarks)}</b></div>`) : ''}
    </div></div>`;
}

function viewSourcingAdd() {
  const f = srcForm(),
    review = f.step === 5;
  return {
    title: 'Add Sourced Vehicle',
    sub: review
      ? 'Review the captured details before saving.'
      : 'Complete all steps to register a sourced vehicle.',
    html: `<form id="srcF" class="srcw" autocomplete="off" novalidate>
      <div class="src-top"><span class="pill gray">${IC.edit} ${f.id ? `Draft · ${esc('SRC-' + String(f.id).padStart(4, '0'))}` : 'Draft'}</span>${srcStepper(f.step)}</div>
      ${f.d.reject_reason ? `<div class="hint warn">Not approved: ${esc(f.d.reject_reason)}. Correct the details and save again.</div>` : ''}
      ${srcStepHTML(f)}
      <div class="err" id="srcErr"></div>
      <div class="src-acts"><button type="button" class="btn" id="srcBack">← ${f.step === 1 ? 'Cancel' : 'Back'}</button><span class="grow"></span>
        <button type="button" class="btn" id="srcDraft">${IC.save} Save as Draft</button>
        ${review ? `<button type="button" class="btn red big" id="srcSave">${IC.check} Save Vehicle</button>` : `<button type="button" class="btn red big" id="srcNext">${f.step === 4 ? `${IC.clip} Review Requirements →` : 'Next →'}</button>`}</div>
    </form>`,
    bind: bindSourcingAdd,
  };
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

/** Read the inputs of the step on screen into the form. */
function srcCollect() {
  const f = srcForm(),
    d = f.d,
    v = (id) => ($('#' + id) ? $('#' + id).value.trim() : undefined),
    set = (k, id) => {
      const x = v(id);
      if (x !== undefined) d[k] = x;
    },
    radio = (n) => ($(`input[name="${n}"]:checked`) || {}).value;
  if (f.step === 1) {
    set('plate', 'sPlate');
    d.plate = (d.plate || '').toUpperCase();
    set('make', 'sMake');
    set('model', 'sModel');
    set('chassis', 'sChassis');
    set('engine_no', 'sEngine');
    set('logbook_no', 'sLogbook');
    set('color', 'sColour');
    set('year', 'sYear');
    d.ownership = radio('sOwn') || 'yard';
    d.location = radio('sLoc') || 'yard';
  } else if (f.step === 2) {
    set('seller_name', 'sSeller');
    set('seller_id_no', 'sSellerId');
    set('seller_phone', 'sSellerPh');
    set('seller_address', 'sSellerAd');
    set('owner_name', 'sOwner');
    set('owner_id_no', 'sOwnerId');
    d.buyer_on = $('#sBuyerOn').checked;
    d.buyer_type = radio('sBuyerT') || 'owner';
    set('buyer_name', 'sBuyer');
    set('buyer_id_no', 'sBuyerId');
    set('buyer_phone', 'sBuyerPh');
  } else if (f.step === 3) {
    set('agreed_price', 'sPrice');
    set('deposit', 'sDeposit');
    set('commission', 'sComm');
    set('sourcing_date', 'sDate');
    set('arrangement', 'sArr');
  } else if (f.step === 4) {
    set('remarks', 'sRem');
  }
}
/** What the step on screen still needs. Returns a message, or '' when it is complete. */
function srcCheck(step) {
  const f = srcForm(),
    d = f.d,
    need = (list) => {
      const m = list.filter(([k]) => !String(d[k] ?? '').trim()).map(([, l]) => l);
      return m.length ? `Please fill in: ${m.join(', ')}.` : '';
    },
    phone = (p) => /^(?:\+?254|0)[17]\d{8}$/.test(String(p || '').replace(/[\s-]/g, ''));
  if (step === 1) {
    const m = need([
      ['plate', 'registration number'],
      ['make', 'vehicle make'],
      ['model', 'model'],
      ['chassis', 'chassis number'],
      ['engine_no', 'engine number'],
      ['logbook_no', 'log book number'],
      ['color', 'colour'],
    ]);
    if (m) return m;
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
  }
  if (step === 2) {
    const list = [
      ['seller_name', "seller's full name"],
      ['seller_id_no', "seller's national ID or KRA PIN"],
      ['seller_phone', "seller's phone number"],
    ];
    if (d.ownership === 'third')
      list.push(
        ['owner_name', "owner's full name"],
        ['owner_id_no', "owner's national ID or business registration"]
      );
    if (d.buyer_on)
      list.push(
        ['buyer_name', "buyer's full name"],
        ['buyer_id_no', "buyer's national ID"],
        ['buyer_phone', "buyer's phone number"]
      );
    const m = need(list);
    if (m) return m;
    if (!phone(d.seller_phone))
      return 'Enter a valid Kenyan phone number for the seller, e.g. 0722 123 456.';
    if (d.buyer_on && !phone(d.buyer_phone))
      return 'Enter a valid Kenyan phone number for the buyer, e.g. 0722 123 456.';
  }
  if (step === 3) {
    if (!(num(d.agreed_price) > 0)) return 'Enter the agreed price.';
    if (d.deposit === '' || d.deposit == null) return 'Enter the deposit (0 if none was paid).';
    if (num(d.deposit) > num(d.agreed_price))
      return 'The deposit cannot be more than the agreed price.';
    if (!String(d.arrangement || '').trim()) return 'Enter the payment arrangement.';
  }
  if (step === 4 && !f.file && !f.onFile) return 'Upload the signed agreement.';
  return '';
}
/** Save the form as a draft on the server (and the agreement, when one was chosen). */
async function srcSaveDraft() {
  const f = srcForm(),
    d = f.d;
  const r = await API.post('sourcing.save', {
    id: f.id,
    plate: d.plate,
    make: d.make,
    model: d.model,
    year: d.year,
    color: d.color,
    chassis: d.chassis,
    engine_no: d.engine_no,
    logbook_no: d.logbook_no,
    ownership: d.ownership,
    location: d.location,
    seller_name: d.seller_name,
    seller_id_no: d.seller_id_no,
    seller_phone: d.seller_phone,
    seller_address: d.seller_address,
    owner_name: d.owner_name,
    owner_id_no: d.owner_id_no,
    buyer_type: d.buyer_on ? d.buyer_type : '',
    buyer_name: d.buyer_name,
    buyer_id_no: d.buyer_id_no,
    buyer_phone: d.buyer_phone,
    agreed_price: d.agreed_price,
    deposit: d.deposit,
    commission: d.commission,
    arrangement: d.arrangement,
    sourcing_date: d.sourcing_date,
    remarks: d.remarks,
  });
  f.id = r.id;
  if (f.file) {
    const fd = new FormData();
    fd.append('id', r.id);
    fd.append('file', f.file);
    await API.upload('sourcing.upload', fd);
    f.fileName = f.file.name;
    f.onFile = true;
    f.file = null;
  }
  return r;
}

function bindSourcingAdd() {
  const f = srcForm(),
    err = (m) => {
      $('#srcErr').innerHTML = m || '';
      if (m) $('#srcErr').scrollIntoView({ block: 'nearest' });
    },
    go = (n) => {
      f.step = n;
      render();
      window.scrollTo(0, 0);
    };
  $('#srcF').onsubmit = (e) => e.preventDefault();
  $$('[data-step]').forEach(
    (b) =>
      (b.onclick = () => {
        srcCollect();
        go(+b.dataset.step);
      })
  );
  $('#srcBack').onclick = () => {
    srcCollect();
    if (f.step === 1) location.hash = '#/sourcing-records';
    else go(f.step === 5 ? 4 : f.step - 1);
  };
  if ($('#srcNext'))
    $('#srcNext').onclick = () => {
      srcCollect();
      const m = srcCheck(f.step);
      if (m) return err(m);
      go(f.step + 1);
    };
  $('#srcDraft').onclick = async (e) => {
    srcCollect();
    if (!String(f.d.plate || '').trim())
      return err('Enter the registration number before saving a draft.');
    e.target.disabled = true;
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
      for (let n = 1; n <= 4; n++) {
        const m = srcCheck(n);
        if (m) return err(m);
      }
      e.target.disabled = true;
      try {
        await srcSaveDraft();
        const r = await API.post('sourcing.submit', { id: f.id });
        ui.src = null;
        await loadState();
        location.hash = '#/sourcing-records';
        render();
        srcSuccess(r);
      } catch (x) {
        err(esc(x.message));
        e.target.disabled = false;
      }
    };
  /* step-specific behaviour */
  if (f.step === 2) $('#sBuyerOn').onchange = (e) => ($('#sBuyerBox').hidden = !e.target.checked);
  if (f.step === 3) {
    const calc = () => {
      const p = num($('#sPrice').value),
        dep = num($('#sDeposit').value);
      $('#sBalance').value = p ? K(Math.max(0, p - dep)) : '';
      $('#sWords').innerHTML = p
        ? `<div><span>Agreed price in words</span><b>${esc(amountWords(p))}</b></div>${dep ? `<div><span>Deposit in words</span><b>${esc(amountWords(dep))}</b></div>` : ''}${p - dep > 0 ? `<div><span>Balance in words</span><b>${esc(amountWords(p - dep))}</b></div>` : ''}`
        : '';
    };
    $('#sPrice').oninput = $('#sDeposit').oninput = calc;
    calc();
  }
  if (f.step === 4)
    $('#sFile').onchange = (e) => {
      const file = e.target.files[0];
      if (!file) return;
      if (file.size > 10 * 1048576) {
        e.target.value = '';
        return err('The file is over 10 MB.');
      }
      f.file = file;
      $('#sFn').textContent = file.name;
      err('');
    };
}

/** Step 12: confirm the registration and show the sourcing reference. */
function srcSuccess(r) {
  const ok = r.status === 'approved';
  modal(
    'Sourced vehicle saved',
    `<div class="src-ok">${IC.check}<div><b>Reference ${esc(r.ref)}</b><p>${ok ? 'The vehicle is now in the inventory as <b>In Service</b>. Open it to complete the inspection, photos and asking price.' : 'The record has been sent to the owner for approval. The vehicle joins the inventory once it is approved.'}</p></div></div>`,
    [
      { label: 'Close' },
      ok && r.car_id && car(r.car_id)
        ? {
            label: 'Proceed to inventory',
            cls: 'primary',
            fn: async () => {
              setTimeout(() => carModal(car(r.car_id)), 0);
            },
          }
        : null,
    ].filter(Boolean)
  );
}

/* ---------- dashboard ---------- */
function viewSourcing() {
  const all = srcList(),
    by = (s) => all.filter((r) => r.status === s),
    appr = by('approved'),
    owed = sum(appr.map((r) => r.owed)),
    month = S().today.slice(0, 7);
  return {
    title: 'Vehicle Sourcing',
    sub: 'Vehicles brought into a sourcing arrangement',
    tools: `<span class="grow"></span><a class="btn red big" href="#/sourcing-add" id="srcNew">${IC.plus} Add Sourced Vehicle</a>`,
    html: `<div class="tiles t5">
        ${tile('t-blue', IC.car, 'Sourced vehicles', all.length - by('draft').length, `${appr.filter((r) => (r.sourcing_date || '').startsWith(month)).length} this month`)}
        ${tile('t-amber', IC.clock, 'Waiting for approval', by('pending').length)}
        ${tile('t-purple', IC.edit, 'Drafts', by('draft').length, by('rejected').length ? `${by('rejected').length} not approved` : '')}
        ${tile('t-green', IC.people, 'Third-party owned', appr.filter((r) => r.ownership !== 'yard').length, `${appr.filter((r) => r.ownership === 'yard').length} yard-owned`)}
        ${tile('t-red', IC.cash, 'Owed to sellers', short(owed), pl(appr.filter((r) => r.owed > 0).length, 'vehicle'))}</div>
      <div class="panel">${panelH(IC.list, 'Recent sourcing records', '<a class="btn red-w" href="#/sourcing-records">All records</a>')}${srcTable(all.slice(0, 8))}</div>`,
    bind: () => {
      $('#srcNew').onclick = () => (ui.src = null);
      bindSrcRows();
    },
  };
}

function srcTable(list) {
  if (!list.length)
    return '<div class="empty">No sourcing records yet. Use <b>Add Sourced Vehicle</b> to register the first one.</div>';
  return `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Reference</th><th>Vehicle</th><th>Ownership</th><th>Seller</th><th class="r">Agreed price</th><th class="r">Owed to seller</th><th>Date</th><th>Status</th></tr></thead><tbody>${list
    .map(
      (r) =>
        `<tr class="click" data-src="${r.id}"><td class="nw"><b class="stk">${esc(r.ref)}</b></td><td><b>${esc(srcVehicle(r))}</b><div class="muted">${esc(r.plate || '')}</div></td>
        <td>${srcOwn(r)}<div class="muted">${esc(srcLoc(r))}</div></td><td>${esc(r.seller_name || '—')}</td>
        <td class="r num">${r.agreed_price != null ? K(r.agreed_price) : '—'}</td><td class="r num ${r.status === 'approved' && r.owed > 0 ? 'down' : ''}">${r.status === 'approved' && r.owed != null ? K(r.owed) : '—'}</td>
        <td class="nw">${fmtD(r.sourcing_date)}</td><td>${sourcingPill(r)}</td></tr>`
    )
    .join('')}</tbody></table></div>`;
}
function bindSrcRows() {
  $$('[data-src]').forEach(
    (tr) => (tr.onclick = () => srcModal(srcList().find((r) => r.id === +tr.dataset.src)))
  );
}

/* ---------- records ---------- */
function viewSourcingRecords() {
  const st = ui.srcSt || 'all',
    qq = (ui.srcQ || '').toLowerCase(),
    list = srcList().filter(
      (r) =>
        (st === 'all' || r.status === st) &&
        (!qq ||
          [r.ref, r.plate, r.make, r.model, r.seller_name, r.chassis]
            .join(' ')
            .toLowerCase()
            .includes(qq))
    );
  return {
    title: 'Sourcing Records',
    sub: `${pl(list.length, 'record')}`,
    tools: `<div class="seg" id="srcSeg">${[['all', 'All'], ...Object.entries(S().sourcing_status || {})].map(([k, l]) => `<button type="button" data-st="${k}" class="${st === k ? 'on' : ''}">${esc(l)}</button>`).join('')}</div>
      <input type="search" id="srcQ" placeholder="Search reference, plate, seller…" value="${esc(ui.srcQ || '')}"><span class="grow"></span>
      <a class="btn red big" href="#/sourcing-add" id="srcNew">${IC.plus} Add Sourced Vehicle</a>`,
    html: `<div class="panel">${panelH(IC.list, 'Sourcing records')}${srcTable(list)}</div>`,
    bind: () => {
      $('#srcNew').onclick = () => (ui.src = null);
      $$('#srcSeg button').forEach(
        (b) =>
          (b.onclick = () => {
            ui.srcSt = b.dataset.st;
            render();
          })
      );
      $('#srcQ').onchange = (e) => {
        ui.srcQ = e.target.value;
        render();
      };
      bindSrcRows();
    },
  };
}

function srcModal(r) {
  if (!r) return;
  const row = (l, v) =>
      `<div class="lbr"><span>${l}</span><b>${v == null || v === '' ? '—' : v}</b></div>`,
    c = r.car_id ? car(r.car_id) : null,
    editable = ['draft', 'rejected'].includes(r.status);
  modal(
    `${esc(r.ref)} · ${esc(srcVehicle(r))} ${esc(r.plate || '')}`,
    `<div class="row" style="gap:8px;margin-bottom:10px">${sourcingPill(r)}<span class="pill own">${srcOwn(r)}</span><span class="pill gray">${esc(srcLoc(r))}</span>${c ? `<span class="stk-badge">${esc(c.stock_no || '')}</span>` : ''}</div>
    ${r.status === 'rejected' && r.reject_reason ? `<div class="hint warn">Not approved: ${esc(r.reject_reason)}</div>` : ''}
    <div class="rgrid">
      <div class="rbox"><div class="rbox-h">${IC.car}<b>Vehicle</b></div>${row('Registration', esc(r.plate))}${row('Make / model', esc(srcVehicle(r)))}${row('Chassis number', esc(r.chassis))}${row('Engine number', esc(r.engine_no))}${row('Log book number', esc(r.logbook_no))}${row('Colour', esc(r.color))}</div>
      <div class="rbox"><div class="rbox-h">${IC.people}<b>Seller / supplier</b></div>${row('Name', esc(r.seller_name))}${row('National ID / KRA PIN', esc(r.seller_id_no))}${row('Phone', esc(r.seller_phone))}${r.seller_address ? row('Address', esc(r.seller_address)) : ''}
        ${r.ownership !== 'yard' ? row('Owner', esc(r.owner_name)) + row('Owner ID / registration', esc(r.owner_id_no)) : ''}</div>
      ${r.buyer_type ? `<div class="rbox"><div class="rbox-h">${IC.people}<b>Buyer</b></div>${row('Buyer type', esc((S().sourcing_buyers || {})[r.buyer_type]))}${row('Name', esc(r.buyer_name))}${row('National ID', esc(r.buyer_id_no))}${row('Phone', esc(r.buyer_phone))}</div>` : ''}
      <div class="rbox"><div class="rbox-h">${IC.cash}<b>Sourcing terms</b></div>${row('Agreed price', r.agreed_price != null ? KES(r.agreed_price) : '')}${row('Deposit', r.deposit != null ? KES(r.deposit) : '')}${row('Balance', r.balance != null ? KES(r.balance) : '')}${r.commission ? row('Commission', KES(r.commission)) : ''}
        ${row('Payment arrangement', esc(r.arrangement))}${row('Sourcing date', fmtD(r.sourcing_date))}${r.status === 'approved' ? row('Paid to seller', KES(r.paid)) + row('Still owed to seller', `<span class="${r.owed > 0 ? 'down' : ''}">${KES(r.owed)}</span>`) : ''}</div>
    </div>
    ${r.remarks ? `<div class="hint">${esc(r.remarks)}</div>` : ''}
    <div class="row" style="flex-wrap:wrap;gap:8px;margin-top:10px">${r.agreement_file ? `<a class="btn sm" href="api/?r=sourcing.file&id=${r.id}" target="_blank" rel="noopener">${IC.eye} View agreement</a><a class="btn sm" href="api/?r=sourcing.file&id=${r.id}&download=1">${IC.dl} Download</a>` : '<span class="muted">No agreement uploaded.</span>'}
      <span class="muted" style="font-size:12px">Captured by ${esc(r.by_name || '—')}</span></div>`,
    [
      { label: 'Close' },
      editable
        ? {
            label: 'Delete',
            cls: 'danger',
            fn: async () => {
              await API.post('sourcing.delete', { id: r.id });
              await refresh('Record deleted');
            },
          }
        : null,
      editable
        ? {
            label: r.status === 'rejected' ? 'Correct and save again' : 'Continue draft',
            cls: 'primary',
            fn: async () => {
              srcOpen(r);
            },
          }
        : null,
      c
        ? {
            label: 'Open vehicle record',
            cls: 'primary',
            fn: async () => {
              setTimeout(() => carModal(c), 0);
            },
          }
        : null,
    ].filter(Boolean),
    'wide'
  );
}
