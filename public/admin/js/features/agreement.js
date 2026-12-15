'use strict';
/* ====================================================================
   Sales Agreement generated from a form (Figma, 15 Dec 2026)
   One template, laid out as the Driveline Motors Eldoret printed form (two A4 pages). It is
   filled in from Add Sourced Vehicle (the yard buys) and from New Sale (the yard sells).
   The filled-in values are kept with the record ("agreement_gen"), so the same agreement can be
   shown and printed again later.
   ==================================================================== */
const AGR_TERMS = [
  "The aforesaid motor vehicle is sold on the basis 'AS IT IS' and the seller does not give any guarantee whatsoever to the buyer.",
  'The buyer has inspected the motor vehicle and purchased the same with full knowledge of its actual state and condition and shall take the said motor vehicle as it stands at the date of having been satisfied.',
  'A penalty of KSh 20,000 or 25% which is higher will be applicable for any deposit to be refunded, and an additional penalty of KSh 1,000 will be charged daily upon default of payment. The seller reserves the right to repossess the aforesaid motor vehicle.',
  'The transfer of ownership will be effective from the date of release of the said motor vehicle to the buyer.',
  "The log book will be registered as the purchaser's particulars before issuing a certificate of transfer.",
];
/** "Kenya Shillings Two million three hundred and fifty thousand only" */
const agrWords = (n) => (num(n) ? `Kenya Shillings ${amountWords(n).replace(/ shillings$/, '')} only` : '');
const agrKSh = (n) => (n == null || n === '' ? '' : Math.round(num(n)).toLocaleString('en-US'));
const agrStamp = () => {
  const t = new Date(),
    p = (x) => String(x).padStart(2, '0');
  return `${t.getFullYear()}-${p(t.getMonth() + 1)}-${p(t.getDate())} ${p(t.getHours())}:${p(t.getMinutes())}`;
};
const agrWhen = (s) => {
  if (!s) return '';
  const [d, tm = ''] = String(s).split(' '),
    [h, m] = tm.split(':').map(Number);
  return `${fmtD(d)}${tm ? `, ${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}` : ''}`;
};
/** The yard as it is printed at the top of the form: "Driveline" over "MOTORS ELDORET". */
function agrBrand() {
  const p = cfg('profile'),
    st = S().settings || {},
    name = String(p.business_name || st.business_name || 'Driveline Motors').trim(),
    town = String(p.town || st.location || '').trim(),
    [first, ...rest] = name.split(/\s+/),
    biz = town ? name.replace(new RegExp(`\\s+${town.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'), '') : name,
    line2 = [...rest, ...(town && !name.toLowerCase().includes(town.toLowerCase()) ? [town] : [])].join(' ');
  return { name: first, biz, line2: line2.toUpperCase(), full: town && !name.toLowerCase().includes(town.toLowerCase()) ? `${name} ${town}` : name, tel: p.phone || st.phone || '', box: p.po_box || '' };
}
/** "Spare tyre, jack and wheel spanner present", from the "Comes with the car" ticks. */
function agrSpare(t) {
  if (!t) return '';
  const names = [
      ['spare', 'Spare tyre'],
      ['jack', 'jack'],
      ['spanner', 'wheel spanner'],
    ],
    yes = names.filter(([k]) => t[k]).map((x) => x[1]),
    no = names.filter(([k]) => !t[k]).map((x) => x[1].toLowerCase());
  const list = (a) => (a.length > 1 ? `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}` : a[0] || '');
  if (!yes.length) return 'None (no spare tyre, jack or wheel spanner)';
  const s = list(yes);
  return `${s[0].toUpperCase()}${s.slice(1)} present${no.length ? ` · no ${list(no)}` : ''}`;
}
/** Lines of the template that are still blank (to be written by hand). */
const AGR_LINES = [
  ['seller', 'name', 'Seller name'],
  ['seller', 'box', 'Seller P.O. Box'],
  ['seller', 'tel', 'Seller tel'],
  ['seller', 'id', 'Seller ID card no.'],
  ['buyer', 'name', 'Buyer name'],
  ['buyer', 'box', 'Buyer P.O. Box'],
  ['buyer', 'tel', 'Buyer tel'],
  ['buyer', 'id', 'Buyer ID card no.'],
  ['vehicle', 'make', 'Make of vehicle'],
  ['vehicle', 'reg', 'Registration no.'],
  ['vehicle', 'engine', 'Engine no.'],
  ['vehicle', 'chassis', 'Chassis no.'],
  ['vehicle', 'logbook', 'Log book no.'],
  ['vehicle', 'colour', 'Colour'],
  ['vehicle', 'spare', 'Spare tyres, jack, wheel spanner'],
];
const agrBlanks = (d) => AGR_LINES.filter(([g, k]) => !String((d[g] || {})[k] || '').trim()).map((x) => x[2]);
/** Same details? (to tell whether the form changed after the agreement was generated) */
const agrKey = (d) => (d ? JSON.stringify([d.ref, d.date, d.seller, d.buyer, d.vehicle, d.price, d.deposit, d.balance, d.terms, d.remarks]) : '');

/** The two A4 pages, as [page 1, page 2]. */
function agrPageList(d) {
  const b = d.brand || agrBrand(),
    v = (x) => (x == null || x === '' ? '' : esc(x)),
    r = (label, val, cls = '') => `<div class="ag-r ${cls}"><span>${label}</span><b>${v(val)}</b></div>`,
    party = (h, p) => `<h4>${h}</h4><div class="ag-box">${r('Name:', p.name)}${r('P.O. Box:', p.box)}${r('Tel:', p.tel)}${r('ID Card No.:', p.id)}</div>`,
    ve = d.vehicle || {},
    from = d.kind === 'sale' ? 'sale record' : 'sourcing record',
    foot = `<div class="ag-foot">Generated by ${esc(b.full || b.name)} system on ${esc(agrWhen(d.generated_at))}</div>`,
    ref = (n) => `<div class="ag-ref">Ref: ${esc(d.ref || '')} · page ${n} of 2</div>`,
    sig = (h, name) =>
      `<div><h5>${h}</h5>${r('Name:', name)}${['Signature:', 'Date:', 'Witness name:', 'ID Card No.:', 'Tel:', 'Signature:'].map((l) => r(l, '')).join('')}</div>`;
  return [`<div class="agp">${ref(1)}
      <div class="ag-head"><b>${esc(b.name)}</b><span>${esc(b.line2)}</span><em>SALES AGREEMENT</em></div>
      <div class="ag-tel"><span>TEL: ${esc(b.tel)}</span><span class="ag-date"><i>Date:</i><b>${esc(d.date ? fmtD(d.date) : '')}</b></span></div>
      ${party('SELLER', d.seller || {})}${party('BUYER', d.buyer || {})}
      <h4>VEHICLE DETAILS</h4><div class="ag-box">
        ${r('Make of vehicle:', ve.make)}${r('Registration No.:', ve.reg)}${r('Engine No.:', ve.engine)}${r('Chassis No.:', ve.chassis)}${r('Log Book No.:', ve.logbook)}${r('Colour:', ve.colour)}${r('Spare tyres, jack, wheel spanner:', ve.spare, 'two')}</div>
      <p class="ag-note">Details in blue were filled in from the ${from} and checked by the yard.</p>${foot}</div>`,
    `<div class="agp">${ref(2)}
      <h4 class="ag-h2">THIS AGREEMENT STATES AS FOLLOWS:</h4><div class="ag-terms">
        ${r('Agreed price (words):', agrWords(d.price))}${r('Agreed price (KSh):', agrKSh(d.price))}
        ${r('Deposit (words):', agrWords(d.deposit))}${r('Deposit (KSh):', agrKSh(d.deposit))}
        ${r('Balance (words):', agrWords(d.balance))}${r('Balance (KSh):', agrKSh(d.balance))}
        ${r('To be paid as follows:', d.terms)}${r('Remarks:', d.remarks)}</div>
      <h4 class="ag-h2">SPECIAL CONDITIONS</h4><ol class="ag-cond">${AGR_TERMS.map((x) => `<li>${esc(x)}</li>`).join('')}</ol>
      <div class="ag-sig">${sig('BUYER', (d.buyer || {}).name)}${sig('SELLER', (d.seller || {}).name)}</div>
      <div class="ag-stamp"><i></i><span>Signature or fingerprint on stamp</span></div>
      <div class="ag-foot">Sign both pages. Upload the signed copy to record ${esc(d.ref || '')}.<br>Generated by ${esc(b.full || b.name)} system on ${esc(agrWhen(d.generated_at))}</div></div>`,
  ];
}
const agrPages = (d) => agrPageList(d).join('');
const agrFile = (d) => `Sales-Agreement-${String((d.vehicle && d.vehicle.reg) || d.ref || '').replace(/[^A-Za-z0-9-]/g, '')}`;
function agrPrint(d, asPdf) {
  const t = document.title;
  document.title = agrFile(d);
  printHTML(`<style>@page{size:A4;margin:0}</style><div class="agdoc">${agrPages(d)}</div>`);
  if (asPdf) toast('In the print window, choose <b>Save as PDF</b> as the printer.');
  const back = () => {
    document.title = t;
    window.removeEventListener('afterprint', back);
  };
  window.addEventListener('afterprint', back);
  setTimeout(back, 60000);
}
/** Fit the A4 pages to the width of the preview. */
function agrFit(root) {
  $$('.agp-w', root).forEach((w) => {
    // as wide as the column, but short enough that both pages and the buttons fit on a laptop screen
    const col = w.parentNode.clientWidth,
      fit = window.innerWidth > 760 ? Math.max(300, (window.innerHeight - 420) / 1.414) : col,
      pw = Math.min(col, fit),
      s = pw / 794;
    w.style.width = pw + 'px';
    w.style.setProperty('--s', s);
    w.style.height = 1123 * s + 'px';
  });
}
/**
 * The preview pop-up.
 * o.sub: line under the title · o.onAttach(d): "Attach to Record" (left out when only viewing)
 * o.attachLabel · o.from ('form' | 'sale') · o.onPrinted(d)
 */
function agrModal(d, o = {}) {
  const blanks = agrBlanks(d),
    view = !o.onAttach,
    printed = () => {
      d.printed_at = d.printed_at || agrStamp();
      if (o.onPrinted) o.onPrinted(d);
    },
    note = blanks.length
      ? `<div class="ag-n warn">${IC.info}<div><b>Filled in from the ${o.from === 'sale' ? 'sale' : 'form'}, except ${pl(blanks.length, 'line')}</b><span>Write ${blanks.length > 1 ? "these" : "this"} in by hand: ${esc(blanks.join(", "))}</span></div></div>`
      : `<div class="ag-n ok">${IC.check}<div><b>All template fields filled from the ${o.from === 'sale' ? 'sale' : 'form'}</b><span>Amounts in words are written by the system.</span></div></div>`,
    fix = view
      ? `<div class="ag-n plain">${IC.doc}<div><b>Generated ${esc(agrWhen(d.generated_at))}${d.by ? ` by ${esc(d.by)}` : ''}</b><span>This is the agreement as it was generated${d.printed_at ? ' and printed' : ''}.</span></div></div>`
      : `<div class="ag-n amber">${IC.info}<div><b>Wrong detail? Edit it on ${o.from === 'sale' ? 'New Sale' : 'the form'}, not here.</b><span>${o.from === 'sale' ? 'Then click Generate Agreement again.' : 'The agreement is generated again from the form.'}</span></div></div>`;
  const bg = modal(
    `<span class="ag-t"><i>${IC.doc}</i><span><b>Sales Agreement</b><small>${esc(o.sub || '')}</small></span></span>`,
    `<div class="ag-prev"><figure><div class="agp-w"></div><figcaption>Page 1 · Seller, buyer and vehicle</figcaption></figure><figure><div class="agp-w"></div><figcaption>Page 2 · Price, conditions and signatures</figcaption></figure></div>
     <div class="ag-ns">${note}${fix}</div>
     ${view ? '' : `<p class="ag-next muted">Next: print, both sign, then upload the signed copy. The ${o.from === 'sale' ? 'sale' : 'record'} shows “Awaiting signed copy” until then.</p>`}`,
    [
      { label: view ? 'Close' : `${IC.back} Edit Details`, cls: 'ag-edit' },
      {
        label: `${IC.print} Print`,
        cls: 'ag-pr',
        fn: () => {
          printed();
          agrPrint(d);
          return false;
        },
      },
      {
        label: `${IC.dl} Download PDF`,
        fn: () => {
          printed();
          agrPrint(d, true);
          return false;
        },
      },
      ...(view
        ? []
        : [
            {
              label: `${IC.check} ${o.attachLabel || 'Attach to Record'}`,
              cls: 'primary red',
              fn: async () => {
                await o.onAttach(d);
              },
            },
          ]),
    ],
    'xwide ag-m'
  );
  const pages = agrPageList(d);
  $$('.agp-w', bg).forEach((w, i) => (w.innerHTML = `<div class="agp-in">${pages[i]}</div>`));
  agrFit(bg);
  const ro = window.ResizeObserver ? new ResizeObserver(() => agrFit(bg)) : null;
  if (ro) ro.observe($('.ag-prev', bg));
  return bg;
}
/** Status of a record's agreement: Not added → Awaiting signed copy → Signed. */
const agrStatus = (gen, file) => (file ? 'signed' : gen ? 'awaiting' : 'none');
const AGR_STATUS = { none: ['Not added', 'gray'], awaiting: ['Awaiting signed copy', 'amber'], signed: ['Signed', 'good'] };
const agrPill = (gen, file) => {
  const [t, c] = AGR_STATUS[agrStatus(gen, file)];
  return `<span class="agpill ${c}">${t}</span>`;
};

/* ---------- filled in from a record ---------- */
/** Add Sourced Vehicle (yard buys): the seller sells to Driveline, the staff member buys for it. */
function agrFromSourcing(d, ref) {
  const b = agrBrand(),
    bal = d.agreed_price != null && d.agreed_price !== '' ? Math.max(0, num(d.agreed_price) - num(d.deposit)) : null,
    make = [[d.make, d.model].filter(Boolean).join(' '), d.year, d.mileage ? `${Number(d.mileage).toLocaleString('en-US')} km` : ''].filter(Boolean).join(' · ');
  return {
    kind: 'sourcing',
    ref,
    date: d.sourcing_date || S().today,
    generated_at: agrStamp(),
    by: App.me ? App.me.name : '',
    brand: b,
    seller: { name: d.seller_name || '', box: d.seller_address || '', tel: d.seller_phone || '', id: d.seller_id_no || '' },
    buyer: {
      name: d.buyer_name ? `${d.buyer_name}, for ${b.biz}` : b.full,
      box: b.box,
      tel: d.buyer_phone || '',
      id: d.buyer_id_no || '',
    },
    vehicle: { make, reg: d.plate || '', engine: d.engine_no || '', chassis: d.chassis || '', logbook: d.logbook_no || '', colour: d.color || '', spare: '' },
    price: num(d.agreed_price),
    deposit: num(d.deposit),
    balance: bal,
    terms: d.arrangement || (bal ? '' : 'Paid in full on signing'),
    remarks: 'Bought by the yard for resale (Yard Owned)',
  };
}
/** New Sale (yard sells): Driveline is the seller, the customer is the buyer. */
function agrFromSale(o) {
  const b = agrBrand(),
    c = o.car || {},
    bal = Math.max(0, num(o.balance)),
    make = [[c.make, c.model].filter(Boolean).join(' '), c.year, c.mileage ? `${Number(c.mileage).toLocaleString('en-US')} km` : ''].filter(Boolean).join(' · ');
  let terms, remarks;
  if (o.type === 'credit') {
    terms = `${o.months} monthly installments of KSh ${agrKSh(o.monthly)}, from ${fmtD(o.first_due)}`;
    remarks = 'Installment sale · logbook released when fully paid';
  } else if (o.type === 'bank') {
    terms = `Balance of KSh ${agrKSh(bal)} paid by ${o.bank || 'the financer'}${o.finance_ref ? ` (offer ${o.finance_ref})` : ''}`;
    remarks = `Financed by ${o.bank || 'the financer'} · logbook released when the financer has paid`;
  } else if (bal) {
    terms = `Balance of KSh ${agrKSh(bal)} by ${fmtD(o.balance_due)}`;
    remarks = 'Cash sale · logbook released when fully paid';
  } else {
    terms = 'Paid in full on signing';
    remarks = 'Cash sale, paid in full';
  }
  return {
    kind: 'sale',
    ref: o.ref,
    date: o.date,
    generated_at: agrStamp(),
    by: App.me ? App.me.name : '',
    brand: b,
    seller: { name: b.full, box: b.box, tel: b.tel, id: '' },
    buyer: { name: o.buyer_name || '', box: o.buyer_postal || '', tel: o.buyer_phone || '', id: o.buyer_id_no || '' },
    vehicle: { make, reg: c.plate || '', engine: c.engine_no || '', chassis: c.chassis || '', logbook: c.logbook_no || '', colour: c.color || '', spare: agrSpare(o.comes) },
    comes: o.comes || null,
    price: num(o.price),
    deposit: num(o.deposit),
    balance: bal,
    terms,
    remarks,
  };
}
