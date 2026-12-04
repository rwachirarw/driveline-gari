'use strict';

/* ================= CUSTOMERS (Figma, Dec 2026) =================
   Customer Records, Add Customer (also Edit), Customer Profile and Contact. A customer who has not
   bought yet is a "Prospect"; otherwise the status follows what they still owe. */

const custSales = (cu) => slList().filter((s) => s.customer_id === cu.id);
function custInfo(cu) {
  const sales = custSales(cu),
    owe = sum(sales.map((s) => num(s.balance))),
    late = sales.filter((s) => s.pay_status === 'overdue'),
    next = sales.map((s) => s.next_due).filter(Boolean).sort()[0] || null,
    lateDays = late.length ? Math.max(0, ...late.map((s) => (s.next_due ? slDays(s.next_due, S().today) : 0))) : 0,
    last = [cu.created_at && String(cu.created_at).slice(0, 10), ...sales.map((s) => s.date), ...sales.flatMap((s) => s.payments.map((p) => p.date))].filter(Boolean).sort().pop(),
    lastWhat = !sales.length ? 'Added' : sales.some((s) => s.payments.some((p) => p.date === last && p.date !== s.date)) ? 'Payment' : 'Sale',
    status = !sales.length ? 'prospect' : late.length ? 'overdue' : owe > 0 ? 'owes' : 'paid';
  return { sales, owe, late, next, lateDays, last, lastWhat, status, total: sum(sales.map((s) => num(s.price))) };
}
const CUST_ST = { prospect: ['Prospect', 'gray'], owes: ['Owes Balance', 'info'], overdue: ['Overdue', 'orange'], paid: ['Paid Up', 'good'] };
const custPill = (k) => `<span class="pill ${CUST_ST[k][1]}"><i class="dot"></i>${CUST_ST[k][0]}</span>`;
const custTown = (cu) => cu.town || (cu.address && cu.address.split(',').pop().trim()) || '';
function custOpen(id) {
  ui.custView = id;
  if (location.hash === '#/customer-view') render();
  else location.hash = '#/customer-view';
}

/* ---------- Customer Records ---------- */
const CU_PER_PAGE = 10;
function viewCustomers() {
  const F = ui.cuF || {},
    all = (S().customers || []).map((cu) => ({ cu, x: custInfo(cu) })),
    month = S().today.slice(0, 7),
    by = (k) => all.filter((r) => (k === 'owes' ? r.x.owe > 0 : r.x.status === k)),
    towns = [...new Set(all.map((r) => custTown(r.cu)).filter(Boolean))].sort(),
    range = F.range || 'all',
    [from, to] = range === 'all' ? ['0000', '9999'] : invRange(range),
    q = (F.q || '').toLowerCase().replace(/\s/g, ''),
    list = all
      .filter(
        (r) =>
          (!F.tab || F.tab === 'all' || (F.tab === 'owes' ? r.x.owe > 0 : r.x.status === F.tab)) &&
          (!F.town || custTown(r.cu) === F.town) &&
          (r.x.last || '') >= from &&
          (r.x.last || '') <= to &&
          (!q || [r.cu.name, r.cu.phone, r.cu.id_no, r.cu.ref, r.cu.email].join(' ').toLowerCase().replace(/\s/g, '').includes(q))
      )
      .sort((a, b) => String(b.x.last).localeCompare(String(a.x.last))),
    pages = Math.max(1, Math.ceil(list.length / CU_PER_PAGE)),
    page = Math.min(ui.cuPage || 1, pages),
    shown = list.slice((page - 1) * CU_PER_PAGE, page * CU_PER_PAGE),
    tileF = (cls, ic, l, v, sub) => `<div class="stile ${cls}"><span class="stile-ic">${ic}</span><div><span>${l}</span><b>${v}<small>${sub}</small></b></div></div>`,
    tab = (k, l, n) => `<button type="button" class="chip ${(F.tab || 'all') === k ? 'on' : ''}" data-tab="${k}">${l} <i>${n}</i></button>`;
  return {
    title: 'Customer Records',
    icon: IC.people,
    sub: 'Everyone who has bought, reserved or enquired, and what they still owe.',
    head: `<button type="button" class="btn" id="cuExp">${IC.dl} Export</button><a class="btn red" href="#/customer-add" id="cuAdd">${IC.plus} Add Customer</a>`,
    html: `<div class="stiles t4">
        ${tileF('s-red', IC.people, 'Total Customers', all.length, `+${all.filter((r) => String(r.cu.created_at || '').startsWith(month)).length} this month`)}
        ${tileF('s-blue', IC.wallet, 'Owe a Balance', by('owes').length, `KES ${slShort(sum(by('owes').map((r) => r.x.owe)))} due`)}
        ${tileF('s-amber', IC.warn, 'Overdue', by('overdue').length, `KES ${slShort(sum(by('overdue').map((r) => sum(r.x.late.map((s) => num(s.balance))))))} late`)}
        ${tileF('s-gray', IC.user, 'Prospects', by('prospect').length, 'Not bought yet')}
      </div>
      <form class="panel slfil" id="cuFl">
        <div class="chips">${tab('all', 'All', all.length)}${tab('owes', 'With Balance', by('owes').length)}${tab('overdue', 'Overdue', by('overdue').length)}${tab('prospect', 'Prospects', by('prospect').length)}</div>
        <span class="grow"></span>
        <select id="cuTown" aria-label="Location"><option value="">All locations</option>${towns.map((t) => `<option ${F.town === t ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>
        <label class="selic">${IC.cal}<select id="cuRange" aria-label="Last activity">${Object.entries({ all: 'Any time', ...INV_PERIODS }).map(([k, l]) => `<option value="${k}" ${range === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
        <span class="qbox">${IC.search}<input type="search" id="cuQ" value="${esc(F.q || '')}" placeholder="Search name, phone or national ID…"></span>
      </form>
      <div class="panel">${panelH(IC.people, 'Customer List', '<span class="muted">Most recent activity first</span>')}
        ${
          shown.length
            ? `<div class="tbl-wrap"><table class="tbl slt cut"><thead><tr><th>Customer</th><th>National ID</th><th>Location</th><th>Purchases</th><th>Balance (KES)</th><th>Last Activity</th><th>Status</th><th class="c">Actions</th></tr></thead><tbody>${shown
                .map(({ cu, x }) => {
                  const late = x.status === 'overdue';
                  return `<tr class="${late ? 'late' : ''}"><td><span class="slcu">${slAvatar(cu.name)}<span><a href="#" class="sref" data-view="${cu.id}">${esc(cu.name)}</a><small class="muted">${esc(cu.phone || '')}</small></span></span></td>
                    <td><b>${esc(cu.id_no || '—')}</b><div class="muted">${cu.kra ? 'KRA ' + esc(cu.kra) : 'KRA not given'}</div></td>
                    <td>${esc((cu.address || '').split(',')[0] || '—')}<div class="muted">${esc(custTown(cu))}</div></td>
                    <td>${x.sales.length ? `<b>${pl(x.sales.length, 'car')}</b><div class="muted">KES ${slShort(x.total)}</div>` : '<span class="muted">0 cars<br>—</span>'}</td>
                    <td>${x.sales.length ? `<b class="${late ? 'o' : x.owe ? '' : 'g'}">${K(x.owe)}</b><div class="${late ? 'o' : 'muted'}">${late ? pl(x.lateDays, 'day') + ' late' : x.owe ? (x.next ? 'Next ' + srcDate(x.next).slice(0, 6) : '') : 'Paid in full'}</div>` : '<b class="muted">—</b><div class="muted">No sale yet</div>'}</td>
                    <td class="nw">${srcDate(x.last)}<div class="muted">${x.lastWhat}</div></td>
                    <td>${custPill(x.status)}</td>
                    <td class="nw c"><span class="iacts"><button type="button" class="ib" data-view="${cu.id}" title="View profile">${IC.eye}</button><button type="button" class="ib" data-sale="${cu.id}" title="New sale">${IC.tag}</button><button type="button" class="ib ${late ? 'hot' : ''}" data-call="${cu.id}" title="Call / SMS">${IC.phone}</button></span></td></tr>`;
                })
                .join('')}</tbody></table></div>`
            : `<div class="empty">${all.length ? 'No customers match these filters.' : 'No customers yet. Use <b>Add Customer</b>, or record a sale.'}</div>`
        }
        ${list.length ? custPager(list.length, page, pages) : ''}
      </div>`,
    bind: () => {
      const set = (k, v) => {
        ui.cuF = { ...(ui.cuF || {}), [k]: v };
        ui.cuPage = 1;
        render();
      };
      $('#cuAdd').onclick = () => (ui.cu = null);
      $$('[data-tab]').forEach((b) => (b.onclick = () => set('tab', b.dataset.tab)));
      $('#cuTown').onchange = (e) => set('town', e.target.value);
      $('#cuRange').onchange = (e) => set('range', e.target.value);
      $('#cuFl').onsubmit = (e) => {
        e.preventDefault();
        set('q', $('#cuQ').value);
      };
      $('#cuQ').onsearch = () => set('q', $('#cuQ').value);
      $$('[data-pg]').forEach(
        (b) =>
          (b.onclick = () => {
            ui.cuPage = +b.dataset.pg;
            render();
          })
      );
      $$('[data-view]').forEach(
        (b) =>
          (b.onclick = (e) => {
            e.preventDefault();
            custOpen(+b.dataset.view);
          })
      );
      $$('[data-sale]').forEach((b) => (b.onclick = () => custNewSale(slCust(b.dataset.sale))));
      $$('[data-call]').forEach((b) => (b.onclick = () => custContact(slCust(b.dataset.call))));
      $('#cuExp').onclick = () => {
        const rows = [['Customer No.', 'Name', 'Phone', 'National ID', 'KRA PIN', 'Email', 'Town', 'Cars', 'Balance', 'Status']].concat(
          list.map(({ cu, x }) => [cu.ref, cu.name, cu.phone, cu.id_no, cu.kra, cu.email, custTown(cu), x.sales.length, x.owe, CUST_ST[x.status][0]])
        );
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([rows.map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\n')], { type: 'text/csv' }));
        a.download = `Customers_${S().today}.csv`;
        a.click();
      };
    },
  };
}
function custPager(total, page, pages) {
  const nums = [];
  for (let p = 1; p <= pages; p++)
    if (p === 1 || p === pages || Math.abs(p - page) <= 2) nums.push(p);
    else if (nums[nums.length - 1] !== '…') nums.push('…');
  return `<div class="spager"><span>Showing <b>${(page - 1) * CU_PER_PAGE + 1} – ${Math.min(total, page * CU_PER_PAGE)}</b> of <b>${total}</b> customers</span>
    <span class="slkey">${IC.eye} View profile ${IC.tag} New sale ${IC.phone} Call / SMS</span><div class="pg">
    <button type="button" data-pg="${page - 1}" ${page === 1 ? 'disabled' : ''} aria-label="Previous page">${IC.chevL}</button>${nums.map((p) => (p === '…' ? '<span>…</span>' : `<button type="button" data-pg="${p}" class="${p === page ? 'on' : ''}">${p}</button>`)).join('')}<button type="button" data-pg="${page + 1}" ${page === pages ? 'disabled' : ''} aria-label="Next page">${IC.chevR}</button></div></div>`;
}
/** Start New Sale with this customer filled in. */
function custNewSale(cu) {
  if (!cu) return;
  ui.sl = slBlank();
  slPickCustomer(ui.sl, cu);
  location.hash = '#/sales-new';
}

/* ---------- Add Customer / Edit Customer ---------- */
const KE_COUNTIES = 'Baringo Bomet Bungoma Busia Elgeyo-Marakwet Embu Garissa Homa-Bay Isiolo Kajiado Kakamega Kericho Kiambu Kilifi Kirinyaga Kisii Kisumu Kitui Kwale Laikipia Lamu Machakos Makueni Mandera Marsabit Meru Migori Mombasa Murang’a Nairobi Nakuru Nandi Narok Nyamira Nyandarua Nyeri Samburu Siaya Taita-Taveta Tana-River Tharaka-Nithi Trans-Nzoia Turkana Uasin-Gishu Vihiga Wajir West-Pokot'
  .split(' ')
  .map((x) => x.replace(/-/g, ' '));
function custForm() {
  if (!ui.cu) ui.cu = { id: null, d: { county: 'Uasin Gishu', town: S().settings.location || '', salesperson_id: App.me ? App.me.id : '', contact_pref: 'call' }, files: {} };
  return ui.cu;
}
function custEdit(cu) {
  ui.cu = { id: cu.id, d: { ...cu }, files: {} };
  location.hash = '#/customer-add';
  render();
}
function viewCustomerAdd() {
  const f = custForm(),
    d = f.d,
    cu = f.id ? slCust(f.id) : null,
    next = `CUS-${String(Math.max(0, ...(S().customers || []).map((c) => c.id)) + 1).padStart(5, '0')}`,
    inp = (k, label, ph, req, extra = '', note = '') =>
      `<label class="sf" data-k="${k}"><span>${label}${req ? ' <i class="req">*</i>' : note ? ` <small class="muted">${note}</small>` : ''}</span><input name="${k}" value="${esc(d[k] ?? '')}" placeholder="${esc(ph)}" ${extra}></label>`,
    sel = (k, label, list, ph, req) =>
      `<label class="sf" data-k="${k}"><span>${label}${req ? ' <i class="req">*</i>' : ''}</span><select name="${k}">${opts(list, d[k] != null ? String(d[k]) : '', ph)}</select></label>`,
    doc = (k, label, sub) => {
      const nf = f.files[k],
        on = cu && cu[k];
      return nf
        ? `<div class="cudoc on"><i class="ftag">${/\.pdf$/i.test(nf.name) ? 'PDF' : 'JPG'}</i><div><b>${esc(nf.name)}</b><small>${srcMB(nf.size)}</small></div><span class="ok">${IC.check}</span><button type="button" class="ib sm" data-rm="${k}" aria-label="Remove">${IC.x}</button></div>`
        : on
          ? `<div class="cudoc on"><i class="ftag">DOC</i><div><b>${label}</b><small>On file · <a href="api/?r=customers.file&id=${cu.id}&kind=${k}" target="_blank" rel="noopener">View</a></small></div><button type="button" class="btn sm" data-up="${k}">${IC.upload} Replace</button></div>`
          : `<button type="button" class="cudoc up" data-up="${k}">${IC.upload}<div><b>Upload ${label[0].toLowerCase() + label.slice(1)}</b><small>${sub}</small></div></button>`;
    },
    staff = (S().users || []).filter((u) => u.active);
  return {
    title: cu ? 'Edit Customer' : 'Add Customer',
    icon: IC.user,
    crumbs: [['customers', 'Customer Records']],
    sub: cu ? `Update ${esc(cu.name)}’s details. Their sales show the new name and phone number.` : 'Save a buyer or prospect once, then pick them on any sale.',
    head: `<div class="slno"><small>Customer No.</small><b>${cu ? esc(cu.ref) : next}</b></div>`,
    html: `<form id="cuF" class="slw" autocomplete="off" novalidate><div class="slg">
      <div class="panel rh">${panelH(IC.user, 'Personal Details')}<div class="ipb">
        <div class="cuph">${slAvatar(d.name || '?')}<div><b>${esc(d.name || 'New customer')}</b><small>Customer since ${srcDate(cu ? String(cu.created_at).slice(0, 10) : S().today)}</small></div></div>
        ${inp('name', 'Full Name', 'e.g. Grace Chepkoech', 1)}
        <label class="sf" data-k="phone"><span>Phone Number <i class="req">*</i></span><span class="kes"><b>+254</b><input name="phone" inputmode="tel" value="${esc(d.phone || '')}" placeholder="0723 118 905"></span><small id="cuPm" class="muted"></small></label>
        ${inp('phone2', 'Alternative Phone', 'Optional', 0, 'inputmode="tel"')}
        <div class="sg2">${inp('id_no', 'National ID', 'e.g. 31890267', 1, 'inputmode="numeric"')}${inp('kra', 'KRA PIN', 'e.g. A009812345P', 0, 'maxlength="11" autocapitalize="characters"')}</div>
        ${inp('email', 'Email', 'name@example.com', 0, 'type="email"')}
        ${inp('company', 'Company Name', 'Only if buying for a business', 0, '', '(Optional)')}<small class="muted cuh">Fill this to save them as a business customer</small>
      </div></div>
      <div class="panel rh">${panelH(IC.pin, 'Address & Next of Kin')}<div class="ipb">
        ${inp('address', 'Physical Address', 'e.g. Kimumu, near Moi University', 1)}
        <div class="sg2">${inp('town', 'Town', 'e.g. Eldoret', 1)}${sel('county', 'County', KE_COUNTIES, 'Select county', 1)}</div>
        <div class="sg2">${inp('postal', 'Postal Address', 'e.g. P.O. Box 4120')}${inp('postal_code', 'Postal Code', 'e.g. 30100')}</div>
        ${inp('occupation', 'Occupation / Employer', 'e.g. Teacher, Kimumu Secondary')}
        <hr><div><b>Next of Kin</b><small class="muted cuh2">Contact if the customer can’t be reached</small></div>
        ${inp('kin_name', 'Full Name', 'e.g. Joseph Chepkoech')}
        <div class="sg2">${sel('kin_relation', 'Relationship', S().kin_relations || [], 'Select')}${inp('kin_phone', 'Phone', 'e.g. 0711 902 334', 0, 'inputmode="tel"')}</div>
      </div></div>
      <div class="panel rh">${panelH(IC.doc, 'Documents & Preferences')}<div class="ipb">
        <div class="sfh2"><b>Copy of ID</b><small class="muted">Needed before logbook transfer</small></div>
        ${doc('id_front', 'Front of ID', 'JPG, PNG or PDF · max 5 MB')}${doc('id_back', 'Back of ID', 'JPG, PNG or PDF · max 5 MB')}
        <div><b>KRA PIN Certificate</b> <small class="muted">(Optional)</small></div>${doc('kra_file', 'Certificate', 'PDF · max 5 MB')}
        <input type="file" id="cuFile" accept="application/pdf,image/jpeg,image/png" hidden><hr>
        <div class="sg2">${sel('heard_from', 'Heard About Us', S().heard_from || [], 'Select')}${sel('salesperson_id', 'Salesperson', staff.map((u) => [String(u.id), u.name]), 'Select')}</div>
        <div class="sf"><span>Preferred Contact</span><span class="sradios">${[['call', 'Call'], ['sms', 'SMS'], ['whatsapp', 'WhatsApp']].map(([k, l]) => `<label><input type="radio" name="contact_pref" value="${k}" ${d.contact_pref === k ? 'checked' : ''}> ${l}</label>`).join('')}</span></div>
        <label class="sf grow"><span>Notes <small class="muted">(Optional)</small></span><textarea name="notes" maxlength="1000" placeholder="e.g. Interested in a 7-seater around KES 3M">${esc(d.notes || '')}</textarea></label>
      </div></div></div>
      <div class="err" id="cuErr"></div>
      <div class="src-acts plain"><button type="button" class="btn big" id="cuCancel">${IC.back} Cancel</button><span class="muted req-n"><i class="req">*</i> Required fields</span><span class="grow"></span>
        ${cu ? '' : `<button type="button" class="btn big" id="cuMore">${IC.plus} Save &amp; Add Another</button>`}<button type="button" class="btn red big" id="cuSave">${IC.check} ${cu ? 'Save Changes' : 'Save Customer'}</button></div></form>`,
    bind: () => {
      const root = $('#cuF'),
        err = (m) => ($('#cuErr').innerHTML = m || ''),
        collect = () =>
          $$('#cuF [name]').forEach((el) => {
            if (el.type === 'radio') {
              if (el.checked) d[el.name] = el.value;
            } else d[el.name] = el.name === 'kra' ? el.value.trim().toUpperCase() : el.value.trim();
          });
      root.onsubmit = (e) => e.preventDefault();
      const ph = $('[name="phone"]');
      ph.oninput = () => {
        const p = ph.value.replace(/\D/g, '').slice(-9),
          hit = p.length === 9 && (S().customers || []).find((u) => u.id !== f.id && (u.phone || '').replace(/\D/g, '').endsWith(p));
        $('#cuPm').innerHTML = hit ? `<span class="o">${esc(hit.name)} (${esc(hit.ref)}) also uses this number. That’s fine if they share a phone.</span>` : p.length === 9 ? '<span class="g">✓ No other customer has this number</span>' : '';
      };
      ph.oninput();
      dupWatch(root, { id_no: (v) => dupCustomer('id_no', v, f.id), kra: (v) => dupCustomer('kra', v, f.id) });
      let pickFor = null;
      $$('[data-up]').forEach(
        (b) =>
          (b.onclick = () => {
            pickFor = b.dataset.up;
            $('#cuFile').click();
          })
      );
      $('#cuFile').onchange = (e) => {
        const file = e.target.files[0];
        e.target.value = '';
        if (!file || !pickFor) return;
        if (file.size > 5 * 1048576) return err('The file is over 5 MB.');
        collect();
        f.files[pickFor] = file;
        render();
      };
      $$('[data-rm]').forEach(
        (b) =>
          (b.onclick = () => {
            collect();
            delete f.files[b.dataset.rm];
            render();
          })
      );
      $('#cuCancel').onclick = () => {
        ui.cu = null;
        location.hash = cu ? '#/customer-view' : '#/customers';
      };
      const save = async (btn, more) => {
        collect();
        const need = [['name', 'full name'], ['phone', 'phone number'], ['id_no', 'national ID'], ['address', 'physical address'], ['town', 'town'], ['county', 'county']].filter(([k]) => !String(d[k] || '').trim()).map((x) => x[1]);
        if (d.kin_name && (!d.kin_relation || !d.kin_phone)) need.push('the next of kin’s relationship and phone');
        if (need.length) return err(`Please fill in ${need.join(', ')}.`);
        if (dupBlocked(root)) return err(esc(dupBlocked(root)));
        btn.disabled = true;
        try {
          const payload = { ...d, id: f.id || '', postal: [d.postal, d.postal_code].filter(Boolean).join(' ').trim() };
          const r = await API.post('customers.save', payload);
          for (const [kind, file] of Object.entries(f.files)) {
            const fd = new FormData();
            fd.append('id', r.id);
            fd.append('kind', kind);
            fd.append('file', file);
            try {
              await API.upload('customers.doc', fd);
            } catch (x) {
              toast(`Saved, but ${kind.replace('_', ' ')} did not upload: ${x.message}`, true);
            }
          }
          const wasEdit = !!f.id;
          ui.cu = more ? null : ui.cu;
          await loadState();
          if (more) {
            render();
            toast(`${esc(d.name)} saved as ${r.ref}`);
          } else if (wasEdit) {
            ui.cu = null;
            custOpen(r.id);
            toast('Customer updated');
          } else {
            ui.cu = null;
            location.hash = '#/customers';
            render();
            custSavedModal(slCust(r.id));
          }
        } catch (x) {
          err(esc(x.message));
          btn.disabled = false;
        }
      };
      $('#cuSave').onclick = (e) => save(e.currentTarget, false);
      if ($('#cuMore')) $('#cuMore').onclick = (e) => save(e.currentTarget, true);
    },
  };
}
function custSavedModal(cu) {
  if (!cu) return;
  const row = (ic, l, v) => `<div>${ic}<span>${l}</span><b>${v}</b></div>`,
    missing = [!cu.id_front && 'front of the ID', !cu.id_back && 'back of the ID'].filter(Boolean);
  modal(
    '',
    `<div class="done"><div class="done-ic">${IC.check}</div><h2>Customer Saved Successfully!</h2><p>${esc(cu.name)} has been added to Customer Records.</p>
      <div class="done-rows">
        ${row(IC.tag, 'Customer No.:', `<span class="ref">${esc(cu.ref)}</span>`)}
        ${row(IC.user, 'Full Name:', esc(cu.name))}
        ${row(IC.phone, 'Phone Number:', esc(cu.phone || '—'))}
        ${row(IC.doc, 'National ID:', esc(cu.id_no || '—'))}
        ${row(IC.people, 'Salesperson:', esc(slUser(cu.salesperson_id)))}
        ${row(IC.info, 'Customer Status:', `${custPill('prospect')} <small class="muted">until first sale</small>`)}
      </div>
      ${missing.length ? `<div class="done-note warn">${IC.warn}<span>The ${missing.join(' and ')} ${missing.length > 1 ? 'are' : 'is'} not uploaded yet. ${missing.length > 1 ? 'They are' : 'It is'} needed before logbook transfer.</span></div>` : ''}</div>`,
    [
      { label: `${IC.eye} View Customer`, fn: async () => custOpen(cu.id) },
      { label: `${IC.tag} Start New Sale`, cls: 'primary red', fn: async () => custNewSale(cu) },
    ],
    'done-m'
  );
}

/* ---------- Customer Profile ---------- */
function viewCustomerView() {
  const cu = slCust(ui.custView);
  if (!cu) {
    setTimeout(() => (location.hash = '#/customers'), 0);
    return { title: 'Customer Profile', html: '' };
  }
  const x = custInfo(cu),
    pays = x.sales.flatMap((s) => s.payments.map((p) => ({ ...p, s }))).sort((a, b) => String(b.date).localeCompare(String(a.date)) || b.id - a.id),
    paid = sum(x.sales.map((s) => num(s.paid))),
    payable = sum(x.sales.map((s) => num(s.payable))),
    pct = payable ? Math.round((paid / payable) * 100) : 0,
    nextIns = x.sales.map((s) => [s, slInstallments(s).find((i) => !i.done)]).find((z) => z[1]),
    kv = (a, b) => (b ? `<div class="slkv"><small>${a}</small><b>${esc(b)}</b></div>` : ''),
    pref = { call: 'Call preferred', sms: 'SMS preferred', whatsapp: 'WhatsApp preferred' }[cu.contact_pref] || '',
    acts = [];
  x.sales.forEach((s) => {
    const c = car(s.car_id) || {};
    if (s.type === 'credit') acts.push([s.date + 'b', 'b', 'Installment plan started', `${s.credit_months} × ${KES(s.credit_monthly)}${s.sched && s.sched.dues[0] ? ' from ' + srcDate(s.sched.dues[0]).slice(0, 6) : ''}`]);
    acts.push([s.date + 'a', 'g', `Bought ${c.plate || 'a car'}`, `${SL_TYPE[s.type]} · ${s.ref}`]);
    s.payments.filter((p) => /booking|reserv/i.test(p.note || '')).forEach((p) => acts.push([p.date, 'o', `Reserved ${c.plate || ''}`, `Deposit ${KES(p.amount)}`]));
  });
  acts.push([String(cu.created_at).slice(0, 10), 'gray', 'Customer added', `By ${cu.by_name || slUser(cu.created_by)}`]);
  acts.sort((a, b) => b[0].localeCompare(a[0]));
  const docs = [
    cu.id_front && [`api/?r=customers.file&id=${cu.id}&kind=id_front`, 'ID (front)'],
    cu.id_back && [`api/?r=customers.file&id=${cu.id}&kind=id_back`, 'ID (back)'],
    cu.kra_file && [`api/?r=customers.file&id=${cu.id}&kind=kra_file`, 'KRA PIN certificate'],
    ...x.sales.filter((s) => s.agreement_file).map((s) => [`api/?r=sales.file&id=${s.id}`, s.agreement_name || `Sale agreement ${s.ref}`]),
  ].filter(Boolean);
  return {
    title: 'Customer Profile',
    badge: ` <span class="href">${esc(cu.ref)}</span>`,
    icon: IC.user,
    crumbs: [['customers', 'Customer Records']],
    crumb: esc(cu.name),
    sub: 'Details, cars bought, payments and documents for this customer.',
    head: `<button type="button" class="btn" id="cvEdit">${IC.edit} Edit</button><button type="button" class="btn" id="cvCall">${IC.chat} Contact</button><button type="button" class="btn red" id="cvSale">${IC.tag} New Sale</button>`,
    html: `<div class="ipick has slpick cvh">
        <div class="ipick-v"><span class="slav xl">${esc(initials(cu.name))}</span><div class="ipick-n"><b>${esc(cu.name)}</b><span>${esc(cu.phone || '')}${pref ? ' · ' + pref : ''}</span><small>Customer since ${srcDate(String(cu.created_at).slice(0, 10))}</small></div></div>
        <div class="ipick-i sli"><div><span>National ID:</span><b class="tag gr">${esc(cu.id_no || '—')}</b></div><div><span>KRA PIN:</span><b class="tag gr">${esc(cu.kra || 'Not given')}</b></div><div><span>Salesperson:</span><b class="tag gr">${esc(slUser(cu.salesperson_id))}</b></div></div>
        <div class="ipick-s2"><div class="cst"><b>Account Status</b><span class="pill ${CUST_ST[x.status][1]} big">${x.status === 'paid' ? IC.check : x.status === 'overdue' ? IC.warn : IC.clock}${CUST_ST[x.status][0]}</span><small>${x.owe ? `${esc(KES(x.owe))} · ${x.status === 'overdue' ? pl(x.lateDays, 'day') + ' late' : 'on schedule'}` : x.sales.length ? 'Nothing owed' : 'No purchase yet'}</small></div></div>
      </div>
      <div class="slg cvg">
        <div class="panel rh">${panelH(IC.user, 'Personal Details')}<div class="ipb">
          ${kv('Phone Number', cu.phone)}${kv('Alternative Phone', cu.phone2)}${kv('Email', cu.email)}${kv('Physical Address', [cu.address, cu.town].filter(Boolean).join(', '))}${kv('County', cu.county)}${kv('Postal Address', cu.postal)}${kv('Occupation', cu.occupation)}${kv('Company', cu.company)}${kv('Heard About Us', cu.heard_from)}
          ${cu.kin_name ? `<b>Next of Kin</b><div class="cukin"><b>${esc(cu.kin_name)}${cu.kin_relation ? ' · ' + esc(cu.kin_relation) : ''}</b><span>${esc(cu.kin_phone || '')}</span></div>` : ''}
          ${cu.notes ? `<div class="hint">${esc(cu.notes)}</div>` : ''}
        </div></div>
        <div class="panel rh">${panelH(IC.tag, 'Cars Bought & Activity')}<div class="ipb">
          <b>${x.sales.length ? `${pl(x.sales.length, 'car')} · ${esc(KES(x.total))} total` : 'No car bought yet'}</b>
          ${x.sales
            .map((s) => {
              const c = car(s.car_id) || {},
                ph = invPhoto(c, 'front');
              return `<a href="#" class="cucar" data-s="${s.id}"><span class="cucar-i">${ph ? `<img src="${ph.thumb}" alt="">` : IC.car}</span><span><b>${esc(c.plate || '—')}</b><em>${esc(invName(c))}${c.year ? ' · ' + c.year : ''}</em><u>${esc(s.ref)}</u></span><i class="pill ${s.type === 'cash' ? 'good' : s.type === 'bank' ? 'purple' : 'info'}">${SL_TYPE[s.type]}</i><small>Bought ${srcDate(s.date)}</small><strong>${esc(KES(s.price))}</strong></a>`;
            })
            .join('')}
          ${x.sales.length ? '' : `<div class="empty sm">Start a sale for ${esc(cu.name.split(' ')[0])} with <b>New Sale</b>.</div>`}
          <h4 class="vsub">Activity</h4><ol class="vtl">${acts.map(([d, c, t, sub]) => `<li class="${{ b: 'info', g: 'good', o: 'orange', gray: 'gray' }[c]}"><i></i><div><b>${esc(t)}</b><span>${esc(sub)}</span><small>${srcDate(d.slice(0, 10))}</small></div></li>`).join('')}</ol>
        </div></div>
        <div class="panel rh">${panelH(IC.wallet, 'Payments & Documents')}<div class="ipb">
          ${x.sales.length ? `<div class="pysum two"><div><small>Total paid</small><b class="g">${esc(KES(paid))}</b></div><div><small>Balance</small><b class="${x.owe ? 'r' : 'g'}">${esc(KES(x.owe))}</b></div><span class="pbar g"><i style="width:${pct}%"></i></span></div>` : ''}
          <div class="sfh2"><b>Payment History</b>${pays.length > 4 ? '<a href="#/payments" id="cvAllPay">View all</a>' : ''}</div>
          ${pays.slice(0, 4).map((p) => `<div class="slpay"><i>${IC.check}</i><div><b>${esc(slPayLabel(p.s, p))}</b><span>${esc(slMethod(p.method))} · ${srcDate(p.date)}</span></div><strong>${esc(KES(p.amount))}</strong><button type="button" class="ib sm" data-rc="${p.s.id}:${p.id}" title="Receipt">${IC.receipt}</button></div>`).join('') || '<div class="muted">No payments yet.</div>'}
          ${nextIns ? `<div class="slpay next ${nextIns[1].late ? 'late' : ''}"><i>${IC.clock}</i><div><b>Installment ${nextIns[1].n} of ${slInstallments(nextIns[0]).length}</b><span>Due ${srcDate(nextIns[1].due)}</span></div><strong>${esc(KES(nextIns[1].amt - nextIns[1].paid))}</strong></div>` : ''}
          <hr><b>Documents</b>
          ${docs.map(([u, n]) => `<div class="dfile"><i class="ftag">DOC</i><div><b>${esc(n)}</b></div><a class="ib" href="${u}" target="_blank" rel="noopener" title="View">${IC.eye}</a><a class="ib" href="${u}&download=1" title="Download">${IC.dl}</a></div>`).join('') || '<div class="muted">No documents yet. Add copies of the ID with Edit.</div>'}
        </div></div>
      </div>
      <div class="src-acts plain"><button type="button" class="btn big" id="cvBack">${IC.back} Back to Customers</button><span class="grow"></span><small class="muted">Added by <b>${esc(cu.by_name || slUser(cu.created_by))}</b> · ${srcWhen(cu.created_at)}</small></div>`,
    bind: () => {
      $('#cvBack').onclick = () => (location.hash = '#/customers');
      $('#cvEdit').onclick = () => custEdit(cu);
      $('#cvSale').onclick = () => custNewSale(cu);
      $('#cvCall').onclick = () => custContact(cu);
      $$('[data-s]').forEach(
        (a) =>
          (a.onclick = (e) => {
            e.preventDefault();
            slOpen(+a.dataset.s);
          })
      );
      $$('[data-rc]').forEach((b) => {
        const [sid, pid] = b.dataset.rc.split(':');
        b.onclick = () => slReceiptModal(slSale(sid), +pid);
      });
      if ($('#cvAllPay')) $('#cvAllPay').onclick = () => (ui.pyF = { q: cu.name });
    },
  };
}

/* ---------- Contact a customer (Figma 13, frame 06) ----------
   Opens the phone's own Call, SMS or WhatsApp app with the message ready. */
function custContact(cu) {
  if (!cu) return;
  const x = custInfo(cu),
    s = x.late[0] || x.sales.find((z) => num(z.balance) > 0),
    c = s ? car(s.car_id) || {} : null,
    first = cu.name.split(' ')[0],
    biz = App.business,
    pay = S().settings.pay_details ? ` Pay via ${S().settings.pay_details}.` : '',
    T = {
      overdue: s ? `Hello ${first}, this is ${biz}. Your balance of ${KES(s.balance)} for ${c.plate} was due on ${srcDate(s.next_due)}. Kindly pay at your earliest.${pay} Thank you.` : '',
      reminder: s ? `Hello ${first}, this is ${biz}. A friendly reminder that ${s.type === 'credit' ? `your installment of ${KES(s.credit_monthly)}` : `your balance of ${KES(s.balance)}`} for ${c.plate} is due on ${srcDate(s.next_due)}.${pay} Thank you.` : '',
      thanks: `Hello ${first}, thank you for choosing ${biz}. We are here if you need anything for your car.`,
      stock: `Hello ${first}, this is ${biz}. We have new cars in the yard that may suit you. Call or visit us to view them.`,
    },
    saved = (cfg('templates').list || []).reduce((o, t) => ((o[t.k] = t.body), o), {}),
    prof = cfg('profile'),
    fillT = (b) =>
      b
        .replace(/\{first_name\}/g, first)
        .replace(/\{amount_due\}|\{amount\}|\{balance\}/g, s ? KES(s.type === 'credit' && !x.late.length ? s.credit_monthly : s.balance) : '')
        .replace(/\{car_reg\}/g, c ? c.plate || '' : '')
        .replace(/\{due_date\}/g, s && s.next_due ? srcDate(s.next_due) : '')
        .replace(/\{sale_no\}/g, s ? s.ref.replace(/-/g, '') : '')
        .replace(/\{paybill\}/g, prof.paybill || '')
        .replace(/\{yard_phone\}/g, prof.phone || S().settings.phone || '')
        .replace(/\{business\}/g, biz)
        .replace(/\{receipt_no\}/g, ''),
    _t = Object.keys(T).forEach((k) => saved[k] && (s || k === 'thanks' || k === 'stock') && (T[k] = fillT(saved[k]))),
    tpls = [s && x.late.length && ['overdue', 'Overdue payment reminder'], s && ['reminder', 'Payment due reminder'], ['thanks', 'Thank you'], ['stock', 'New stock alert'], ['own', 'Write my own']].filter(Boolean),
    phone = (cu.phone || '').replace(/\s/g, ''),
    e164 = phone.replace(/^0/, '254').replace(/^\+/, ''),
    bg = modal(
      `<span class="mh-ic">${IC.chat}</span><span class="mh-t"><b>Contact ${esc(cu.name)} ${x.status === 'overdue' ? '<span class="pill orange sm">Overdue</span>' : ''}</b><small>${esc(cu.phone || '')} · ${esc(cu.ref)}${cu.contact_pref ? ' · prefers ' + { call: 'calls', sms: 'SMS', whatsapp: 'WhatsApp' }[cu.contact_pref] : ''}</small></span>`,
      `${s ? `<div class="pymiss ${x.late.length ? '' : 'info'}">${IC.car}<span><b>${esc(s.ref)}</b> · ${esc(c.plate || '')} ${esc(invName(c))}<br><small>${s.next_due ? (x.late.length ? 'Payment was due ' : 'Next payment due ') + srcDate(s.next_due) : ''}</small></span><b>${esc(KES(s.balance))}${x.late.length ? `<small>${pl(x.lateDays, 'day')} late</small>` : ''}</b></div>` : ''}
      <div class="ctw"><b>Contact by</b><div class="ctby">${[['call', IC.phone, 'Call', 'Opens phone dialer'], ['sms', IC.mail, 'SMS', 'Send text message'], ['whatsapp', IC.chat, 'WhatsApp', 'Opens WhatsApp chat']].map(([k, ic, l, d]) => `<label class="${(cu.contact_pref || 'sms') === k ? 'on' : ''}"><input type="radio" name="ctBy" value="${k}" ${(cu.contact_pref || 'sms') === k ? 'checked' : ''}>${ic}<span><b>${l}</b><small>${d}</small></span></label>`).join('')}</div></div>
      <div class="sg2 pyf"><label class="field"><span>Message Template</span><select id="ctT">${tpls.map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select></label><label class="field"><span>Send To</span><select id="ctTo">${[cu.phone, cu.phone2].filter(Boolean).map((p) => `<option>${esc(p)}</option>`).join('')}</select></label></div>
      <label class="field ctm"><span>Message <small class="muted" id="ctN"></small></span><textarea id="ctMsg" rows="5"></textarea></label>`,
      [
        { label: 'Cancel', cls: 'f-left' },
        { label: `${IC.phone} Call Now`, fn: async (bg) => ((location.href = 'tel:' + $('#ctTo', bg).value.replace(/\s/g, '')), false) },
        {
          label: `${IC.send} Send Message`,
          cls: 'primary red',
          fn: async (bg) => {
            const msg = $('#ctMsg', bg).value.trim(),
              to = $('#ctTo', bg).value.replace(/\s/g, ''),
              by = $('[name="ctBy"]:checked', bg).value;
            if (!msg) throw new Error('Write the message first.');
            if (by === 'whatsapp') window.open(`https://wa.me/${to.replace(/^0/, '254').replace(/^\+/, '')}?text=${encodeURIComponent(msg)}`, '_blank', 'noopener');
            else if (by === 'call') location.href = 'tel:' + to;
            else location.href = `sms:${to}?body=${encodeURIComponent(msg)}`;
          },
        },
      ],
      'wide pym'
    );
  const fill = () => {
    const k = $('#ctT', bg).value;
    if (k !== 'own') $('#ctMsg', bg).value = T[k] || '';
    count();
  };
  const count = () => {
    const n = $('#ctMsg', bg).value.length;
    $('#ctN', bg).textContent = `${n} / ${Math.max(1, Math.ceil(n / 160)) * 160} characters · ${Math.max(1, Math.ceil(n / 160))} SMS`;
  };
  $('#ctT', bg).onchange = fill;
  $('#ctMsg', bg).oninput = count;
  $$('[name="ctBy"]', bg).forEach((r) => (r.onchange = () => $$('.ctby label', bg).forEach((l) => l.classList.toggle('on', l.contains($('[name="ctBy"]:checked', bg))))));
  fill();
  void e164;
}
