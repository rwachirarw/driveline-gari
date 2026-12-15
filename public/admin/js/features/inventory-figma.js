'use strict';

/* ================= INVENTORY (Figma "Inventory", Nov 2026) =================
   Inventory Dashboard, Inventory Records, Add Inspection and Update Status, plus the Vehicle
   Details and Inspection Details pages. Cars come into stock from approved sourcing records as Pending Inspection;
   an inspection that passes lets the car be made Available. */

const INV_STAGE = {
  available: ['Available', 'good', IC.check, 'Passed the required checks and is available for sale.'],
  pending: ['Pending Inspection', 'warn', IC.clock, 'Sourced, but the physical inspection is not completed.'],
  attention: ['Needs Attention', 'orange', IC.warn || IC.info, 'Inspected, but problems were found that must be fixed.'],
  reserved: ['Reserved', 'info', IC.cal, 'Reserved for a potential customer.'],
  sold: ['Sold', 'purple', IC.tag, 'Sold through the Sales module.'],
  unavailable: ['Unavailable', 'bad', IC.x, 'Temporarily unavailable for sale.'],
  withdrawn: ['Withdrawn', 'gray', IC.x, 'Third-party owner has withdrawn the vehicle.'],
};
const INV_COND = { excellent: 'Excellent', good: 'Good', fair: 'Fair', poor: 'Poor' };
const INV_ITEMS = [
  ['wheel', 'Wheel Check', IC.car, [['available', 'Available'], ['not_available', 'Not Available']]],
  ['spanner', 'Wheel Spanner', IC.x, [['available', 'Available'], ['not_available', 'Not Available']]],
  ['spare', 'Spare Wheel', IC.car, [['available', 'Available'], ['not_available', 'Not Available']]],
  ['battery', 'Battery', IC.bolt, [['good', 'Good'], ['fair', 'Fair'], ['faulty', 'Faulty']]],
  ['radio', 'Radio', IC.chat || IC.list, [['normal', 'Normal'], ['screen', 'Screen'], ['screen_normal', 'Screen-Normal'], ['double_screen', 'Double Screen'], ['system', 'System']]],
  ['logbook', 'Logbook', IC.book || IC.doc, [['with_us', 'With Us'], ['not_received', 'Not yet Received']]],
];
const INV_ANGLES = [
  ['front', 'Front'],
  ['back', 'Back'],
  ['interior', 'Interior'],
  ['left', 'Left'],
  ['right', 'Right'],
  ['engine', 'Engine'],
];

const invCars = () => S().cars;
const invInspections = (carId) => (S().inspections || []).filter((x) => x.car_id === carId);
const invLast = (c) => (S().inspections || []).find((x) => x.car_id === c.id) || null;
function invStage(c) {
  if (c.status === 'prep') {
    const l = invLast(c);
    return l && l.result === 'attention' ? 'attention' : 'pending';
  }
  return INV_STAGE[c.status] ? c.status : 'pending';
}
const invPill = (k, cls = '') => {
  const [l, c, ic] = INV_STAGE[k];
  return `<span class="pill ${c} ${cls}">${ic}${l}</span>`;
};
const invDays = (c) =>
  c.in_date ? Math.max(0, Math.round((D(S().today) - D(c.in_date)) / 864e5)) : null;
const invSrc = (c) => srcList().find((r) => r.car_id === c.id) || null;
const invOwn = (c) => (c.ownership === 'consignment' ? 'Third-Party' : 'Yard-Owned');
const invOwnPill = (c) =>
  `<span class="pill ${c.ownership === 'consignment' ? 'own-t' : 'own-y'}">${invOwn(c)}</span>`;
const invLocPill = (c) =>
  `<span class="pill ${c.location === 'offsite' ? 'loc-o' : 'loc-y'}">${c.location === 'offsite' ? IC.pin : IC.car}${c.location === 'offsite' ? 'Offsite' : 'In Yard'}</span>`;
const invKm = (c) => (c.mileage != null ? `${K(c.mileage)} km` : 'Not recorded');
const invName = (c) => [c.make, c.model].filter(Boolean).join(' ') || 'Vehicle';
const invPhoto = (c, angle) =>
  (c.photos || []).find((p) => (angle ? p.angle === angle : true)) || null;
const invCanInspect = (c) => c.status !== 'sold';
const invNeedsInspect = (c) => ['pending', 'attention'].includes(invStage(c));

/* ---------- Inventory Dashboard ---------- */
const INV_PERIODS = { month: 'This Month', last: 'Last Month', quarter: 'Last 3 Months', year: 'This Year' };
function invRange(k) {
  const t = S().today,
    m = t.slice(0, 7),
    end = (p) => {
      const d = new Date(+p.slice(0, 4), +p.slice(5, 7), 0);
      return `${p}-${String(d.getDate()).padStart(2, '0')}`;
    };
  if (k === 'last') {
    const p = addMonthsP(m, -1);
    return [p + '-01', end(p)];
  }
  if (k === 'quarter') return [addMonthsP(m, -2) + '-01', end(m)];
  if (k === 'year') return [t.slice(0, 4) + '-01-01', t.slice(0, 4) + '-12-31'];
  return [m + '-01', end(m)];
}
function viewInventory() {
  const per = ui.invPer || 'month',
    [from, to] = invRange(per),
    cars = invCars(),
    n = (k) => cars.filter((c) => invStage(c) === k).length,
    total = cars.length,
    pct = (x) => (total ? ((x / total) * 100).toFixed(1) : '0.0') + '%',
    third = cars.filter((c) => c.ownership === 'consignment').length,
    yard = total - third,
    off = cars.filter((c) => c.location === 'offsite').length,
    inY = total - off,
    stock = cars.filter((c) => c.status !== 'sold'),
    ages = stock.map(invDays).filter((x) => x != null),
    avg = ages.length ? Math.round(sum(ages) / ages.length) : 0,
    bucket = [0, 0, 0, 0];
  ages.forEach((d) => bucket[d <= 15 ? 0 : d <= 30 ? 1 : d <= 60 ? 2 : 3]++);
  const order = ['available', 'sold', 'pending', 'reserved', 'attention', 'unavailable', 'withdrawn'],
    colors = { available: '#1e8e3e', sold: '#d93025', pending: '#f2b705', reserved: '#3b82f6', attention: '#f97316', unavailable: '#9ca3af', withdrawn: '#6b7280' },
    shown = order.filter((k) => n(k) || ['available', 'sold', 'pending', 'reserved', 'attention'].includes(k)),
    bar = (label, v, color, light) =>
      `<div class="obar"><div class="obar-t"><span>${label}</span><b>${v} · ${pct(v)}</b></div><div class="obar-b" style="background:${light}"><i style="width:${total ? (v / total) * 100 : 0}%;background:${color}"></i></div></div>`,
    acts = invActivity().slice(0, 5),
    tileF = (cls, ic, l, v) =>
      `<div class="stile ${cls}"><span class="stile-ic">${ic}</span><div><span>${l}</span><b>${v}</b></div></div>`;
  return {
    title: 'Vehicle Inventory Dashboard',
    crumb: 'Inventory Dashboard',
    icon: IC.target,
    sub: 'A quick overview of vehicles, inspections and availability.',
    head: `<label class="per per2">${IC.cal}<span><select id="invPer" aria-label="Period">${Object.entries(INV_PERIODS)
      .map(([k, l]) => `<option value="${k}" ${k === per ? 'selected' : ''}>${l}</option>`)
      .join('')}</select><small>${srcDate(from)} – ${srcDate(to)}</small></span></label>`,
    html: `<div class="stiles">
        ${tileF('s-red', IC.car, 'Total Vehicles', total)}
        ${tileF('s-green', IC.check, 'Available', n('available'))}
        ${tileF('s-amber', IC.clock, 'Pending Inspection', n('pending'))}
        ${tileF('s-blue', IC.cal, 'Reserved', n('reserved'))}
        ${tileF('s-purple', IC.tag, 'Sold', n('sold'))}
      </div>
      <div class="sdash">
        <div class="panel">${panelH(IC.pie, 'Vehicles by Status')}<div class="vbs"><div class="donut"><canvas id="invSt"></canvas><div class="donut-c"><b>${total}</b><span>Vehicles</span></div></div>
          <ul class="vlg">${shown.map((k) => `<li><i style="background:${colors[k]}"></i><span>${INV_STAGE[k][0]}</span><b>${n(k)}</b><em>${pct(n(k))}</em></li>`).join('')}</ul></div></div>
        <div class="panel">${panelH(IC.people, 'Ownership &amp; Location')}<div class="obars"><small>OWNERSHIP</small>${bar('Yard-Owned', yard, '#7c3aed', '#ede9fe')}${bar('Third-Party', third, '#a78bfa', '#ede9fe')}<hr><small>LOCATION</small>${bar('In Yard', inY, '#a3141c', '#fde2e2')}${bar('Offsite – With Owner', off, '#f08080', '#fde2e2')}</div></div>
        <div class="panel">${panelH(IC.clock, 'Stock Aging')}<p class="muted sa-avg">Average: ${pl(avg, 'day')} in stock</p><div class="chart-box sm"><canvas id="invAge"></canvas></div></div>
      </div>
      <div class="sdash">
        <div class="panel">${panelH(IC.trend, 'Recent Activity')}${acts.length ? `<ul class="ract">${acts.map((a) => `<li data-car="${a.car}"><span class="ra-ic ${a.cls}">${a.ic}</span><div><b>${a.text}</b><span>${esc(a.when)}</span></div></li>`).join('')}</ul><a class="plink ra-all" href="#/inventory-records">View all activity →</a>` : '<div class="empty">No inventory activity yet.</div>'}</div>
        <div class="panel">${panelH(IC.bolt, 'Quick Actions')}<div class="qa4">
          <a href="#/inventory-inspect" class="hot" data-new>${IC.clipCheck}<span>Add Inspection</span></a>
          <a href="#/inventory-records">${IC.list}<span>Inventory Records</span></a>
          <a href="#/inventory-status" data-new>${IC.refresh}<span>Update Status</span></a>
          <a href="#/sourcing-add" id="invAddSrc">${IC.car}<span>Add Sourced Vehicle</span></a></div></div>
        <div class="panel">${panelH(IC.trend, 'Inspections Completed')}<div class="chart-box sm"><canvas id="invIns"></canvas></div></div>
      </div>`,
    bind: () => {
      $('#invPer').onchange = (e) => {
        ui.invPer = e.target.value;
        render();
      };
      $('#invAddSrc').onclick = () => (ui.src = null);
      $$('[data-new]').forEach((a) => (a.onclick = () => (ui.invCar = null)));
      $$('[data-car]').forEach((li) => (li.onclick = () => invView(car(li.dataset.car))));
      if (!window.Chart) return;
      const data = shown.map(n);
      charts.push(
        new Chart($('#invSt'), {
          type: 'doughnut',
          data: { datasets: [{ data: data.some(Boolean) ? data : [1], backgroundColor: data.some(Boolean) ? shown.map((k) => colors[k]) : ['#eceef1'], borderWidth: 2, borderColor: '#fff' }] },
          options: { cutout: '58%', maintainAspectRatio: false, plugins: { legend: { display: false } } },
        })
      );
      charts.push(
        new Chart($('#invAge'), {
          type: 'bar',
          data: { labels: ['0–15', '16–30', '31–60', '60+'], datasets: [{ data: bucket, backgroundColor: ['#16a34a', '#84cc16', '#facc15', '#dc2626'], borderRadius: 2, maxBarThickness: 34 }] },
          options: {
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: { y: { display: false, beginAtZero: true }, x: { grid: { display: false }, title: { display: true, text: 'Days in stock', font: { size: 10 } } } },
          },
        })
      );
      // inspections completed: running total over the period
      const days = [];
      for (let d = D(from); d <= D(to) && d <= D(S().today); d = new Date(d.getTime() + 864e5))
        days.push(d.toISOString().slice(0, 10));
      const ins = (S().inspections || []).filter((x) => x.date >= from && x.date <= to);
      let run = 0;
      const cum = days.map((d) => (run += ins.filter((x) => x.date === d).length));
      charts.push(
        new Chart($('#invIns'), {
          type: 'line',
          data: {
            labels: days.map((d) => `${d.slice(8)} ${srcMonth(d.slice(0, 7)).slice(0, 3)}`),
            datasets: [{ data: cum, borderColor: '#e02424', backgroundColor: 'rgba(224,36,36,0.12)', fill: true, pointRadius: 2, tension: 0.2 }],
          },
          options: {
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: { y: { beginAtZero: true, ticks: { precision: 0 } }, x: { grid: { display: false }, ticks: { maxTicksLimit: 4 } } },
          },
        })
      );
    },
  };
}
/** Inspections and status changes, newest first. */
function invActivity() {
  const out = [];
  (S().inspections || []).forEach((x) => {
    const c = car(x.car_id);
    if (!c) return;
    out.push({
      car: c.id,
      at: x.created_at || x.date,
      ic: IC.clipCheck,
      cls: x.result === 'passed' ? 'ok' : 'att',
      text: `${esc(c.plate || invName(c))} ${x.result === 'passed' ? `inspection passed (${x.ref})` : 'inspected – Needs Attention'}`,
    });
  });
  (S().status_log || []).forEach((x) => {
    const c = car(x.car_id);
    if (!c) return;
    const lbl = INV_STAGE[x.to] ? INV_STAGE[x.to][0] : x.to;
    out.push({
      car: c.id,
      at: x.at,
      ic: x.to === 'reserved' ? IC.edit : x.to === 'available' ? IC.plus : IC.refresh,
      cls: x.to === 'available' ? 'ok' : x.to === 'reserved' ? '' : 'att',
      text:
        x.to === 'reserved' && x.remarks
          ? `${esc(c.plate || invName(c))} reserved – ${esc(x.remarks)}`
          : `${esc(c.plate || invName(c))} status changed to ${lbl}`,
    });
  });
  invCars()
    .filter((c) => c.status === 'sold' && c.sold_date)
    .forEach((c) => out.push({ car: c.id, at: c.sold_date + ' 12:00:00', ic: IC.tag, cls: 'att', text: `${esc(c.plate || invName(c))} marked as Sold` }));
  out.sort((a, b) => String(b.at).localeCompare(String(a.at)));
  out.forEach((a) => {
    const d = String(a.at).slice(0, 10);
    a.when = d === S().today ? `Today, ${srcWhen(a.at).split(', ')[1] || ''}` : srcWhen(a.at);
  });
  return out;
}

/* ---------- Inventory Records ---------- */
const INV_PER_PAGE = 10;
function invFiltered() {
  const F = ui.invF || {},
    q = (F.q || '').toLowerCase().trim();
  return invCars().filter(
    (c) =>
      (!F.st || invStage(c) === F.st) &&
      (!F.own || c.ownership === F.own) &&
      (!F.loc || c.location === F.loc) &&
      (!q ||
        [c.plate, c.stock_no, c.make, c.model, (invSrc(c) || {}).ref]
          .join(' ')
          .toLowerCase()
          .includes(q))
  );
}
function viewInventoryRecords() {
  const F = ui.invF || {},
    cars = invCars(),
    n = (k) => cars.filter((c) => invStage(c) === k).length,
    list = invFiltered(),
    pages = Math.max(1, Math.ceil(list.length / INV_PER_PAGE)),
    page = Math.min(ui.invPage || 1, pages),
    shown = list.slice((page - 1) * INV_PER_PAGE, page * INV_PER_PAGE),
    chip = (k, l, cnt) =>
      `<button type="button" class="chip${(F.st || '') === k ? ' on' : ''}" data-st="${k}">${l} <b>${cnt}</b></button>`,
    tileF = (cls, ic, l, v) =>
      `<div class="stile ${cls}"><span class="stile-ic">${ic}</span><div><span>${l}</span><b>${v}</b></div></div>`,
    extra = ['unavailable', 'withdrawn'].filter((k) => n(k));
  return {
    title: 'Inventory Records',
    icon: IC.target,
    sub: 'Every sourced vehicle in stock, its inspection result and sales status.',
    head: `<button type="button" class="btn" id="invExp">${IC.dl} Export</button><a class="btn red" href="#/inventory-inspect" id="invNewI">${IC.plus} Add Inspection</a>`,
    html: `<div class="stiles">
        ${tileF('s-red', IC.car, 'Total Vehicles', cars.length)}
        ${tileF('s-green', IC.check, 'Available', n('available'))}
        ${tileF('s-amber', IC.clock, 'Pending Inspection', n('pending'))}
        ${tileF('s-blue', IC.cal, 'Reserved', n('reserved'))}
        ${tileF('s-purple', IC.tag, 'Sold', n('sold'))}
      </div>
      <div class="panel ifl"><div class="chips">${chip('', 'All', cars.length)}${chip('available', 'Available', n('available'))}${chip('pending', 'Pending Inspection', n('pending'))}${chip('reserved', 'Reserved', n('reserved'))}${chip('sold', 'Sold', n('sold'))}${chip('attention', 'Needs Attention', n('attention'))}${extra.map((k) => chip(k, INV_STAGE[k][0], n(k))).join('')}</div>
        <form id="invQ" class="qbox iq">${IC.search}<input type="search" id="invQi" value="${esc(F.q || '')}" placeholder="Search reg. / stock no."></form>
        <button type="button" class="btn" id="invMore" aria-expanded="${!!ui.invMore}">${IC.filter || IC.list} More filters</button>
        ${ui.invMore ? `<div class="imore"><label class="ff"><span>Ownership</span><select id="invOwn"><option value="">All</option><option value="yard" ${F.own === 'yard' ? 'selected' : ''}>Yard-Owned</option><option value="consignment" ${F.own === 'consignment' ? 'selected' : ''}>Third-Party</option></select></label><label class="ff"><span>Location</span><select id="invLoc"><option value="">All</option><option value="yard" ${F.loc === 'yard' ? 'selected' : ''}>In Yard</option><option value="offsite" ${F.loc === 'offsite' ? 'selected' : ''}>Offsite</option></select></label></div>` : ''}
      </div>
      <div class="panel">${panelH(IC.car, 'Vehicles in Inventory', '<span class="muted">Sorted by date added (newest first)</span>')}
        ${
          shown.length
            ? `<div class="tbl-wrap"><table class="tbl srct invt"><thead><tr><th>Vehicle</th><th>Stock / Sourcing Ref</th><th>Ownership</th><th>Location</th><th>Inspection</th><th>Sales Status</th><th class="c">Actions</th></tr></thead><tbody>${shown
                .map((c) => {
                  const st = invStage(c),
                    l = invLast(c),
                    s = invSrc(c),
                    d = invDays(c),
                    isNew = d != null && d <= 7 && c.status !== 'sold';
                  return `<tr class="${isNew ? 'new' : ''}"><td><span class="vcell"><i>${IC.car}</i><span><b>${esc(c.plate || '—')}</b>${isNew ? ' <em class="newb">NEW</em>' : ''}<div class="muted">${esc(invName(c))} · ${invKm(c)}</div></span></span></td>
                  <td class="nw"><a href="#" class="sref" data-view="${c.id}">${esc(c.stock_no || '—')}</a><div class="muted">${esc(s ? s.ref : '—')}</div></td>
                  <td>${invOwnPill(c)}</td><td>${invLocPill(c)}</td>
                  <td class="c">${l ? `<span class="pill ${l.result === 'passed' ? 'good' : 'orange'}">${l.result === 'passed' ? 'Passed' : 'Needs Attention'}</span><div class="muted sm">Condition: <b class="${l.result === 'passed' ? 'okc' : 'attc'}">${INV_COND[l.condition] || '—'}</b></div>` : `<span class="pill warn">Pending</span><div class="muted sm">Not inspected yet</div>`}</td>
                  <td class="c">${invPill(st, 'dot')}<div class="muted sm">${c.status === 'sold' ? `Sold ${srcDate(c.sold_date)}` : d != null ? `${pl(d, 'day')} in stock` : ''}</div></td>
                  <td class="nw c"><span class="iacts"><button type="button" class="ib" data-view="${c.id}" title="View vehicle" aria-label="View ${esc(c.plate || '')}">${IC.eye}</button><button type="button" class="ib ${invNeedsInspect(c) ? 'warnb' : ''}" data-insp="${c.id}" ${invCanInspect(c) ? '' : 'disabled'} title="Inspect" aria-label="Inspect ${esc(c.plate || '')}">${IC.clipCheck}</button><button type="button" class="ib" data-stat="${c.id}" ${c.status === 'sold' ? 'disabled' : ''} title="Update status" aria-label="Update status of ${esc(c.plate || '')}">${IC.refresh}</button></span></td></tr>`;
                })
                .join('')}</tbody></table></div>`
            : `<div class="empty">${cars.length ? 'No vehicles match these filters.' : 'No vehicles in stock yet. Approved sourced vehicles appear here as Pending Inspection.'}</div>`
        }
        ${list.length ? invPager(list.length, page, pages) : ''}
      </div>`,
    bind: () => {
      $$('[data-st]').forEach(
        (b) =>
          (b.onclick = () => {
            ui.invF = { ...(ui.invF || {}), st: b.dataset.st };
            ui.invPage = 1;
            render();
          })
      );
      $('#invQ').onsubmit = (e) => {
        e.preventDefault();
        ui.invF = { ...(ui.invF || {}), q: $('#invQi').value };
        ui.invPage = 1;
        render();
      };
      $('#invQi').addEventListener('search', () => $('#invQ').requestSubmit());
      $('#invMore').onclick = () => {
        ui.invMore = !ui.invMore;
        render();
      };
      ['#invOwn', '#invLoc'].forEach((id) => {
        if ($(id))
          $(id).onchange = () => {
            ui.invF = { ...(ui.invF || {}), own: $('#invOwn').value, loc: $('#invLoc').value };
            ui.invPage = 1;
            render();
          };
      });
      $('#invNewI').onclick = () => (ui.invCar = null);
      $('#invExp').onclick = () => invExport(list);
      $$('[data-pg]').forEach(
        (b) =>
          (b.onclick = () => {
            ui.invPage = +b.dataset.pg;
            render();
          })
      );
      invBindActions();
    },
  };
}
function invPager(total, page, pages) {
  const nums = [];
  for (let p = 1; p <= pages; p++)
    if (p === 1 || p === pages || Math.abs(p - page) <= 2) nums.push(p);
    else if (nums[nums.length - 1] !== '…') nums.push('…');
  return `<div class="spager"><span>Showing <b>${(page - 1) * INV_PER_PAGE + 1} – ${Math.min(total, page * INV_PER_PAGE)}</b> of <b>${total}</b> vehicles</span>
    <span class="ilegend"><span>${IC.eye} View vehicle</span><span>${IC.clipCheck} Inspect (red = needs inspection)</span><span>${IC.refresh} Update status</span></span>
    <div class="pg"><button type="button" data-pg="${page - 1}" ${page === 1 ? 'disabled' : ''} aria-label="Previous page">${IC.chevL}</button>${nums.map((p) => (p === '…' ? '<span>…</span>' : `<button type="button" data-pg="${p}" class="${p === page ? 'on' : ''}">${p}</button>`)).join('')}<button type="button" data-pg="${page + 1}" ${page === pages ? 'disabled' : ''} aria-label="Next page">${IC.chevR}</button></div></div>`;
}
function invBindActions() {
  $$('[data-view]').forEach(
    (b) =>
      (b.onclick = (e) => {
        e.preventDefault();
        invView(car(b.dataset.view));
      })
  );
  const from = currentView() === 'inventory-records' ? 'records' : null;
  $$('[data-insp]').forEach((b) => (b.onclick = (e) => (e.preventDefault(), invGo('inventory-inspect', +b.dataset.insp, from))));
  $$('[data-stat]').forEach((b) => (b.onclick = (e) => (e.preventDefault(), invGo('inventory-status', +b.dataset.stat, from))));
}
function invGo(view, carId, from) {
  ui.invCar = carId || null;
  ui.invFrom = from || null;
  ui.invForm = null;
  ui.invNew = '';
  ui.invKeep = null;
  if (location.hash === '#/' + view) render();
  else location.hash = '#/' + view;
}
function invExport(list) {
  const cell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`,
    rows = [['Reg. no.', 'Make', 'Model', 'Year', 'Odometer (km)', 'Stock no.', 'Sourcing ref', 'Ownership', 'Location', 'Inspection', 'Condition', 'Status', 'In stock since', 'Days in stock']];
  list.forEach((c) => {
    const l = invLast(c);
    rows.push([c.plate, c.make, c.model, c.year, c.mileage, c.stock_no, (invSrc(c) || {}).ref, invOwn(c), c.location === 'offsite' ? 'Offsite' : 'In Yard', l ? (l.result === 'passed' ? 'Passed' : 'Needs Attention') : 'Pending', l ? INV_COND[l.condition] : '', INV_STAGE[invStage(c)][0], c.in_date, invDays(c)]);
  });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['﻿' + rows.map((r) => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv' }));
  a.download = `inventory-${S().today}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

/* ---------- shared bits for inspections (Figma update, 30 Nov 2026) ---------- */
const INV_FUEL = [
  ['empty', 'Empty'],
  ['quarter', '1/4 Tank'],
  ['half', '1/2 Tank'],
  ['three_q', '3/4 Tank'],
  ['full', 'Full'],
];
const invFuel = (k) => (INV_FUEL.find((x) => x[0] === k) || [])[1] || '—';
/* colour of an answer: green = fine, amber = fair, red = missing or faulty, blue = information only */
const INV_TONE = {
  available: 'ok', good: 'ok', excellent: 'ok', with_us: 'ok', fair: 'mid', poor: 'no', not_available: 'no', faulty: 'no',
  normal: 'info', screen: 'info', screen_normal: 'info', double_screen: 'info', system: 'info', not_received: 'gray',
};
const invTone = (v) => INV_TONE[v] || '';
const invOpt = (k, v) => {
  const it = INV_ITEMS.find((x) => x[0] === k),
    o = it && it[3].find((x) => x[0] === v);
  return o ? o[1] : '—';
};
const invChip = (k, v) => `<span class="ichip ${invTone(v)}">${esc(invOpt(k, v))}</span>`;
const invCondDot = (v) => (v ? `<span class="icond ${invTone(v)}"><i></i>${INV_COND[v] || v}</span>` : '—');
/** What an inspection found wrong, in the words shown on the success window and records. */
function invIssues(cond, ch) {
  const out = [];
  if (cond === 'fair' || cond === 'poor') out.push(`Condition ${INV_COND[cond].toLowerCase()}`);
  if (ch.wheel === 'not_available') out.push('Wheel check failed');
  if (ch.spanner === 'not_available') out.push('No wheel spanner');
  if (ch.spare === 'not_available') out.push('No spare wheel');
  if (ch.battery === 'faulty') out.push('Battery faulty');
  else if (ch.battery === 'fair') out.push('Battery fair');
  return out;
}
const invClock = (dt) => {
  const d = new Date(String(dt).replace(' ', 'T'));
  return isNaN(d) ? '' : d.toLocaleTimeString('en-KE', { hour: 'numeric', minute: '2-digit' });
};
const invWhen = (dt) => (dt ? `${srcDate(String(dt).slice(0, 10))}${String(dt).length > 10 ? ', ' + invClock(dt) : ''}` : '—');
const invSize = (b) => (b == null ? '' : b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);
const invIns = (id) => (S().inspections || []).find((x) => x.id === +id) || null;
const invPhotoCount = (c) => INV_ANGLES.filter(([k]) => invPhoto(c, k)).length;

/* inspection drafts are kept in this browser, per vehicle, until saved (photos and files are not) */
const invDraftKey = (id) => `dl.inspDraft.${id}`;
function invDraftGet(id) {
  try {
    return JSON.parse(localStorage.getItem(invDraftKey(id)) || 'null');
  } catch (e) {
    return null;
  }
}
function invDraftPut(f) {
  if (!f.car || f.edit) return;
  f.saved = new Date().toISOString();
  try {
    localStorage.setItem(invDraftKey(f.car), JSON.stringify({ d: f.d, at: f.saved }));
  } catch (e) {}
}
function invDraftDrop(id) {
  try {
    localStorage.removeItem(invDraftKey(id));
  } catch (e) {}
}

/* ---------- the vehicle picker shared by Add Inspection and Update Status ---------- */
function invPicker(c, opts) {
  const list = invCars().filter(opts.filter),
    photo = c && invPhoto(c, 'front');
  return `<div class="ipick ${c ? 'has' : 'none'}${opts.err ? ' bad' : ''}">
    <div class="ipick-v">${photo ? `<img src="${photo.thumb}" alt="">` : `<span class="ph">${IC.car}<small>${c ? 'Vehicle photo' : 'No vehicle<br>selected'}</small></span>`}
      ${
        c
          ? `<div class="ipick-n"><b>${esc(c.plate || '—')}</b><span>${esc(invName(c))}</span><small>Year: ${c.year || '—'}</small>${opts.badge ? `<em class="ipick-b">${opts.badge}</em>` : opts.fixed ? '' : '<a href="#" id="invChange">Change vehicle</a>'}</div>`
          : `<label class="ipick-s"><span>Vehicle <i class="req">*</i></span><span class="qbox">${IC.search}<input id="invPick" list="invPickL" placeholder="Search reg. no. or select…" value="" autocomplete="off"></span><datalist id="invPickL">${list.map((x) => `<option value="${esc(`${x.plate || ''} · ${invName(x)}`)}" label="${esc(`${x.stock_no || ''} · ${INV_STAGE[invStage(x)][0]}`)}">`).join('')}</datalist><span class="ipick-row">${opts.err ? `<small class="ferr">${IC.info} ${opts.err}</small>` : '<span></span>'}${opts.hint ? `<small class="ipick-h">${opts.hint}</small>` : ''}</span></label>`
      }
    </div>
    <div class="ipick-i"><div>${IC.tag}<span>Sourcing Reference:</span>${c && invSrc(c) ? `<b class="ref">${esc(invSrc(c).ref)}</b>` : '<b class="nil">—</b>'}</div>
      <div>${IC.people}<span>Ownership:</span>${c ? `<b class="tag">${invOwn(c)}</b>` : '<b class="nil">—</b>'}</div>
      <div>${IC.pin}<span>Location:</span>${c ? `<b class="tag ${c.location === 'offsite' ? 'off' : ''}">${c.location === 'offsite' ? 'Offsite' : 'In Yard'}</b>` : '<b class="nil">—</b>'}</div></div>
    <div class="ipick-s2">${opts.status}</div></div>`;
}
function invBindPicker(filter, onPick) {
  const inp = $('#invPick');
  if (inp)
    inp.onchange = () => {
      const v = inp.value.trim().toLowerCase(),
        c = invCars()
          .filter(filter)
          .find((x) => `${x.plate || ''} · ${invName(x)}`.toLowerCase() === v || (x.plate || '').toLowerCase() === v || (x.stock_no || '').toLowerCase() === v);
      if (c) onPick(c);
    };
  if ($('#invChange'))
    $('#invChange').onclick = (e) => {
      e.preventDefault();
      onPick(null);
    };
}
const invHeadNote = (txt) => `<span class="ihnote">${txt}</span>`;

/* ---------- Add Inspection (also Edit Inspection) ---------- */
const INV_ERR = {
  car: 'Select a vehicle to inspect',
  date: 'Choose the inspection date',
  inspector_id: 'Select an inspector',
  odometer: 'Enter the odometer reading',
  condition: 'Select the overall condition',
  logbook: 'Attach the logbook copy, or mark it “Not yet Received”',
};
function invNewForm(c) {
  const f = { car: c ? c.id : null, d: { date: S().today, checklist: {} }, photos: {}, logbook: null, bad: {}, from: ui.invFrom || null };
  const dr = c && invDraftGet(c.id);
  if (dr && dr.d) {
    f.d = { ...f.d, ...dr.d, checklist: { ...(dr.d.checklist || {}) } };
    f.saved = dr.at;
  }
  return f;
}
function invEditInspection(x) {
  ui.invCar = x.car_id;
  ui.invFrom = null;
  ui.invForm = {
    car: x.car_id,
    edit: x.id,
    ref: x.ref,
    before: x.result,
    last: x.updated_at ? `${invWhen(x.updated_at)}${x.updated_by ? ' · ' + x.updated_by : ''}` : `${invWhen(x.created_at)}${x.created_by ? ' · ' + x.created_by : ''}`,
    d: { date: x.date, inspector_id: x.inspector_id, odometer: x.odometer, condition: x.condition, fuel_level: x.fuel_level || '', notes: x.notes || '', checklist: { ...(x.checklist || {}) } },
    photos: {},
    logbook: null,
    bad: {},
  };
  if (location.hash === '#/inventory-inspect') render();
  else location.hash = '#/inventory-inspect';
}
const invFilled = (d) => !!(d.inspector_id || d.odometer || d.condition || d.notes || INV_ITEMS.some(([k]) => d.checklist[k]));
function viewInventoryInspect() {
  const c = ui.invCar ? car(ui.invCar) : null,
    f = (ui.invForm && ui.invForm.car === (c && c.id) && ui.invForm) || (ui.invForm = invNewForm(c)),
    d = f.d,
    l = c ? invLast(c) : null,
    pend = invCars().filter((x) => invNeedsInspect(x)).length,
    off = !c,
    users = (S().users || []).filter((u) => u.active),
    checked = INV_ITEMS.filter(([k]) => d.checklist[k]).length,
    photoCount = INV_ANGLES.filter(([k]) => f.photos[k] || (c && invPhoto(c, k))).length,
    bad = (k) => (f.bad[k] ? ' bad' : ''),
    ferr = (k) => (f.bad[k] ? `<small class="ferr">${IC.info} ${INV_ERR[k]}</small>` : ''),
    lbLater = d.checklist.logbook === 'not_received',
    hasLb = !!(c && c.logbook_file),
    lbd = c && c.logbook_doc,
    status = f.edit
      ? `<span class="pill ${f.before === 'passed' ? 'good' : 'orange'} big">${f.before === 'passed' ? IC.check + ' Passed' : IC.info + ' Needs Attention'}</span><small>Recalculated when you save</small>`
      : !c
        ? `<span class="pill gray big">${IC.clock} Not Started</span>`
        : invFilled(d)
          ? `<span class="pill info big">${IC.clock} In Progress</span>`
          : `<span class="pill warn big">${IC.clock} Pending Inspection</span>${l ? `<small>Last: ${esc(l.ref)} · ${l.result === 'passed' ? 'Passed' : 'Needs Attention'}</small>` : ''}`;
  const missing = Object.keys(f.bad).filter((k) => !k.startsWith('c_')).length + (Object.keys(f.bad).some((k) => k.startsWith('c_')) ? 1 : 0);
  return {
    title: f.edit ? 'Edit Inspection' : 'Vehicle Inspection',
    crumb: f.edit ? `${esc(f.ref)} › Edit` : 'Add Inspection',
    badge: f.edit ? ` <span class="href">${esc(f.ref)}</span> <span class="pill info">Edit</span>` : '',
    icon: IC.target,
    crumbs: [['inventory-records', 'Inspections']],
    sub: f.edit ? 'Update the inspection details below and save your changes.' : c ? 'Capture the physical inspection details and vehicle condition.' : 'Select a vehicle, then capture the physical inspection details.',
    head: missing
      ? `<div class="ierr" role="alert">${IC.info}<div><b>Inspection not saved – ${pl(missing, 'required field')} ${missing === 1 ? 'is' : 'are'} missing</b><span>Fix the fields highlighted in red, then click Save Inspection again.</span></div><button type="button" id="invErrX" aria-label="Close">${IC.x}</button></div>`
      : f.edit
        ? invHeadNote(`Last updated <b>${esc(f.last || '—')}</b>`)
        : f.saved && c && !f.edit
        ? invHeadNote(`<span id="invSaved">Draft auto-saved ${invClock(f.saved)}</span>`)
        : f.from === 'records'
          ? invHeadNote('Opened from Inventory Records')
          : '',
    html: `${invPicker(c, {
      filter: invCanInspect,
      hint: `● ${pend} pending`,
      err: f.bad.car ? INV_ERR.car : '',
      badge: c && f.from === 'records' && !invFilled(d) && !f.edit ? 'Pre-selected' : '',
      fixed: !!f.edit,
      status: `<div class="ist-h red-h">${IC.list} ${f.edit ? 'Current Result' : 'Inspection Status'}</div><div class="ist-b">${status}</div>`,
    })}
      <form id="invIF" class="igrid3${off ? ' off' : ''}" novalidate autocomplete="off">
        <div class="panel rh">${panelH(IC.list, 'Inspection Details')}
          <label class="sf${bad('date')}"><span>Inspection Date <i class="req">*</i></span><input type="date" name="date" value="${esc(d.date || S().today)}" max="${S().today}" ${off ? 'disabled' : ''}>${ferr('date')}</label>
          <label class="sf${bad('inspector_id')}"><span>Inspector <i class="req">*</i></span><select name="inspector_id" ${off ? 'disabled' : ''}><option value="">Select inspector</option>${users.map((u) => `<option value="${u.id}" ${+d.inspector_id === u.id ? 'selected' : ''}>${esc(u.name)}</option>`).join('')}</select>${ferr('inspector_id')}</label>
          <label class="sf${bad('odometer')}"><span>Odometer Reading <i class="req">*</i></span><span class="kes km"><input name="odometer" inputmode="numeric" placeholder="e.g. ${c && c.mileage ? K(c.mileage) : '125,430'}" value="${esc(d.odometer == null ? '' : String(d.odometer))}" ${off ? 'disabled' : ''}><b>km</b></span>${ferr('odometer')}</label>
          <label class="sf"><span>Fuel Level</span><select name="fuel_level" ${off ? 'disabled' : ''}><option value="">Select fuel level</option>${INV_FUEL.map(([k, t]) => `<option value="${k}" ${d.fuel_level === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
          <label class="sf${bad('condition')}"><span>Overall Vehicle Condition <i class="req">*</i></span><select name="condition" class="tone ${invTone(d.condition)}" ${off ? 'disabled' : ''}><option value="">Select condition</option>${Object.entries(INV_COND).map(([k, v]) => `<option value="${k}" ${d.condition === k ? 'selected' : ''}>${v}</option>`).join('')}</select>${ferr('condition')}</label>
          <label class="sf grow"><span class="sf-h"><span>Inspection Notes</span><small id="invNC">${(d.notes || '').length} / 500</small></span><textarea name="notes" maxlength="500" placeholder="Note any damage, missing items or repairs needed…" ${off ? 'disabled' : ''}>${esc(d.notes || '')}</textarea></label>
        </div>
        <div class="panel rh">${panelH(IC.list, 'Inspection Checklist', `<span class="hcount">${checked} of 6 checked</span>`)}
          <table class="ichk"><thead><tr><th>Item</th><th>Condition</th><th>Options</th></tr></thead><tbody>${INV_ITEMS.map(([k, label, ic, opts]) => `<tr class="${f.bad['c_' + k] ? 'bad' : ''}"><td>${ic}<b>${label}</b></td><td><select name="c_${k}" class="tone ${invTone(d.checklist[k])}" ${off ? 'disabled' : ''}><option value="">Select</option>${opts.map(([v, t]) => `<option value="${v}" ${d.checklist[k] === v ? 'selected' : ''}>${k === 'logbook' && v === 'not_received' ? 'Not yet Rec.' : t}</option>`).join('')}</select></td><td class="opts">${opts.map((o) => o[1]).join(' / ')}</td></tr>`).join('')}</tbody></table>
          ${
            lbLater && !f.logbook
              ? `<div class="ilb later"><h4>${IC.doc} Attach Logbook <small>(Optional now)</small></h4><div class="ilb-none">${IC.doc}<b>Logbook upload not required</b><span>Logbook is marked “Not yet Received”. Upload it later from the inspection record once it is received from the owner.</span><em>Reminder will show on the vehicle record</em></div></div>`
              : `<div class="ilb${bad('logbook')}"><h4>${IC.doc} Attach Logbook ${lbLater ? '<small>(Optional now)</small>' : '<i class="req">*</i>'}</h4><div class="ilb-g"><div class="ilb-drop" data-lb>${IC.upload}<span>${hasLb ? 'Drop a new copy here to replace the current file, or' : 'Drag and drop the logbook copy here, or'}</span><button type="button" class="btn sm red-o" data-lbpick ${off ? 'disabled' : ''}>${IC.upload} ${hasLb ? 'Replace File' : 'Choose File'}</button></div>
            <div class="ilb-i"><small>Allowed: JPG, PNG, PDF<br>Max size: 10 MB</small>${
              f.logbook
                ? `<div class="ilb-file"><span class="ftype">${/\.pdf$/i.test(f.logbook.name) ? 'PDF' : 'IMG'}</span><div><b>${esc(f.logbook.name)}</b><small>${invSize(f.logbook.size)} · New file</small></div></div>`
                : hasLb
                  ? `<div class="ilb-file"><span class="ftype">${lbd && lbd.pdf === false ? 'IMG' : 'PDF'}</span><div><b>${esc((lbd && lbd.name) || 'Logbook copy')}</b><small>${lbd && lbd.size ? invSize(lbd.size) + ' · ' : ''}Current file</small></div></div>`
                  : '<div class="ilb-f">No file uploaded yet</div><small>Required when the logbook is marked “With Us”.</small>'
            }</div></div>${f.bad.logbook ? `<small class="ferr">${IC.info} ${INV_ERR.logbook}</small>` : ''}</div>`
          }
          <input type="file" id="invLb" accept="application/pdf,image/jpeg,image/png" hidden>
        </div>
        <div class="panel rh">${panelH(IC.camera || IC.eye, 'Vehicle Photos', `<span class="hcount">${photoCount} of 6</span>`)}
          <div class="iup" data-ph>${IC.upload}<b>Upload Vehicle Photos</b><span>Drag and drop or click to browse<br>(Front, Back, Left, Right, Interior, Engine)</span><button type="button" class="btn sm red-o" data-phpick ${off ? 'disabled' : ''}>${IC.upload} Choose Files</button></div>
          <small class="muted c">Allowed: JPG, PNG &nbsp;|&nbsp; Max size: 5 MB per file</small>
          <div class="islots">${INV_ANGLES.map(([k, lb]) => {
            const nf = f.photos[k],
              old = c && invPhoto(c, k);
            return `<div class="islot${nf || old ? ' has' : ''}"><button type="button" data-slot="${k}" ${off ? 'disabled' : ''} aria-label="${lb} photo">${nf ? `<img src="${URL.createObjectURL(nf)}" alt="">` : old ? `<img src="${old.thumb}" alt="">` : IC.plus}</button>${nf ? `<button type="button" class="islot-x" data-rm="${k}" aria-label="Remove ${lb} photo">${IC.x}</button>` : old ? `<span class="islot-ok" title="Saved">${IC.check}</span>` : ''} <span>${lb}${f.edit && !nf && !old ? ' · Add' : ''}</span></div>`;
          }).join('')}</div>
          <input type="file" id="invPh" accept="image/jpeg,image/png" multiple hidden><input type="file" id="invPh1" accept="image/jpeg,image/png" hidden>
        </div>
      </form>
      <div class="err" id="invErr"></div>
      <div class="src-acts plain"><button type="button" class="btn big" id="invCancel">${IC.back} Cancel</button><span class="grow"></span>${f.edit ? `<small class="muted">${IC.info.replace('<svg ', '<svg width="14" height="14" ')} Changes are logged in the inspection history.</small>` : ''}<button type="button" class="btn red big" id="invSave">${IC.check} ${f.edit ? 'Save Changes' : 'Save Inspection'}</button></div>`,
    bind: () => bindInventoryInspect(c, f),
  };
}
function bindInventoryInspect(c, f) {
  invBindPicker(invCanInspect, (x) => {
    ui.invCar = x ? x.id : null;
    ui.invFrom = null;
    ui.invForm = null;
    render();
  });
  if ($('#invErrX')) $('#invErrX').onclick = () => $('.ierr').remove();
  $('#invCancel').onclick = () => {
    const back = f.edit ? '#/inventory-inspection' : '#/inventory-records';
    if (f.edit) ui.invIns = f.edit;
    ui.invForm = null;
    if (!f.edit) ui.invCar = null;
    location.hash = back;
  };
  $('#invSave').onclick = c
    ? null
    : () => {
        f.bad = { car: 1 };
        render();
        window.scrollTo(0, 0);
      };
  if (!c) return;
  const form = $('#invIF'),
    collect = () => {
      const d = f.d;
      $$('[name]', form).forEach((el) => {
        if (el.name.startsWith('c_')) d.checklist[el.name.slice(2)] = el.value;
        else d[el.name] = el.value;
      });
    };
  let t = null;
  const autosave = () => {
    clearTimeout(t);
    t = setTimeout(() => {
      collect();
      invDraftPut(f);
      const s = $('#invSaved');
      if (s) s.textContent = `Draft auto-saved ${invClock(f.saved)}`;
    }, 600);
  };
  form.addEventListener('input', (e) => {
    if (e.target.name === 'notes') $('#invNC').textContent = `${e.target.value.length} / 500`;
    autosave();
  });
  form.addEventListener('change', (e) => {
    collect();
    invDraftPut(f);
    if (e.target.tagName === 'SELECT') {
      Object.keys(f.bad).forEach((k) => {
        if (k === e.target.name || k === 'c_' + e.target.name.slice(2)) delete f.bad[k];
      });
      const y = window.scrollY;
      render();
      window.scrollTo(0, y);
    }
  });
  const lb = $('#invLb'),
    takeLb = (file) => {
      if (!file) return;
      if (tooBig(file, 10)) return ($('#invErr').textContent = 'The logbook file is over 10 MB.');
      collect();
      f.logbook = file;
      delete f.bad.logbook;
      render();
    };
  if ($('[data-lbpick]')) $('[data-lbpick]').onclick = () => lb.click();
  lb.onchange = (e) => takeLb(e.target.files[0]);
  const ph = $('#invPh'),
    ph1 = $('#invPh1'),
    takePh = (files, angle) => {
      collect();
      const free = INV_ANGLES.map(([k]) => k).filter((k) => !f.photos[k] && !invPhoto(c, k));
      [...files].forEach((file, i) => {
        if (tooBig(file, 5)) return ($('#invErr').textContent = `${file.name} is over 5 MB.`);
        const k = angle || free[i];
        if (k) f.photos[k] = file;
      });
      render();
    };
  $('[data-phpick]').onclick = () => ph.click();
  ph.onchange = (e) => takePh(e.target.files);
  let slot = null;
  $$('[data-slot]').forEach(
    (b) =>
      (b.onclick = () => {
        slot = b.dataset.slot;
        ph1.click();
      })
  );
  $$('[data-rm]').forEach(
    (b) =>
      (b.onclick = () => {
        collect();
        delete f.photos[b.dataset.rm];
        render();
      })
  );
  ph1.onchange = (e) => takePh(e.target.files, slot);
  [
    ['[data-ph]', (fs) => takePh(fs)],
    ['[data-lb]', (fs) => takeLb(fs[0])],
  ].forEach(([sel, fn]) => {
    const z = $(sel);
    if (!z) return;
    z.addEventListener('dragover', (e) => {
      e.preventDefault();
      z.classList.add('over');
    });
    z.addEventListener('dragleave', () => z.classList.remove('over'));
    z.addEventListener('drop', (e) => {
      e.preventDefault();
      z.classList.remove('over');
      fn(e.dataTransfer.files);
    });
  });
  $('#invSave').onclick = async (e) => {
    collect();
    const d = f.d,
      bad = {};
    if (!d.date) bad.date = 1;
    if (!d.inspector_id) bad.inspector_id = 1;
    if (!String(d.odometer || '').replace(/\D/g, '')) bad.odometer = 1;
    if (!d.condition) bad.condition = 1;
    INV_ITEMS.forEach(([k]) => {
      if (!d.checklist[k]) bad['c_' + k] = 1;
    });
    if (d.checklist.logbook === 'with_us' && !f.logbook && !c.logbook_file) bad.logbook = 1;
    f.bad = bad;
    if (Object.keys(bad).length) {
      render();
      window.scrollTo(0, 0);
      return;
    }
    const btn = e.currentTarget,
      from = invStage(c),
      label = btn.innerHTML;
    btn.disabled = true;
    try {
      // the logbook and the photos go up together (the server no longer makes them queue)
      const jobs = [];
      if (f.logbook) {
        const fd = new FormData();
        fd.append('car_id', c.id);
        fd.append('file', f.logbook);
        jobs.push(
          API.upload('logbooks.upload', fd).then(() => {
            f.logbook = null;
            c.logbook_file = true;
          })
        );
      }
      for (const [k] of INV_ANGLES) {
        if (!f.photos[k]) continue;
        const fd = new FormData();
        fd.append('car_id', c.id);
        fd.append('angle', k);
        fd.append('file', f.photos[k]);
        jobs.push(API.upload('inspections.photo', fd).then(() => delete f.photos[k]));
      }
      if (jobs.length) {
        btn.innerHTML = `${IC.upload} Uploading ${pl(jobs.length, 'file')}…`;
        const res = await Promise.allSettled(jobs);
        const bad = res.find((x) => x.status === 'rejected');
        if (bad) throw bad.reason;
        btn.innerHTML = `${IC.check} Saving…`;
      }
      const body = {
        car_id: c.id,
        date: d.date,
        inspector_id: d.inspector_id,
        odometer: d.odometer,
        fuel_level: d.fuel_level || '',
        condition: d.condition,
        notes: d.notes,
        checklist: d.checklist,
      };
      const r = f.edit ? await API.post('inspections.update', { ...body, id: f.edit }) : await API.post('inspections.save', body);
      invDraftDrop(c.id);
      const edited = !!f.edit,
        prev = f.before;
      ui.invForm = null;
      await loadState();
      render();
      if (edited) invUpdated(car(c.id), r, d, prev);
      else invInspected(car(c.id), r, d, from);
    } catch (x) {
      $('#invErr').textContent = x.message;
      btn.disabled = false;
      btn.innerHTML = label;
    }
  };
}
const invMissingPhotos = (c) => {
  const n = 6 - invPhotoCount(c);
  return n > 0 ? ` ${n} of 6 photos ${n === 1 ? 'is' : 'are'} still missing; add ${n === 1 ? 'it' : 'them'} from the inspection record.` : '';
};
const invDoneRow = (ic, label, val) => `<div>${ic}<span>${label}</span><b>${val}</b></div>`;
/** The "Inspection Saved Successfully!" window. */
function invInspected(c, r, d, from) {
  const ok = r.result === 'passed',
    issues = invIssues(d.condition, d.checklist),
    insp = (S().users || []).find((u) => u.id === +d.inspector_id),
    lbLater = d.checklist.logbook === 'not_received',
    plate = esc(c.plate || invName(c)),
    madeAvail = r.status === 'available' && r.from !== 'available',
    checked = INV_ITEMS.filter(([k]) => d.checklist[k]).length,
    before = invPill(r.from === 'available' ? 'available' : r.from === 'prep' ? 'pending' : invStage(c)),
    after = invPill(invStage(c));
  const note =
    (ok
      ? madeAvail
        ? `${plate} is now marked Available in Inventory Records.`
        : `${plate} passed inspection.`
      : `${plate} is not available for sale until the issues are fixed and it is re-inspected.`) +
    invMissingPhotos(c) +
    (lbLater ? ' Logbook reminder set on the vehicle record.' : '');
  return modal(
    '',
    `<div class="done idone"><div class="done-ic">${IC.check}</div><h2>Inspection Saved Successfully!</h2>
      <p>${plate} has been inspected${r.status !== r.from ? ' and its inventory status updated' : ''}.${issues.length ? ` ${pl(issues.length, 'issue')} need${issues.length === 1 ? 's' : ''} attention.` : ''}</p>
      <div class="done-rows">
        ${invDoneRow(IC.tag, 'Inspection No.:', `<span class="href">${esc(r.ref)}</span>`)}
        ${invDoneRow(IC.car, 'Vehicle:', `${plate} · ${esc(invName(c))}`)}
        ${invDoneRow(IC.user, 'Inspector:', esc(insp ? insp.name : '—'))}
        ${invDoneRow(IC.check, 'Overall Condition:', invCondDot(d.condition))}
        ${invDoneRow(IC.list, 'Checklist:', `${checked} of 6 items checked`)}
        ${issues.length ? invDoneRow(IC.warn, 'Issues Found:', issues.map((x) => `<span class="ichip ${/faulty|failed|poor|No /.test(x) ? 'no' : 'mid'}">${esc(x)}</span>`).join(' ')) : ''}
        ${invDoneRow(IC.refresh, 'Inventory Status:', r.status !== r.from ? `${before} ${IC.chevR} ${after}` : after)}
      </div>
      <div class="done-note ${ok ? '' : 'warn'}">${IC.info}<span>${note}</span></div></div>`,
    [
      { label: `${IC.eye} View Inspection`, fn: async () => setTimeout(() => invOpenInspection(r.id), 0) },
      { label: `${IC.list} Go to Inventory`, cls: 'red', fn: async () => (location.hash = '#/inventory-records') },
    ],
    'done-m idone-m'
  );
}
/** The "Inspection Updated Successfully!" window. */
function invUpdated(c, r, d, prev) {
  const x = invIns(r.id) || {},
    plate = esc(c.plate || invName(c)),
    same = prev === r.result,
    res = (v) => `<span class="pill ${v === 'passed' ? 'good' : 'orange'}">${v === 'passed' ? IC.check + ' Passed' : IC.info + ' Needs Attention'}</span>`;
  const note = `The edit is recorded in the inspection history. ${plate} ${same ? 'stays' : 'is now'} ${INV_STAGE[invStage(c)][0]} in Inventory Records.${invMissingPhotos(c)}`;
  return modal(
    '',
    `<div class="done idone"><div class="done-ic">${IC.check}</div><h2>Inspection Updated Successfully!</h2>
      <p>Your changes to inspection ${esc(r.ref)} have been saved.</p>
      <div class="done-rows">
        ${invDoneRow(IC.tag, 'Inspection No.:', `<span class="href">${esc(r.ref)}</span>`)}
        ${invDoneRow(IC.car, 'Vehicle:', `${plate} · ${esc(invName(c))}`)}
        ${invDoneRow(IC.user, 'Updated By:', esc(x.updated_by || (App.me && App.me.name) || '—'))}
        ${invDoneRow(IC.check, 'Overall Condition:', invCondDot(d.condition))}
        ${invDoneRow(IC.list, 'Result:', `${same ? res(r.result) + ' <small class="muted">(unchanged)</small>' : `${res(prev)} ${IC.chevR} ${res(r.result)}`}`)}
        ${invDoneRow(IC.clock, 'Last Updated:', invWhen(x.updated_at))}
      </div>
      <div class="done-note">${IC.info}<span>${note}</span></div></div>`,
    [
      { label: `${IC.eye} View Inspection`, fn: async () => setTimeout(() => invOpenInspection(r.id), 0) },
      { label: `${IC.edit} Edit Again`, fn: async () => setTimeout(() => x.id && invEditInspection(x), 0) },
      { label: `${IC.list} Go to Inventory`, cls: 'red', fn: async () => (location.hash = '#/inventory-records') },
    ],
    'done-m idone-m'
  );
}

/* ---------- Update Vehicle Status ---------- */
function viewInventoryStatus() {
  const c = ui.invCar ? car(ui.invCar) : null,
    st = c ? invStage(c) : null,
    off = !c || c.status === 'sold',
    sel = ui.invNew || '',
    keep = ui.invKeep || {},
    l = c ? invLast(c) : null,
    choices = ['available', 'reserved', 'unavailable', 'withdrawn'],
    canPick = (k) =>
      c &&
      k !== c.status &&
      !(k === 'available' && (!l || l.result !== 'passed')) &&
      !(k === 'withdrawn' && c.ownership !== 'consignment'),
    why = (k) =>
      k === c.status
        ? 'Current status'
        : k === 'available' && (!l || l.result !== 'passed')
          ? 'Needs a passed inspection'
          : k === 'withdrawn' && c.ownership !== 'consignment'
            ? 'Third-party vehicles only'
            : { available: 'Ready for sale', reserved: 'Held for a customer', unavailable: 'Temporarily off sale', withdrawn: 'Owner withdrew the vehicle' }[k],
    rows = (list) => list.map(([a, b]) => `<div class="vd"><span>${a}</span><b>${b}</b></div>`).join(''),
    maxDay = new Date(D(S().today).getTime() + 90 * 864e5).toISOString().slice(0, 10);
  return {
    title: 'Update Vehicle Status',
    icon: IC.target,
    crumbs: [['inventory-records', 'Inventory Records']],
    crumb: 'Update Status',
    sub: 'Change the current status of the vehicle and add relevant details.',
    head: ui.invFrom === 'records' && c ? invHeadNote('Opened from Inventory Records') : '',
    html: `${invPicker(c, { filter: (x) => x.status !== 'sold', hint: 'Sold vehicles cannot be updated', status: `<div class="cst"><b>Current Status</b>${c ? invPill(st) : '<span class="pill gray">Not selected</span>'}${c && c.status === 'reserved' && c.reserved_for ? `<small>For ${esc(c.reserved_for)}${c.reserved_until ? ` until ${srcDate(c.reserved_until)}` : ''}</small>` : ''}</div>` })}
      <div class="igrid3 st">
        <div class="panel rh">${panelH(IC.list, 'Vehicle Details')}${
          c
            ? rows([
                ['Vehicle Reg. No.:', `<a href="#" data-view="${c.id}" class="ulink">${esc(c.plate || '—')}</a>`],
                ['Make:', esc(c.make || '—')],
                ['Model:', esc(c.model || '—')],
                ['Year:', c.year || '—'],
                ['Sourcing Reference:', esc((invSrc(c) || {}).ref || '—')],
                ['Colour:', esc(c.color || '—')],
                ['Odometer:', invKm(c)],
                ['Ownership:', `<span class="tag">${invOwn(c)}</span>`],
                ['Location:', `<span class="tag ${c.location === 'offsite' ? 'off' : ''}">${c.location === 'offsite' ? 'Offsite' : 'In Yard'}</span>`],
              ])
            : `<div class="nov">${IC.car}<b>No vehicle selected</b><span>Search for a vehicle above to see its details here.</span></div>`
        }</div>
        <div class="panel rh">${panelH(IC.edit, 'Update Vehicle Status')}
          <form id="invSF" novalidate>
          <label class="sf${sel ? ' picked' : ''}"><span>New Status <i class="req">*</i></span><select name="status" id="invNew" ${off ? 'disabled' : ''}><option value="">Select new status</option>${c ? choices.map((k) => `<option value="${k}" ${sel === k ? 'selected' : ''} ${canPick(k) ? '' : 'disabled'}>${INV_STAGE[k][0]} — ${why(k)}</option>`).join('') + `<option disabled>Sold — Set from the Sales module</option>` : ''}</select></label>
          <label class="sf"><span>Status Date <i class="req">*</i></span><input type="date" name="date" value="${esc(keep.date || S().today)}" max="${S().today}" ${off ? 'disabled' : ''}></label>
          ${
            sel === 'reserved'
              ? `<div class="sf2"><label class="sf"><span>Reserved For <i class="req">*</i></span><input name="reserved_for" maxlength="120" placeholder="Customer name" value="${esc(keep.reserved_for || '')}"></label>
            <label class="sf"><span>Reserved Until <i class="req">*</i></span><input type="date" name="reserved_until" min="${S().today}" max="${maxDay}" value="${esc(keep.reserved_until || '')}"></label></div>`
              : ''
          }
          <label class="sf"><span class="sf-h"><span>Remarks <small class="auto">(Optional)</small></span></span><textarea name="remarks" id="invRem" maxlength="500" placeholder="Add a note about this status change…" ${off ? 'disabled' : ''}>${esc(keep.remarks || '')}</textarea><small class="cnt0" id="invCnt">${(keep.remarks || '').length} / 500</small></label>
          ${c && !off ? `<div class="sflow"><small>Status change</small><div>${invPill(st)}${IC.chevR}${sel ? invPill(sel) : '<span class="pill q">?</span>'}</div></div>` : !c ? `<div class="snote">${IC.info} Select a vehicle first to enable the status fields.</div>` : ''}
          ${sel === 'reserved' ? `<small class="shint">${IC.info} Reverts to Available if not sold by the Reserved Until date.</small>` : ''}
          ${c && c.status === 'sold' ? `<div class="snote">${IC.info} Sold vehicles cannot be updated.</div>` : ''}
          ${c && !l && c.status === 'prep' ? `<div class="snote">${IC.info} This vehicle has not been inspected. It can be made Available after it passes inspection. <a href="#" data-insp="${c.id}">Add inspection</a></div>` : ''}
          </form>
        </div>
        <div class="panel rh">${panelH(IC.info, 'Vehicle Status Guide')}
          <table class="sguide"><thead><tr><th>Status</th><th>Description</th></tr></thead><tbody>${['pending', 'available', 'reserved', 'sold', 'unavailable', 'withdrawn', 'attention']
            .map((k) => `<tr class="${sel === k ? 'sel' : st === k ? 'cur' : ''}"><td>${invPill(k)}</td><td>${INV_STAGE[k][3]}${sel === k ? '<em>Selected</em>' : st === k ? '<em>Current</em>' : ''}</td></tr>`)
            .join('')}</tbody></table>
        </div>
      </div>
      <div class="err" id="invErr"></div>
      <div class="src-acts plain"><button type="button" class="btn big" id="invBack">${IC.back} Back to Records</button><span class="grow"></span><button type="button" class="btn big" id="invCancel">Cancel</button><button type="button" class="btn red big" id="invUpd" ${off || !sel ? 'disabled' : ''}>${IC.check} Update Status</button></div>`,
    bind: () => {
      invBindPicker(
        (x) => x.status !== 'sold',
        (x) => {
          ui.invCar = x ? x.id : null;
          ui.invNew = '';
          ui.invKeep = null;
          ui.invFrom = null;
          render();
        }
      );
      invBindActions();
      const leave = () => {
        ui.invNew = '';
        ui.invKeep = null;
        ui.invCar = null;
        location.hash = '#/inventory-records';
      };
      $('#invBack').onclick = leave;
      $('#invCancel').onclick = leave;
      if (!c || off) return;
      const fm = $('#invSF'),
        grab = () => {
          const k = {};
          ['date', 'reserved_for', 'reserved_until', 'remarks'].forEach((n) => fm[n] && (k[n] = fm[n].value));
          return k;
        };
      $('#invNew').onchange = (e) => {
        ui.invKeep = grab();
        ui.invNew = e.target.value;
        render();
      };
      $('#invRem').oninput = (e) => ($('#invCnt').textContent = `${e.target.value.length} / 500`);
      $('#invUpd').onclick = async (e) => {
        const to = fm.status.value,
          k = grab();
        if (to === 'reserved') {
          if (!k.reserved_for.trim()) return ($('#invErr').textContent = 'Enter who the vehicle is reserved for.');
          if (!k.reserved_until) return ($('#invErr').textContent = 'Choose the Reserved Until date.');
          if (k.reserved_until < S().today) return ($('#invErr').textContent = 'The Reserved Until date must be today or later.');
        }
        e.currentTarget.disabled = true;
        try {
          await API.post('cars.set_status', { car_id: c.id, status: to, date: k.date, remarks: k.remarks, reserved_for: k.reserved_for || '', reserved_until: k.reserved_until || '' });
          const from = st;
          ui.invNew = '';
          ui.invKeep = null;
          await loadState();
          render();
          invStatusDone(c, from, to, k);
        } catch (x) {
          $('#invErr').textContent = x.message;
          e.target.disabled = false;
        }
      };
    },
  };
}

/** "Vehicle Status Updated!" (Figma 08). */
function invStatusDone(c, from, to, k) {
  const row = (ic, l, v) => `<div>${ic}<span>${l}</span><b>${v}</b></div>`;
  modal(
    '',
    `<div class="done"><div class="done-ic">${IC.check}</div><h2>Vehicle Status Updated!</h2><p>${esc(c.plate || invName(c))} is now ${INV_STAGE[to][0]}.</p>
      <div class="done-rows">
        ${row(IC.tag, 'Stock No.:', `<span class="ref">${esc(c.stock_no || '—')}</span>`)}
        ${row(IC.car, 'Vehicle:', `${esc(c.plate || '')} · ${esc(invName(c))}`)}
        ${row(IC.user, 'Updated By:', esc(App.me?.name || '—'))}
        ${row(IC.cal, 'Status Date:', esc(srcDate(k.date)))}
        ${to === 'reserved' ? row(IC.user, 'Reserved For:', `${esc(k.reserved_for)} · until ${esc(srcDate(k.reserved_until))}`) : ''}
        ${k.remarks ? row(IC.doc, 'Remarks:', esc(k.remarks)) : ''}
        ${row(IC.refresh, 'Status:', `<span class="stflow">${invPill(from)}<span class="arr">→</span>${invPill(to)}</span>`)}
      </div>
      <div class="done-note">${IC.info}<span>${to === 'reserved' ? 'If the vehicle is not sold by the Reserved Until date, it goes back to Available automatically.' : 'The change has been saved and logged in the vehicle’s status history.'}</span></div></div>`,
    [
      { label: `${IC.eye} View Vehicle`, fn: async () => invGo('inventory-vehicle', c.id) },
      { label: `${IC.car} Go to Inventory`, cls: 'primary red', fn: async () => (location.hash = '#/inventory-records') },
    ],
    'done-m'
  );
}

/* ---------- Vehicle Details page ---------- */
function invView(c) {
  if (c) invGo('inventory-vehicle', c.id);
}
/** Everything that happened to a car, newest first: status changes, inspections, arrival, sourcing. */
function invTimeline(c) {
  const ev = [],
    s = invSrc(c);
  (S().status_log || [])
    .filter((x) => x.car_id === c.id)
    .forEach((x) => {
      const k = x.to === 'prep' ? 'pending' : x.to;
      const auto = /^Inspection /.test(x.remarks || '');
      ev.push({ at: x.at || x.date, cls: INV_STAGE[k] ? INV_STAGE[k][1] : 'gray', t: INV_STAGE[k] ? INV_STAGE[k][0] : x.to, d: auto ? (k === 'available' ? 'Set automatically after inspection' : 'Set automatically: inspection found problems') : x.remarks ? esc(x.remarks) : !x.from ? 'Added to inventory on save' : `Status updated${x.by ? ' by ' + esc(x.by) : ''}` });
    });
  const added = (S().status_log || []).some((x) => x.car_id === c.id && !x.from);
  invInspections(c.id).forEach((x) =>
    ev.push({
      at: x.created_at,
      cls: x.result === 'passed' ? 'info' : 'orange',
      t: x.result === 'passed' ? 'Inspection passed' : 'Inspection: needs attention',
      d: `<a href="#" data-ins="${x.id}" class="ulink">${esc(x.ref)}</a>${x.inspector ? ` by ${esc(x.inspector)}` : ''}`,
    })
  );
  if (!added) ev.push({ at: c.created_at, cls: 'warn', t: 'Pending Inspection', d: 'Added to inventory on save' });
  if (s) ev.push({ at: s.submitted_at || s.created_at, cls: 'bad', t: 'Sourced', d: `${esc(s.ref)} · ${s.ownership === 'third' ? 'Third-Party' : 'Yard Owned'}` });
  return ev.sort((a, b) => String(b.at).localeCompare(String(a.at)));
}
function viewInventoryVehicle() {
  const c = ui.invCar ? car(ui.invCar) : null;
  if (!c) {
    setTimeout(() => (location.hash = '#/inventory-records'), 0);
    return { title: 'Vehicle Details', html: '' };
  }
  const st = invStage(c),
    l = invLast(c),
    s = invSrc(c),
    d = invDays(c),
    mgr = isMgr(),
    photo = invPhoto(c, 'front'),
    rows = (list) =>
      list
        .filter(Boolean)
        .map(([a, b]) => `<div class="vd"><span>${a}</span><b>${b == null || b === '' ? '—' : b}</b></div>`)
        .join(''),
    person = (role, name, phone, idNo) =>
      name
        ? `<div class="vperson"><span class="av">${initials(name)}</span><div><small>${role}</small><b>${esc(name)}</b><span>${[phone, idNo ? 'ID ' + idNo : ''].filter(Boolean).map(esc).join(' · ')}</span></div></div>`
        : '',
    money = (lb, v, cls = '') => `<div class="vmoney"><small>${lb}</small><b class="${cls}">${v == null ? '—' : KES(v)}</b></div>`;
  const third = c.ownership === 'consignment' || (s && s.ownership === 'third');
  const ownership = s && mgr && third
    ? `<div class="vown"><div><small>Ownership</small>${invOwnPill(c)}</div><div><small>Date Added</small><b>${srcDate(s.sourcing_date || c.in_date)}</b></div></div>
      ${person('Owner', s.owner_name, s.owner_phone, s.owner_id_no)}
      <h4 class="vsub">Agreed Price</h4>
      <div class="tp-price"><small>Paid to owner after sale</small><b>${esc(srcKES(s.agreed_price))}</b></div>
      <div class="vmoneys two">${c.status === 'sold' ? `<div class="vmoney"><small>Owner Payout</small><b class="${s.owed > 0 ? 'r' : 'g'}">${s.owed > 0 ? KES(s.owed) + ' due' : 'Paid'}</b></div>` : '<div class="vmoney"><small>Owner Payout</small><b class="amb">Not yet due</b></div>'}<div class="vmoney"><small>Agreement</small><b>${s.agreement_file ? 'Signed ' + srcDate(s.sourcing_date).slice(0, 6) : 'Not uploaded'}</b></div></div>
      <div class="tp-box">${IC.info}<div><b>Third-party car, not bought by the yard</b><span>No seller, buyer or payment is recorded. When the car sells, ${esc(srcKES(s.agreed_price))} is owed to ${esc((s.owner_name || 'the owner').split(' ')[0])}; the rest is the yard’s income.</span></div></div>`
    : s && mgr
    ? `<div class="vown"><div><small>Ownership</small>${invOwnPill(c)}</div><div><small>Date Added</small><b>${srcDate(s.sourcing_date || c.in_date)}</b></div></div>
      ${person('Seller / Supplier', s.seller_name, s.seller_phone, s.seller_id_no)}
      ${person(s.buyer_type === 'owner' ? 'Buyer (Business Owner)' : 'Buyer (Yard Staff)', s.buyer_name, s.buyer_phone, s.buyer_id_no)}
      <h4 class="vsub">Payment Terms</h4>
      <div class="vmoneys">${money('Agreed Price', s.agreed_price)}${money('Paid to Seller', s.paid, 'g')}${money('Balance', s.owed, s.owed > 0 ? 'r' : '')}${money('Commission', s.commission)}</div>
      ${s.owed > 0 ? `<div class="pbal ${srcOverdue(s) ? 'r' : ''}">Balance to ${esc(s.seller_name || 'the seller')}${s.due_date ? ` due by ${srcDate(s.due_date)}` : ''}<small>Record the payment in Vehicle Sourcing when paid.</small></div>` : ''}${s.arrangement ? `<small class="muted vfoot">${esc(s.arrangement)}</small>` : ''}`
    : `<div class="vown"><div><small>Ownership</small>${invOwnPill(c)}</div><div><small>Date Added</small><b>${srcDate(c.in_date)}</b></div></div>${mgr ? '<div class="muted">No sourcing record is linked to this vehicle.</div>' : ''}`;
  const latest = l
    ? `<a href="#" class="vlatest ${l.result === 'passed' ? 'ok' : 'att'}" data-ins="${l.id}"><div class="vl-h"><small>Latest Inspection</small><span class="pill ${l.result === 'passed' ? 'good' : 'orange'}">${l.result === 'passed' ? IC.check + ' Passed' : IC.info + ' Needs Attention'}</span></div><b class="ref">${esc(l.ref)}</b>
        <div class="vl-g"><div><small>Inspector</small><b>${esc(l.inspector || '—')}</b></div><div><small>Date</small><b>${srcDate(l.date)}</b></div><div><small>Checklist</small><b>${Object.keys(l.checklist || {}).length} of 6</b></div><div><small>Photos</small><b class="${invPhotoCount(c) < 6 ? 'amb' : ''}">${invPhotoCount(c)} of 6</b></div></div></a>`
    : `<div class="vlatest none"><b>Not inspected yet</b><span>Inspect the vehicle before it can be made Available.</span>${mgr && invCanInspect(c) ? `<button type="button" class="btn sm red-o" data-insp="${c.id}">${IC.clipCheck} Add Inspection</button>` : ''}</div>`;
  return {
    title: 'Vehicle Details',
    badge: c.stock_no ? ` <span class="href">${esc(c.stock_no)}</span>` : '',
    icon: IC.target,
    crumbs: [['inventory-records', 'Inventory Records']],
    crumb: esc(c.stock_no || c.plate || 'Vehicle'),
    sub: 'Complete inventory record of this vehicle, from sourcing to sale.',
    head: `<button type="button" class="btn" id="vPrint">${IC.print} Print</button>${mgr && c.status !== 'sold' ? `<button type="button" class="btn red" data-stat="${c.id}">${IC.refresh} Update Status</button>` : ''}`,
    html: `<div class="ipick has vhead">
        <div class="ipick-v">${photo ? `<img src="${photo.thumb}" alt="">` : `<span class="ph">${IC.car}<small>Front photo</small></span>`}<div class="ipick-n"><b>${esc(c.plate || '—')}</b><span>${esc(invName(c))}</span><small>Year: ${c.year || '—'}${c.color ? ' · ' + esc(c.color) : ''}</small></div></div>
        <div class="ipick-i"><div>${IC.tag}<span>Sourcing Reference:</span>${s ? `<b class="ref">${esc(s.ref)}</b>` : '<b class="nil">—</b>'}</div><div>${IC.people}<span>Ownership:</span><b class="tag">${invOwn(c)}</b></div><div>${IC.pin}<span>Location:</span><b class="tag ${c.location === 'offsite' ? 'off' : ''}">${c.location === 'offsite' ? 'Offsite' : 'In Yard'}</b></div></div>
        <div class="ipick-s2"><div class="cst"><b>Current Status</b>${invPill(st, 'big')}<small>${c.status === 'reserved' && c.reserved_for ? `For ${esc(c.reserved_for)}${c.reserved_until ? ` until ${srcDate(c.reserved_until)}` : ''}` : c.status === 'sold' ? `Sold ${srcDate(c.sold_date)}` : `Since ${srcDate(c.status_date || c.in_date)}${d != null ? ` · ${pl(d, 'day')} in stock` : ''}`}</small></div></div>
      </div>
      ${c.logbook_status === 'not_received' && c.status !== 'sold' ? `<div class="snote vrem">${IC.book} Logbook not yet received from the owner. Upload a copy once it arrives.</div>` : ''}
      <div class="igrid3 vgrid">
        <div class="panel rh">${panelH(IC.list, 'Vehicle Information')}${rows([
          ['Registration No.:', esc(c.plate)],
          ['Make:', esc(c.make)],
          ['Model:', esc(c.model)],
          ['Year:', c.year],
          ['Colour:', esc(c.color)],
          ['Chassis No.:', esc(c.chassis)],
          mgr ? ['Engine No.:', esc(c.engine_no)] : null,
          mgr ? ['Log Book No.:', esc(c.logbook_no)] : null,
          ['Odometer:', invKm(c)],
          ['Fuel Level:', l && l.fuel_level ? invFuel(l.fuel_level) : '—'],
          ['Condition:', invCondDot(c.condition)],
          ['Asking Price:', num(c.ask) ? esc(KES(c.ask)) : '<span class="amb">Not set</span>'],
          mgr ? ['Lowest Price:', num(c.floor) ? esc(KES(c.floor)) : '—'] : null,
        ])}${mgr && c.status !== 'sold' ? `<div class="vprice"><button type="button" class="btn sm red-o" id="vPrice">${IC.tag} ${num(c.ask) ? 'Change price' : 'Set asking price'}</button><small class="muted">Fills the asking price on New Sale</small></div>` : ''}</div>
        <div class="panel rh">${panelH(IC.people, 'Ownership & Terms')}${ownership}</div>
        <div class="panel rh">${panelH(IC.clipCheck, 'Inspection & History')}${latest}
          <h4 class="vsub">Status History</h4>
          <ol class="vtl">${invTimeline(c)
            .map((e) => `<li class="${e.cls}"><i></i><div><b>${e.t}</b><span>${e.d}</span><small>${invWhen(e.at)}</small></div></li>`)
            .join('')}</ol>
        </div>
      </div>
      <div class="src-acts plain"><button type="button" class="btn big" id="vBack">${IC.back} Back to Records</button><span class="grow"></span><small class="muted">${s && s.by_name ? `Created by <b>${esc(s.by_name)}</b> · ` : ''}Last updated <b>${invWhen(c.updated_at || c.created_at)}</b></small></div>`,
    bind: () => {
      invBindActions();
      $('#vPrint').onclick = () => window.print();
      if ($('#vPrice')) $('#vPrice').onclick = () => invPriceModal(c);
      $('#vBack').onclick = () => (location.hash = '#/inventory-records');
      $$('[data-ins]').forEach(
        (a) =>
          (a.onclick = (e) => {
            e.preventDefault();
            invOpenInspection(+a.dataset.ins);
          })
      );
    },
  };
}

/* ---------- Inspection Details page (read-only) ---------- */
function invOpenInspection(id) {
  ui.invIns = id;
  if (location.hash === '#/inventory-inspection') render();
  else location.hash = '#/inventory-inspection';
}
function invInspView(x) {
  if (x) invOpenInspection(x.id);
}
function viewInventoryInspection() {
  const x = ui.invIns ? invIns(ui.invIns) : null,
    c = x ? car(x.car_id) : null;
  if (!x || !c) {
    setTimeout(() => (location.hash = '#/inventory-records'), 0);
    return { title: 'Inspection Details', html: '' };
  }
  const s = invSrc(c),
    ok = x.result === 'passed',
    ch = x.checklist || {},
    mgr = isMgr(),
    photo = invPhoto(c, 'front'),
    lbd = c.logbook_doc,
    fileUrl = `api/?r=logbooks.file&car_id=${c.id}`,
    nPh = invPhotoCount(c),
    det = (lb, v) => `<div class="idet"><small>${lb}</small><b>${v}</b></div>`;
  return {
    title: 'Inspection Details',
    badge: ` <span class="href">${esc(x.ref)}</span>`,
    icon: IC.target,
    crumbs: [['inventory-records', 'Inspections']],
    crumb: esc(x.ref),
    sub: `Read-only record of the inspection carried out on ${srcDate(x.date)}.`,
    head: mgr && c.status !== 'sold' ? `<button type="button" class="btn red" id="iEdit">${IC.edit} Edit Inspection</button>` : '',
    html: `<div class="ipick has">
        <div class="ipick-v">${photo ? `<img src="${photo.thumb}" alt="">` : `<span class="ph">${IC.car}<small>Front photo</small></span>`}<div class="ipick-n"><b>${esc(c.plate || '—')}</b><span>${esc(invName(c))}</span><small>Year: ${c.year || '—'}${c.stock_no ? ' · ' + esc(c.stock_no) : ''}</small></div></div>
        <div class="ipick-i"><div>${IC.tag}<span>Sourcing Reference:</span>${s ? `<b class="ref">${esc(s.ref)}</b>` : '<b class="nil">—</b>'}</div><div>${IC.people}<span>Ownership:</span><b class="tag">${invOwn(c)}</b></div><div>${IC.pin}<span>Location:</span><b class="tag ${c.location === 'offsite' ? 'off' : ''}">${c.location === 'offsite' ? 'Offsite' : 'In Yard'}</b></div></div>
        <div class="ipick-s2"><div class="ist-h red-h">${IC.list} Inspection Result</div><div class="ist-b irow"><span class="pill ${ok ? 'good' : 'orange'} big">${ok ? IC.check + ' Passed' : IC.info + ' Needs Attention'}</span><small>Inventory status<br>${invPill(invStage(c))}</small></div></div>
      </div>
      <div class="igrid3 idgrid">
        <div class="panel rh">${panelH(IC.list, 'Inspection Details')}
          ${det('Inspection Date', invWhen(x.created_at && x.created_at.slice(0, 10) === x.date ? x.created_at : x.date))}
          ${det('Inspector', esc(x.inspector || '—'))}
          ${det('Odometer Reading', x.odometer != null ? `${K(x.odometer)} km` : '—')}
          ${det('Fuel Level', x.fuel_level ? invFuel(x.fuel_level) : '—')}
          ${det('Overall Vehicle Condition', `<span class="ichip ${invTone(x.condition)}">${INV_COND[x.condition] || '—'}</span>`)}
          <div class="idet"><small>Inspection Notes</small><div class="inotes">${x.notes ? esc(x.notes) : '<span class="muted">No notes.</span>'}</div></div>
        </div>
        <div class="panel rh">${panelH(IC.list, 'Inspection Checklist', `<span class="hcount">${Object.keys(ch).length} of 6 checked</span>`)}
          <table class="ichk ro"><thead><tr><th>Item</th><th>Result</th><th>Possible values</th></tr></thead><tbody>${INV_ITEMS.map(([k, label, ic, opts]) => `<tr><td><span class="ick ${['no', 'mid'].includes(invTone(ch[k])) ? invTone(ch[k]) : 'ok'}">${['no'].includes(invTone(ch[k])) ? IC.x : IC.check}</span><b>${label}</b></td><td>${ch[k] ? invChip(k, ch[k]) : '—'}</td><td class="opts">${opts.map((o) => o[1]).join(' / ')}</td></tr>`).join('')}</tbody></table>
          <div class="ilbdoc"><div class="ilbdoc-h"><b>Logbook Document</b><span class="pill ${ch.logbook === 'with_us' ? 'purple' : 'gray'}">Status: ${ch.logbook === 'with_us' ? 'With Us' : 'Not yet Received'}</span></div>${
            c.logbook_file && mgr
              ? `<div class="ilbdoc-f"><span class="ftype">${lbd && !lbd.pdf ? 'IMG' : 'PDF'}</span><div><b>${esc((lbd && lbd.name) || `Logbook_${(c.plate || '').replace(/\s+/g, '')}`)}</b><small>${lbd && lbd.pdf === false ? 'Image' : 'PDF'}${lbd && lbd.size ? ' · ' + invSize(lbd.size) : ''}</small></div><a class="btn sm" href="${fileUrl}" target="_blank" rel="noopener">${IC.eye} View</a><a class="btn sm" href="${fileUrl}" download>${IC.dl} Download</a></div>
              <div class="ilbdoc-m">${det('Uploaded', lbd && lbd.at ? invWhen(lbd.at) : '—')}${det('Uploaded by', esc((lbd && lbd.by) || '—'))}${det('Received from', s && s.seller_name ? `${esc(s.seller_name)} (Seller)` : '—')}</div>`
              : `<div class="muted ilbdoc-none">${ch.logbook === 'not_received' ? 'The logbook has not been received yet. Upload a copy from Edit Inspection once it arrives.' : c.logbook_file ? 'A logbook copy is on file.' : 'No logbook copy on file.'}</div>`
          }</div>
        </div>
        <div class="panel rh">${panelH(IC.camera || IC.eye, 'Vehicle Photos', `<span class="hcount">${nPh} of 6</span>`)}
          <div class="iphotos">${INV_ANGLES.map(([k, lb0]) => {
            const lb = { left: 'Left Side', right: 'Right Side', engine: 'Engine Bay' }[k] || lb0;
            const p = invPhoto(c, k);
            return p
              ? `<div class="iph"><a href="${p.url}" target="_blank" rel="noopener" aria-label="Open ${lb} photo"><img src="${p.thumb}" alt="${lb}"><span class="iph-x">${IC.eye}</span></a><span class="iph-l ok">${IC.check} ${lb}</span></div>`
              : `<div class="iph miss"><button type="button" data-addph="${k}" ${mgr && c.status !== 'sold' ? '' : 'disabled'}>${IC.warn}<small>Not uploaded</small></button><span class="iph-l"><i></i> ${lb}</span></div>`;
          }).join('')}</div>
          ${nPh < 6 && mgr && c.status !== 'sold' ? `<button type="button" class="btn red-o block" id="iAddPh">${IC.plus} Add Missing Photos</button>` : ''}
          <input type="file" id="iPh" accept="image/jpeg,image/png" multiple hidden>
        </div>
      </div>
      <div class="err" id="invErr"></div>
      <div class="src-acts plain"><button type="button" class="btn big" id="iBack">${IC.back} Back to Inspections</button><span class="grow"></span><small class="muted">Created by <b>${esc(x.created_by || '—')}</b> · ${invWhen(x.created_at)}${x.updated_at ? ` &nbsp;|&nbsp; Last updated <b>${invWhen(x.updated_at)}</b>${x.updated_by ? ' by ' + esc(x.updated_by) : ''}` : ''}</small></div>`,
    bind: () => {
      $('#iBack').onclick = () => (location.hash = '#/inventory-records');
      if ($('#iEdit')) $('#iEdit').onclick = () => invEditInspection(x);
      const inp = $('#iPh');
      let only = null;
      const upload = async (files) => {
        const free = INV_ANGLES.map(([k]) => k).filter((k) => !invPhoto(c, k)),
          list = [...files];
        try {
          const jobs = [];
          for (let i = 0; i < list.length; i++) {
            const k = only || free[i];
            if (!k) break;
            if (tooBig(list[i], 5)) throw new Error(`${list[i].name} is over 5 MB.`);
            const fd = new FormData();
            fd.append('car_id', c.id);
            fd.append('angle', k);
            fd.append('file', list[i]);
            jobs.push(API.upload('inspections.photo', fd));
            if (only) break;
          }
          const res = await Promise.allSettled(jobs);
          const bad = res.find((x) => x.status === 'rejected');
          if (bad) throw bad.reason;
          await loadState();
          render();
          toast('Photos saved');
        } catch (e) {
          $('#invErr').textContent = e.message;
        }
      };
      inp.onchange = (e) => upload(e.target.files);
      $$('[data-addph]').forEach(
        (b) =>
          (b.onclick = () => {
            only = b.dataset.addph;
            inp.multiple = false;
            inp.click();
          })
      );
      if ($('#iAddPh'))
        $('#iAddPh').onclick = () => {
          only = null;
          inp.multiple = true;
          inp.click();
        };
    },
  };
}

/** Set the asking price (and the lowest price staff may sell at) of a car in stock. */
function invPriceModal(c, done) {
  const v = (n) => (num(n) ? String(Math.round(num(n))) : '');
  modal(
    `Asking Price · ${esc(c.plate || c.stock_no || '')}`,
    `<p class="muted" style="margin:0 0 12px">${esc(invName(c))}${c.year ? ' · ' + c.year : ''}. The asking price fills New Sale; staff can't sell below the lowest price without the owner.</p>
     <label class="field"><span>Asking Price (KES) <i class="req">*</i></span><input id="pAsk" inputmode="numeric" value="${v(c.ask)}" placeholder="e.g. 850000"></label>
     <label class="field"><span>Lowest Price (KES) <small class="muted">(optional)</small></span><input id="pFloor" inputmode="numeric" value="${v(c.floor)}" placeholder="e.g. 800000"></label>`,
    [
      { label: 'Cancel' },
      {
        label: `${IC.check} Save Price`,
        cls: 'primary red',
        fn: async (bg) => {
          const ask = String(fv(bg, 'pAsk')).replace(/[^\d.]/g, ''),
            floor = String(fv(bg, 'pFloor')).replace(/[^\d.]/g, '');
          if (!num(ask)) throw new Error('Enter the asking price.');
          if (floor && num(floor) > num(ask)) throw new Error('The lowest price cannot be above the asking price.');
          await API.post('cars.price', { id: c.id, ask, floor });
          await refresh(`Asking price saved for ${esc(c.plate || '')}`);
          if (done) done(num(ask));
        },
      },
    ]
  );
}
