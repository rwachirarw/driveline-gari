'use strict';

/* ================= LOGBOOK TRACKING (Figma 09, Dec 2026) =================
   Where every vehicle's logbook is: received and stored in the yard, not yet received from the
   owner or seller (with a follow-up date), or released to the buyer. Under Inventory. */

function lbKey(c) {
  if (c.logbook_status === 'released') return 'released';
  if (c.status === 'sold') {
    const s = (S().sales || []).find((x) => x.car_id === c.id && !x.reserved);
    if (s && ['initiated', 'transferred'].includes(s.logbook)) return 'released';
  }
  if (c.logbook_status === 'with_us') return 'with_us';
  if (c.logbook_follow && c.logbook_follow < S().today) return 'overdue';
  return 'not_received';
}
const LB_ST = {
  with_us: ['With Us', 'good'],
  not_received: ['Not Received', 'warn'],
  overdue: ['Overdue', 'orange'],
  released: ['Released to Buyer', 'purple'],
};
const lbtPill = (k, big) => `<span class="pill ${LB_ST[k][1]}${big ? ' big' : ''}"><i class="dot"></i>${LB_ST[k][0]}</span>`;
const lbSale = (c) => (S().sales || []).find((s) => s.car_id === c.id && !s.reserved);
/** Who has the logbook, or who it should come from. */
function lbHolder(c) {
  const s = invSrc(c),
    sale = lbSale(c);
  if (lbKey(c) === 'released' && sale) return [`Buyer: ${sale.buyer_name}`, `Sold ${srcDate(sale.date)}`];
  const owner = s ? (s.ownership === 'third' ? s.owner_name : s.seller_name) : c.seller_name;
  return [c.logbook_from || owner || '—', s ? (s.ownership === 'third' ? 'Third-Party owner' : 'Seller') : 'Owner / seller'];
}
const lbLog = (c) => (S().logbook_log || []).filter((x) => x.car_id === c.id);
function lbOpen(id, edit) {
  ui.lbCar = id;
  ui.lbForm = null;
  const h = edit ? '#/logbook-edit' : '#/logbook-view';
  if (location.hash === h) render();
  else location.hash = h;
}

/* ---------- Logbook register ---------- */
const LB_PER_PAGE = 10;
function viewLogbookTracking() {
  const F = ui.lbF || {},
    cars = invCars(),
    by = (k) => cars.filter((c) => lbKey(c) === k),
    nr = cars.filter((c) => ['not_received', 'overdue'].includes(lbKey(c))),
    q = (F.q || '').toLowerCase().replace(/\s/g, ''),
    list = cars
      .filter((c) => (!F.tab || F.tab === 'all' || lbKey(c) === F.tab || (F.tab === 'not_received' && lbKey(c) === 'overdue')) && (!q || [c.plate, c.logbook_no, c.stock_no, lbHolder(c)[0], invName(c)].join(' ').toLowerCase().replace(/\s/g, '').includes(q)))
      .sort((a, b) => {
        const o = { overdue: 0, not_received: 1, with_us: 2, released: 3 };
        return o[lbKey(a)] - o[lbKey(b)] || String(a.logbook_follow || a.logbook_date || '').localeCompare(String(b.logbook_follow || b.logbook_date || ''));
      }),
    pages = Math.max(1, Math.ceil(list.length / LB_PER_PAGE)),
    page = Math.min(ui.lbPage || 1, pages),
    shown = list.slice((page - 1) * LB_PER_PAGE, page * LB_PER_PAGE),
    tileF = (cls, ic, l, v, sub) => `<div class="stile ${cls}"><span class="stile-ic">${ic}</span><div><span>${l}</span><b>${v}<small>${sub}</small></b></div></div>`,
    tab = (k, l, n) => `<button type="button" class="chip ${(F.tab || 'all') === k ? 'on' : ''}" data-tab="${k}">${l} <i>${n}</i></button>`;
  return {
    title: 'Logbook Tracking',
    icon: IC.book,
    sub: 'Know where every vehicle logbook is: received, pending or handed to the buyer.',
    head: `<button type="button" class="btn red" id="lbNew">${IC.doc} Record Logbook</button>`,
    html: `<div class="stiles t4">
        ${tileF('s-green', IC.doc, 'With Us', by('with_us').length, 'Stored in the yard safe')}
        ${tileF('s-amber', IC.clock, 'Not Yet Received', nr.length, 'Still with owner / seller')}
        ${tileF('s-red', IC.warn, 'Overdue Follow-up', by('overdue').length, 'Past the follow-up date')}
        ${tileF('s-purple', IC.send, 'Released to Buyer', by('released').length, 'Handed over at sale')}
      </div>
      <form class="panel slfil" id="lbFl"><div class="chips">${tab('all', 'All', cars.length)}${tab('with_us', 'With Us', by('with_us').length)}${tab('not_received', 'Not Received', nr.length)}${tab('overdue', 'Overdue', by('overdue').length)}${tab('released', 'Released', by('released').length)}</div><span class="grow"></span>
        <span class="qbox">${IC.search}<input type="search" id="lbQ" value="${esc(F.q || '')}" placeholder="Search reg., logbook or owner…"></span></form>
      <div class="panel">${panelH(IC.doc, 'Logbook Register', '<span class="muted">Sorted by follow-up date</span>')}
        ${
          shown.length
            ? `<div class="tbl-wrap"><table class="tbl slt lbt"><thead><tr><th>Vehicle</th><th>Logbook No.</th><th>Held By / Source</th><th>Status</th><th>Date / Follow-up</th><th>Copy</th><th class="c">Actions</th></tr></thead><tbody>${shown
                .map((c) => {
                  const k = lbKey(c),
                    h = lbHolder(c),
                    sale = lbSale(c),
                    act = k === 'overdue' || k === 'not_received',
                    when =
                      k === 'with_us'
                        ? [`Received ${srcDate(c.logbook_date)}`, c.logbook_storage || '']
                        : k === 'released'
                          ? [`Released ${srcDate(c.logbook_date || (sale && sale.date))}`, sale && sale.logbook === 'transferred' ? 'NTSA transfer done' : 'NTSA transfer pending']
                          : k === 'overdue'
                            ? [`Was due ${srcDate(c.logbook_follow)}`, `${pl(slDays(c.logbook_follow, S().today), 'day')} overdue`]
                            : [c.logbook_follow ? `Follow up by ${srcDate(c.logbook_follow)}` : 'No follow-up date', c.logbook_follow ? 'Reminder set' : 'Set one when recording'];
                  return `<tr class="${k === 'overdue' ? 'late' : ''}"><td><span class="vcell"><i>${IC.car}</i><span><b>${esc(c.plate || '—')}</b><small class="muted">${esc(invName(c))} · ${esc(c.stock_no || '')}</small></span></span></td>
                    <td>${c.logbook_no ? `<b>${esc(c.logbook_no)}</b>` : '<span class="muted">Not recorded</span>'}</td>
                    <td><b>${esc(h[0])}</b><div class="muted">${esc(h[1])}</div></td><td>${lbtPill(k)}</td>
                    <td class="${k === 'overdue' ? 'r' : ''}">${esc(when[0])}<div class="${k === 'overdue' ? 'r' : 'muted'}">${esc(when[1])}</div></td>
                    <td>${c.logbook_doc ? `<span class="lbcp"><i class="ftag">${c.logbook_doc.pdf ? 'PDF' : 'IMG'}</i>${c.logbook_doc.size ? srcMB(c.logbook_doc.size) : ''}</span>` : '<span class="muted">No copy yet</span>'}</td>
                    <td class="nw c"><span class="iacts"><button type="button" class="ib" data-v="${c.id}" title="View logbook record">${IC.eye}</button>${isMgr() ? `<button type="button" class="ib ${act ? 'hot' : ''}" data-e="${c.id}" title="Update logbook">${IC.doc}</button>` : ''}</span></td></tr>`;
                })
                .join('')}</tbody></table></div>`
            : `<div class="empty">${cars.length ? 'No logbooks match these filters.' : 'No vehicles yet.'}</div>`
        }
        ${
          list.length
            ? `<div class="spager"><span>Showing <b>${(page - 1) * LB_PER_PAGE + 1} – ${Math.min(list.length, page * LB_PER_PAGE)}</b> of <b>${list.length}</b> logbooks</span><span class="slkey">${IC.eye} View logbook record ${IC.doc} Update logbook (red = action needed)</span><div class="pg"><button type="button" data-pg="${page - 1}" ${page === 1 ? 'disabled' : ''}>${IC.chevL}</button>${Array.from({ length: pages }, (_, i) => `<button type="button" data-pg="${i + 1}" class="${i + 1 === page ? 'on' : ''}">${i + 1}</button>`).join('')}<button type="button" data-pg="${page + 1}" ${page === pages ? 'disabled' : ''}>${IC.chevR}</button></div></div>`
            : ''
        }
      </div>`,
    bind: () => {
      const set = (k, v) => {
        ui.lbF = { ...(ui.lbF || {}), [k]: v };
        ui.lbPage = 1;
        render();
      };
      $('#lbNew').onclick = () => lbOpen(null, true);
      $$('[data-tab]').forEach((b) => (b.onclick = () => set('tab', b.dataset.tab)));
      $('#lbFl').onsubmit = (e) => {
        e.preventDefault();
        set('q', $('#lbQ').value);
      };
      $('#lbQ').onsearch = () => set('q', $('#lbQ').value);
      $$('[data-pg]').forEach((b) => (b.onclick = () => ((ui.lbPage = +b.dataset.pg), render())));
      $$('[data-v]').forEach((b) => (b.onclick = () => lbOpen(+b.dataset.v, false)));
      $$('[data-e]').forEach((b) => (b.onclick = () => lbOpen(+b.dataset.e, true)));
    },
  };
}

/** The history list for a car's logbook, newest first. */
function lbHistory(c) {
  const ev = lbLog(c).map((x) => ({ at: x.at || x.date, cls: { with_us: 'good', not_received: 'orange', released: 'purple' }[x.status] || 'info', t: { with_us: 'Received – With Us', not_received: 'Marked Not Received', released: 'Released to buyer', in_process: 'In process' }[x.status] || x.status, d: x.remarks || (x.by ? 'By ' + x.by : '') }));
  if (c.logbook_doc) ev.push({ at: c.logbook_doc.at, cls: 'purple', t: 'Copy uploaded', d: c.logbook_doc.name || 'Logbook copy' });
  (S().inspections || []).filter((i) => i.car_id === c.id && i.checklist && i.checklist.logbook).forEach((i) => ev.push({ at: i.created_at, cls: 'info', t: 'Checked at inspection', d: `${i.ref} · marked “${i.checklist.logbook === 'with_us' ? 'With Us' : 'Not yet Received'}”` }));
  const s = invSrc(c);
  if (s) ev.push({ at: s.submitted_at || s.created_at, cls: 'bad', t: 'Vehicle sourced', d: `${s.ref} registered` });
  return ev.filter((e) => e.at).sort((a, b) => String(b.at).localeCompare(String(a.at)));
}
const lbHistHTML = (c) => {
  const h = c ? lbHistory(c) : [];
  return h.length ? `<ol class="vtl">${h.map((e) => `<li class="${e.cls}"><i></i><div><b>${esc(e.t)}</b><span>${esc(e.d)}</span><small>${invWhen(e.at)}</small></div></li>`).join('')}</ol>` : `<div class="empty sm">${IC.clock}<br><b>No history yet</b><br>Select a vehicle to see its logbook history here.</div>`;
};

/* ---------- Record / Update Logbook ---------- */
function viewLogbookEdit() {
  const c = ui.lbCar ? car(ui.lbCar) : null,
    s = c && invSrc(c),
    k = c ? lbKey(c) : null,
    sale = c && lbSale(c),
    owner = c ? lbHolder(c)[0] : '',
    f = (ui.lbForm =
      ui.lbForm && ui.lbForm.car === (c && c.id)
        ? ui.lbForm
        : {
            car: c && c.id,
            file: null,
            d: c
              ? {
                  logbook_status: k === 'released' ? 'released' : k === 'with_us' ? 'with_us' : 'with_us',
                  logbook_no: c.logbook_no || '',
                  logbook_date: c.logbook_date || S().today,
                  logbook_from: c.logbook_from || owner,
                  logbook_owner: c.logbook_owner || (s ? (s.ownership === 'third' ? s.owner_name : s.seller_name) : '') || '',
                  logbook_storage: c.logbook_storage || '',
                  logbook_by: String(c.logbook_by || App.me.id),
                  logbook_follow: c.logbook_follow || '',
                  logbook_remarks: '',
                }
              : {},
          }),
    d = f.d,
    st = d.logbook_status,
    staff = (S().users || []).filter((u) => u.active),
    stores = [...new Set(['Safe · Drawer A1', 'Safe · Drawer A2', 'Safe · Drawer A3', 'Safe · Drawer A4', 'Office file cabinet', ...invCars().map((x) => x.logbook_storage).filter(Boolean)])],
    inp = (n, label, ph, req, extra = '', tag = '') => `<label class="sf"><span class="sfh2"><span>${label}${req ? ' <i class="req">*</i>' : ''}</span>${tag}</span><input name="${n}" value="${esc(d[n] ?? '')}" placeholder="${esc(ph)}" ${extra}></label>`,
    cur = c ? `<div class="cst"><b>Current Logbook Status</b>${lbtPill(k, 1)}<small class="${k === 'overdue' ? 'r' : ''}">${k === 'overdue' ? `Was due ${srcDate(c.logbook_follow)} · ${pl(slDays(c.logbook_follow, S().today), 'day')} late` : k === 'with_us' ? `Received ${srcDate(c.logbook_date)}` : k === 'released' ? 'Handed over at sale' : c.logbook_follow ? `Follow up by ${srcDate(c.logbook_follow)}` : 'Not recorded yet'}</small></div>` : '<div class="cst"><b>Current Logbook Status</b><span class="pill gray big">Not selected</span><small>Shown once a vehicle is selected</small></div>',
    pending = invCars().filter((x) => ['not_received', 'overdue'].includes(lbKey(x)) && x.status !== 'sold').length,
    after =
      st === 'with_us'
        ? [k === 'overdue' ? 'Overdue follow-up is cleared' : 'The follow-up reminder is cleared', 'Logbook shows “With Us” on the inspection and vehicle records', `With Us ${invCars().filter((x) => lbKey(x) === 'with_us').length} → ${invCars().filter((x) => lbKey(x) === 'with_us').length + (k === 'with_us' ? 0 : 1)}`]
        : st === 'released'
          ? ['Logbook shows “Released to Buyer”', 'The NTSA transfer can be started on the sale']
          : ['A follow-up reminder is set for the date chosen', 'The car shows as “Not Received” until the logbook arrives'];
  return {
    title: c && c.logbook_status ? 'Update Logbook' : 'Record Logbook',
    icon: IC.book,
    crumbs: [['logbooks', 'Logbook Tracking']],
    sub: 'Record where the logbook is and keep its scanned copy on file.',
    html: `<form id="lbF" class="slw" autocomplete="off" novalidate>
      <div class="ipick slpick ${c ? 'has' : 'none'}">
        <div class="ipick-v">${c && invPhoto(c, 'front') ? `<img src="${invPhoto(c, 'front').thumb}" alt="">` : `<span class="ph">${IC.car}<small>${c ? 'Vehicle photo' : 'No vehicle<br>selected'}</small></span>`}
          ${c ? `<div class="ipick-n"><b>${esc(c.plate || '—')}</b><span>${esc(invName(c))}</span><small>${esc(c.stock_no || '')}</small><a href="#" id="lbChange">Change vehicle</a></div>` : `<label class="ipick-s"><span>Vehicle <i class="req">*</i></span><span class="qbox">${IC.search}<input id="lbPick" list="lbPickL" placeholder="Search reg. or stock no…" autocomplete="off"></span><datalist id="lbPickL">${invCars().map((x) => `<option value="${esc(`${x.plate || ''} · ${invName(x)}`)}" label="${esc(`${x.stock_no || ''} · ${LB_ST[lbKey(x)][0]}`)}">`).join('')}</datalist><small class="ipick-h o">● ${pending} vehicles have no logbook recorded</small></label>`}</div>
        <div class="ipick-i sli"><div><span>Sourcing Reference:</span>${s ? `<b class="ref">${esc(s.ref)}</b>` : '<b class="nil">—</b>'}</div><div><span>Ownership:</span>${c ? `<b class="tag">${invOwn(c)}</b>` : '<b class="nil">—</b>'}</div><div><span>Owner:</span>${c ? `<b class="tag gr">${esc(owner)}</b>` : '<b class="nil">—</b>'}</div></div>
        <div class="ipick-s2">${cur}</div></div>
      <div class="lbg ${c ? '' : 'off'}">
        <div class="panel rh">${panelH(IC.doc, 'Logbook Details')}<div class="ipb">
          <div class="sf"><span>New Logbook Status <i class="req">*</i></span><span class="lbst">${[['with_us', 'Received – With Us'], ['not_received', 'Not Received'], ['released', 'Released to Buyer']].map(([v, l]) => `<label class="${st === v ? 'on ' + v : ''}"><input type="radio" name="logbook_status" value="${v}" ${st === v ? 'checked' : ''} ${c ? '' : 'disabled'} ${v === 'released' && c && c.status !== 'sold' ? 'disabled' : ''}>${l}</label>`).join('')}</span></div>
          ${
            st === 'not_received'
              ? `<div class="sg2">${inp('logbook_follow', 'Follow up by', '', 1, `type="date" min="${S().today}" ${c ? '' : 'disabled'}`)}${inp('logbook_from', 'Expected From', 'Owner or seller', 1, c ? '' : 'disabled')}</div>`
              : `<div class="sg2">${inp('logbook_no', 'Logbook Number', 'e.g. LBK 1234567', 1, `autocapitalize="characters" ${c ? '' : 'disabled'}`)}${inp('logbook_date', st === 'released' ? 'Date Released' : 'Date Received', '', 1, `type="date" max="${S().today}" ${c ? '' : 'disabled'}`)}</div>
                 <div class="sg2">${st === 'released' ? inp('logbook_from', 'Released To', 'Buyer', 1, c ? '' : 'disabled') : inp('logbook_from', 'Received From', 'Owner or seller', 1, c ? '' : 'disabled', c ? '<small class="g">Auto-filled</small>' : '')}<label class="sf"><span>${st === 'released' ? 'Released By' : 'Received By'}</span><select name="logbook_by" ${c ? '' : 'disabled'}>${opts(staff.map((u) => [String(u.id), u.name]), d.logbook_by)}</select></label></div>
                 <div class="sg2">${inp('logbook_owner', 'Registered Owner on Logbook', 'Name on the logbook', 0, c ? '' : 'disabled', c ? '<small class="g">Auto-filled</small>' : '')}${st === 'released' ? '<span></span>' : `<label class="sf"><span>Storage Location <i class="req">*</i></span><input name="logbook_storage" list="lbStores" value="${esc(d.logbook_storage || '')}" placeholder="Select storage location" ${c ? '' : 'disabled'}><datalist id="lbStores">${stores.map((x) => `<option value="${esc(x)}">`).join('')}</datalist></label>`}</div>
                 <div class="sf"><span class="sfh2"><span>Logbook Copy${st === 'with_us' ? ' <i class="req">*</i>' : ''}</span><small class="muted">JPG, PNG or PDF · max 10 MB</small></span>${f.file ? `<div class="cudoc on"><i class="ftag">${/\.pdf$/i.test(f.file.name) ? 'PDF' : 'IMG'}</i><div><b>${esc(f.file.name)}</b><small>${srcMB(f.file.size)} · uploaded on save</small></div><button type="button" class="btn sm" id="lbUp">${IC.upload} Replace</button></div>` : c && c.logbook_doc ? `<div class="cudoc on"><i class="ftag">${c.logbook_doc.pdf ? 'PDF' : 'IMG'}</i><div><b>${esc(c.logbook_doc.name || 'Logbook copy')}</b><small>${c.logbook_doc.size ? srcMB(c.logbook_doc.size) + ' · ' : ''}Uploaded ${srcDate(String(c.logbook_doc.at || '').slice(0, 10))}</small></div><button type="button" class="btn sm" id="lbUp">${IC.upload} Replace</button></div>` : `<div class="sdrop" id="lbUp">${IC.upload}<span>Drag &amp; drop the scanned logbook here or <u>browse</u></span></div>`}<input type="file" id="lbFile" accept="application/pdf,image/jpeg,image/png" hidden></div>`
          }
          <label class="sf grow"><span>Notes <small class="muted">(Optional)</small></span><textarea name="logbook_remarks" maxlength="300" placeholder="Any notes about the logbook (condition, mismatches, who delivered it)…" ${c ? '' : 'disabled'}>${esc(d.logbook_remarks || '')}</textarea></label>
          ${c && k === 'overdue' && st === 'with_us' ? `<div class="hint bad">${IC.warn} This logbook is ${pl(slDays(c.logbook_follow, S().today), 'day')} overdue. Saving it as “Received – With Us” clears the overdue follow-up.</div>` : ''}
          ${!c ? `<div class="hint info">${IC.info} Tips: check that the chassis and engine numbers match the vehicle. Choose “Not Received” to set a follow-up date.</div>` : ''}
        </div></div>
        <div class="panel rh">${panelH(IC.clock, 'Logbook History')}<div class="ipb">${lbHistHTML(c)}
          ${c ? `<div class="pyafter2"><b>After saving</b><ul>${after.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}</div></div>
      </div>
      <div class="err" id="lbErr"></div>
      <div class="src-acts plain"><button type="button" class="btn big" id="lbBack">${IC.back} Back to Logbooks</button><span class="grow"></span><button type="button" class="btn big" id="lbCancel">Cancel</button><button type="button" class="btn red big" id="lbSave" ${c ? '' : 'disabled'}>${IC.check} Save Logbook</button></div></form>`,
    bind: () => {
      const err = (m) => ($('#lbErr').innerHTML = m || ''),
        collect = () =>
          $$('#lbF [name]').forEach((el) => {
            if (el.type === 'radio') {
              if (el.checked) d[el.name] = el.value;
            } else d[el.name] = el.name === 'logbook_no' ? el.value.trim().toUpperCase() : el.value.trim();
          });
      $('#lbF').onsubmit = (e) => e.preventDefault();
      if ($('#lbPick'))
        $('#lbPick').onchange = (e) => {
          const v = e.target.value.trim().toLowerCase(),
            x = invCars().find((y) => `${y.plate || ''} · ${invName(y)}`.toLowerCase() === v || (y.plate || '').toLowerCase().replace(/\s/g, '') === v.replace(/\s/g, '') || (y.stock_no || '').toLowerCase() === v);
          if (x) lbOpen(x.id, true);
        };
      if ($('#lbChange'))
        $('#lbChange').onclick = (e) => {
          e.preventDefault();
          lbOpen(null, true);
        };
      $$('[name="logbook_status"]').forEach(
        (r) =>
          (r.onchange = () => {
            collect();
            if (d.logbook_status === 'released' && sale) d.logbook_from = sale.buyer_name;
            else if (d.logbook_from && sale && d.logbook_from === sale.buyer_name) d.logbook_from = owner;
            render();
          })
      );
      const fileIn = $('#lbFile');
      if (fileIn) {
        $('#lbUp').onclick = () => fileIn.click();
        fileIn.onchange = (e) => {
          const file = e.target.files[0];
          if (!file) return;
          if (file.size > 10 * 1048576) return err('The file is over 10 MB.');
          collect();
          f.file = file;
          render();
        };
      }
      $('#lbBack').onclick = $('#lbCancel').onclick = () => {
        ui.lbForm = null;
        location.hash = '#/logbooks';
      };
      $('#lbSave').onclick = async (e) => {
        collect();
        const need = [];
        if (d.logbook_status === 'not_received') {
          if (!d.logbook_follow) need.push('the follow-up date');
        } else {
          if (!d.logbook_no) need.push('the logbook number');
          if (!d.logbook_date) need.push('the date');
          if (!d.logbook_from) need.push(d.logbook_status === 'released' ? 'who it was released to' : 'who it was received from');
          if (d.logbook_status === 'with_us' && !d.logbook_storage) need.push('the storage location');
          if (d.logbook_status === 'with_us' && !f.file && !c.logbook_doc) need.push('the scanned copy');
        }
        if (need.length) return err(`Please add ${need.join(', ')}.`);
        const btn = e.currentTarget;
        btn.disabled = true;
        try {
          const was = lbKey(c);
          await API.post('logbooks.save', {
            car_id: c.id,
            ...d,
            logbook_no: d.logbook_status === 'not_received' ? c.logbook_no || '' : d.logbook_no,
            logbook_date: d.logbook_status === 'not_received' ? '' : d.logbook_date,
            logbook_storage: d.logbook_status === 'with_us' ? d.logbook_storage : '',
            logbook_follow: d.logbook_status === 'not_received' ? d.logbook_follow : '',
            logbook_remarks: d.logbook_remarks || (d.logbook_status === 'with_us' ? `From ${d.logbook_from}${d.logbook_storage ? ' · stored in ' + d.logbook_storage : ''}` : d.logbook_status === 'released' ? `Released to ${d.logbook_from}` : `Follow up by ${srcDate(d.logbook_follow)}`),
          });
          if (f.file) {
            const fd = new FormData();
            fd.append('car_id', c.id);
            fd.append('file', f.file);
            try {
              await API.upload('logbooks.upload', fd);
            } catch (x) {
              toast('Saved, but the copy did not upload: ' + x.message, true);
            }
          }
          ui.lbForm = null;
          await loadState();
          location.hash = '#/logbooks';
          render();
          lbDone(car(c.id), was);
        } catch (x) {
          err(esc(x.message));
          btn.disabled = false;
        }
      };
    },
  };
}
function lbDone(c, was) {
  const k = lbKey(c),
    row = (ic, l, v) => `<div>${ic}<span>${l}</span><b>${v}</b></div>`;
  modal(
    '',
    `<div class="done"><div class="done-ic">${IC.check}</div><h2>Logbook Saved Successfully!</h2><p>The logbook for ${esc(c.plate || '')} ${esc(invName(c))} is now recorded as ${LB_ST[k][0]}.</p>
      <div class="done-rows">
        ${row(IC.tag, 'Logbook No.:', `<span class="ref">${esc(c.logbook_no || '—')}</span>`)}
        ${row(IC.car, 'Vehicle:', `${esc(c.plate || '')} · ${esc(invName(c))}`)}
        ${k === 'not_received' ? row(IC.cal, 'Follow up by:', srcDate(c.logbook_follow)) : row(IC.user, k === 'released' ? 'Released To:' : 'Received From:', esc(c.logbook_from || '—'))}
        ${k === 'with_us' ? row(IC.pin, 'Storage Location:', esc(c.logbook_storage || '—')) : ''}
        ${c.logbook_doc ? row(IC.doc, 'Copy:', esc(c.logbook_doc.name || 'On file')) : ''}
        ${row(IC.refresh, 'Logbook Status:', `<span class="stflow">${lbtPill(was)}<span class="arr">→</span>${lbtPill(k)}</span>`)}
      </div>
      <div class="done-note">${IC.info}<span>${k === 'with_us' ? 'Any follow-up reminder is cleared and the vehicle record shows the logbook as With Us.' : k === 'released' ? 'The logbook is recorded as handed to the buyer.' : 'The register shows this logbook as Overdue if it has not arrived by the follow-up date.'}</span></div></div>`,
    [
      { label: `${IC.eye} View Logbook`, fn: async () => lbOpen(c.id, false) },
      { label: `${IC.list} Back to Logbooks`, cls: 'primary red' },
    ],
    'done-m'
  );
}

/* ---------- Logbook Record (read-only) ---------- */
function viewLogbookView() {
  const c = ui.lbCar ? car(ui.lbCar) : null;
  if (!c) {
    setTimeout(() => (location.hash = '#/logbooks'), 0);
    return { title: 'Logbook Record', html: '' };
  }
  const k = lbKey(c),
    s = invSrc(c),
    kv = (a, b, cls = '') => `<div class="slkv"><small>${a}</small><b class="${cls}">${b || '—'}</b></div>`,
    doc = c.logbook_doc,
    url = `api/?r=logbooks.file&car_id=${c.id}`;
  return {
    title: 'Logbook Record',
    badge: c.logbook_no ? ` <span class="href">${esc(c.logbook_no)}</span>` : '',
    icon: IC.book,
    crumbs: [['logbooks', 'Logbook Tracking']],
    crumb: esc(c.plate || 'Vehicle'),
    sub: 'Read-only record of this vehicle’s logbook.',
    head: `${doc ? `<a class="btn" href="${url}&download=1">${IC.dl} Download Copy</a>` : ''}${isMgr() ? `<button type="button" class="btn red" id="lvEdit">${IC.edit} Update Logbook</button>` : ''}`,
    html: `<div class="ipick has slpick">
        <div class="ipick-v">${invPhoto(c, 'front') ? `<img src="${invPhoto(c, 'front').thumb}" alt="">` : `<span class="ph">${IC.car}<small>Vehicle photo</small></span>`}<div class="ipick-n"><b>${esc(c.plate || '—')}</b><span>${esc(invName(c))}</span><small>Year: ${c.year || '—'} · ${esc(c.stock_no || '')}</small></div></div>
        <div class="ipick-i sli"><div><span>Sourcing Reference:</span>${s ? `<b class="ref">${esc(s.ref)}</b>` : '<b class="nil">—</b>'}</div><div><span>Ownership:</span><b class="tag">${invOwn(c)}</b></div><div><span>Owner:</span><b class="tag gr">${esc(lbHolder(c)[0])}</b></div></div>
        <div class="ipick-s2"><div class="cst"><b>Current Logbook Status</b>${lbtPill(k, 1)}<small>${k === 'with_us' ? `In the yard for ${pl(slDays(c.logbook_date || S().today, S().today), 'day')}` : k === 'overdue' ? `Was due ${srcDate(c.logbook_follow)}` : k === 'released' ? 'Handed over at sale' : c.logbook_follow ? `Follow up by ${srcDate(c.logbook_follow)}` : ''}</small></div></div>
      </div>
      <div class="lbg3">
        <div class="panel rh">${panelH(IC.doc, 'Logbook Details')}<div class="ipb lbd">
          <div>${kv('Logbook Number', esc(c.logbook_no))}${kv('Logbook Status', lbtPill(k))}${kv(k === 'released' ? 'Date Released' : 'Date Received', c.logbook_date ? srcDate(c.logbook_date) : '')}${kv(k === 'released' ? 'Released To' : 'Received From', esc(c.logbook_from || ''))}${kv('Received By', esc(c.logbook_by ? slUser(c.logbook_by) : ''))}${kv('Registered Owner', esc(c.logbook_owner || ''))}${kv('Storage Location', esc(c.logbook_storage || ''))}${kv('Chassis No. on Logbook', esc(c.chassis || ''))}${c.logbook_remarks ? kv('Notes', esc(c.logbook_remarks)) : ''}</div>
          <div class="lbcopy"><b>Logbook Copy</b>${doc ? (doc.pdf ? `<iframe src="${url}" title="Logbook copy"></iframe>` : `<img src="${url}" alt="Logbook copy">`) : '<div class="empty sm">No copy uploaded yet.</div>'}${doc ? `<div class="dfile"><i class="ftag">${doc.pdf ? 'PDF' : 'IMG'}</i><div><b>${esc(doc.name || 'Logbook copy')}</b><span>${doc.size ? srcMB(doc.size) + ' · ' : ''}Uploaded ${srcDate(String(doc.at || '').slice(0, 10))}${doc.by ? ' by ' + esc(doc.by) : ''}</span></div><a class="ib" href="${url}&download=1" title="Download">${IC.dl}</a></div>` : ''}</div>
        </div></div>
        <div class="panel rh">${panelH(IC.clock, 'Logbook History')}<div class="ipb">${lbHistHTML(c)}
          <div class="cukin"><b>Next step</b><span>${k === 'with_us' ? (c.status === 'sold' ? 'Update the status to “Released to Buyer” when it is handed over.' : 'When the car is sold, update the status to “Released to Buyer” and record the NTSA transfer.') : k === 'released' ? 'Complete the NTSA transfer on the sale.' : 'Collect the logbook from the owner, then record it as “Received – With Us”.'}</span></div></div></div>
      </div>
      <div class="src-acts plain"><button type="button" class="btn big" id="lvBack">${IC.back} Back to Logbooks</button></div>`,
    bind: () => {
      $('#lvBack').onclick = () => (location.hash = '#/logbooks');
      if ($('#lvEdit')) $('#lvEdit').onclick = () => lbOpen(c.id, true);
    },
  };
}
