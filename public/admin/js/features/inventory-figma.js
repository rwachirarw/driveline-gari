'use strict';

/* ================= INVENTORY (Figma "Inventory", Nov 2026) =================
   Inventory Dashboard, Inventory Records, Add Inspection and Update Status, plus the vehicle and
   inspection windows. Cars come into stock from approved sourcing records as Pending Inspection;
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
  $$('[data-insp]').forEach((b) => (b.onclick = () => invGo('inventory-inspect', +b.dataset.insp)));
  $$('[data-stat]').forEach((b) => (b.onclick = () => invGo('inventory-status', +b.dataset.stat)));
}
function invGo(view, carId) {
  ui.invCar = carId || null;
  ui.invForm = null;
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

/* ---------- the vehicle picker shared by Add Inspection and Update Status ---------- */
function invPicker(c, opts) {
  const list = invCars().filter(opts.filter),
    photo = c && invPhoto(c, 'front');
  return `<div class="ipick ${c ? 'has' : 'none'}">
    <div class="ipick-v">${photo ? `<img src="${photo.thumb}" alt="">` : `<span class="ph">${IC.car}<small>${c ? 'Vehicle photo' : 'No vehicle<br>selected'}</small></span>`}
      ${c && opts.big ? `<div class="ipick-n"><b>${esc(c.plate || '—')}</b><span>${esc(invName(c))}</span><small>Year: ${c.year || '—'}</small><a href="#" id="invChange">Change vehicle</a></div>` : `<label class="ipick-s"><span>Vehicle <i class="req">*</i></span><span class="qbox">${IC.search}<input id="invPick" list="invPickL" placeholder="Search reg. no. or select…" value="${c ? esc(`${c.plate || ''} · ${invName(c)}`) : ''}" autocomplete="off"></span><datalist id="invPickL">${list.map((x) => `<option value="${esc(`${x.plate || ''} · ${invName(x)}`)}" label="${esc(`${x.stock_no || ''} · ${INV_STAGE[invStage(x)][0]}`)}">`).join('')}</datalist>${opts.hint ? `<small class="ipick-h">${opts.hint}</small>` : ''}</label>`}
    </div>
    <div class="ipick-i"><div>${IC.tag}<span>Sourcing Reference:</span>${c && invSrc(c) ? `<b class="ref">${esc(invSrc(c).ref)}</b>` : '<b class="nil">—</b>'}</div>
      <div>${IC.people}<span>Ownership:</span>${c ? `<b class="tag">${invOwn(c)}</b>` : '<b class="nil">—</b>'}</div>
      <div>${IC.pin}<span>Location:</span>${c ? `<b class="tag">${c.location === 'offsite' ? 'Offsite' : 'In Yard'}</b>` : '<b class="nil">—</b>'}</div></div>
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

/* ---------- Add Inspection ---------- */
function viewInventoryInspect() {
  const c = ui.invCar ? car(ui.invCar) : null,
    f = (ui.invForm && ui.invForm.car === (c && c.id) && ui.invForm) || (ui.invForm = { car: c ? c.id : null, d: { date: S().today, checklist: {} }, photos: {}, logbook: null, bad: {} }),
    d = f.d,
    l = c ? invLast(c) : null,
    pend = invCars().filter((x) => invNeedsInspect(x)).length,
    off = !c,
    users = (S().users || []).filter((u) => u.active),
    checked = INV_ITEMS.filter(([k]) => d.checklist[k]).length,
    photoCount = INV_ANGLES.filter(([k]) => f.photos[k] || (c && invPhoto(c, k))).length,
    bad = (k) => (f.bad[k] ? ' bad' : ''),
    status = l
      ? `<span class="pill ${l.result === 'passed' ? 'good' : 'orange'} big">${l.result === 'passed' ? IC.check + ' Passed' : IC.info + ' Needs Attention'}</span><small>Last: ${esc(l.ref)} · ${srcDate(l.date)}</small>`
      : `<span class="pill gray big">${IC.clock} Not Started</span>`;
  const missing = Object.keys(f.bad).length;
  return {
    title: 'Add Inspection',
    icon: IC.target,
    crumbs: [['inventory', 'Inventory'], ['inventory-records', 'Inspections']],
    sub: 'Select a vehicle, then capture the physical inspection details and condition.',
    html: `${missing ? `<div class="ierr">${IC.info}<div><b>Inspection not saved – ${pl(missing, 'required field')} ${missing === 1 ? 'is' : 'are'} missing</b><span>Fix the fields highlighted in red, then click Save Inspection again.</span></div></div>` : ''}
      ${invPicker(c, { filter: invCanInspect, hint: `● ${pl(pend, 'vehicle')} pending inspection`, status: `<div class="ist-h red-h">${IC.list} Inspection Status</div><div class="ist-b">${status}</div>` })}
      <form id="invIF" class="igrid3${off ? ' off' : ''}" novalidate autocomplete="off">
        <div class="panel rh">${panelH(IC.list, 'Inspection Details')}
          <label class="sf${bad('date')}"><span>Inspection Date <i class="req">*</i></span><input type="date" name="date" value="${esc(d.date || S().today)}" max="${S().today}" ${off ? 'disabled' : ''}></label>
          <label class="sf${bad('inspector_id')}"><span>Inspector <i class="req">*</i></span><select name="inspector_id" ${off ? 'disabled' : ''}><option value="">Select inspector</option>${users.map((u) => `<option value="${u.id}" ${+d.inspector_id === u.id ? 'selected' : ''}>${esc(u.name)}</option>`).join('')}</select></label>
          <label class="sf${bad('odometer')}"><span>Odometer Reading <i class="req">*</i></span><span class="kes km"><input name="odometer" inputmode="numeric" placeholder="e.g. ${c && c.mileage ? K(c.mileage) : '125,430'}" value="${esc(d.odometer || '')}" ${off ? 'disabled' : ''}><b>km</b></span></label>
          <label class="sf${bad('condition')}"><span>Overall Vehicle Condition <i class="req">*</i></span><select name="condition" ${off ? 'disabled' : ''}><option value="">Select condition</option>${Object.entries(INV_COND).map(([k, v]) => `<option value="${k}" ${d.condition === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
          <label class="sf grow"><span>Inspection Notes</span><textarea name="notes" maxlength="1000" placeholder="Note any damage, missing items or repairs needed…" ${off ? 'disabled' : ''}>${esc(d.notes || '')}</textarea></label>
        </div>
        <div class="panel rh">${panelH(IC.list, 'Inspection Checklist', `<span class="hcount">${checked} of 6 checked</span>`)}
          <table class="ichk"><thead><tr><th>Item</th><th>Condition</th><th>Options</th></tr></thead><tbody>${INV_ITEMS.map(([k, label, ic, opts]) => `<tr class="${f.bad['c_' + k] ? 'bad' : ''}"><td>${ic}<b>${label}</b></td><td><select name="c_${k}" ${off ? 'disabled' : ''}><option value="">Select</option>${opts.map(([v, t]) => `<option value="${v}" ${d.checklist[k] === v ? 'selected' : ''}>${t}</option>`).join('')}</select></td><td class="opts">${opts.map((o) => o[1]).join(' / ')}</td></tr>`).join('')}</tbody></table>
          <div class="ilb${bad('logbook')}"><h4>${IC.doc} Attach Logbook <i class="req">*</i></h4><div class="ilb-g"><div class="ilb-drop" data-lb>${IC.upload}<span>Drag and drop the logbook copy here, or</span><button type="button" class="btn sm red-o" data-lbpick ${off ? 'disabled' : ''}>${IC.upload} Choose File</button></div>
            <div class="ilb-i"><small>Allowed: JPG, PNG, PDF<br>Max size: 10 MB</small><div class="ilb-f">${f.logbook ? `${IC.doc} ${esc(f.logbook.name)}` : c && c.logbook_file ? `${IC.check} Logbook copy on file` : 'No file uploaded yet'}</div><small>Required when the logbook is marked “With Us”.</small></div></div>
            <input type="file" id="invLb" accept="application/pdf,image/jpeg,image/png" hidden></div>
        </div>
        <div class="panel rh">${panelH(IC.camera || IC.eye, 'Vehicle Photos', `<span class="hcount">${photoCount} of 6</span>`)}
          <div class="iup" data-ph>${IC.upload}<b>Upload Vehicle Photos</b><span>Drag and drop or click to browse<br>(Front, Back, Left, Right, Interior, Engine)</span><button type="button" class="btn sm red-o" data-phpick ${off ? 'disabled' : ''}>${IC.upload} Choose Files</button></div>
          <small class="muted c">Allowed: JPG, PNG &nbsp;|&nbsp; Max size: 5 MB per file</small>
          <div class="islots">${INV_ANGLES.map(([k, l]) => {
            const nf = f.photos[k],
              old = c && invPhoto(c, k);
            return `<div class="islot"><button type="button" data-slot="${k}" ${off ? 'disabled' : ''} aria-label="${l} photo">${nf ? `<img src="${URL.createObjectURL(nf)}" alt="">` : old ? `<img src="${old.thumb}" alt="">` : IC.plus}</button><span>${l}</span></div>`;
          }).join('')}</div>
          <input type="file" id="invPh" accept="image/jpeg,image/png" multiple hidden><input type="file" id="invPh1" accept="image/jpeg,image/png" hidden>
        </div>
      </form>
      <div class="err" id="invErr"></div>
      <div class="src-acts plain"><button type="button" class="btn big" id="invCancel">${IC.back} Cancel</button><span class="grow"></span><button type="button" class="btn red big" id="invSave" ${off ? 'disabled' : ''}>${IC.check} Save Inspection</button></div>`,
    bind: () => bindInventoryInspect(c, f),
  };
}
function bindInventoryInspect(c, f) {
  invBindPicker(invCanInspect, (x) => {
    ui.invCar = x ? x.id : null;
    ui.invForm = null;
    render();
  });
  $('#invCancel').onclick = () => {
    ui.invForm = null;
    ui.invCar = null;
    location.hash = '#/inventory-records';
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
  form.addEventListener('change', () => {
    collect();
    const n = INV_ITEMS.filter(([k]) => f.d.checklist[k]).length;
    $$('.hcount')[0].textContent = `${n} of 6 checked`;
  });
  const lb = $('#invLb'),
    takeLb = (file) => {
      if (!file) return;
      if (file.size > 10 * 1048576) return ($('#invErr').textContent = 'The logbook file is over 10 MB.');
      collect();
      f.logbook = file;
      render();
    };
  $('[data-lbpick]').onclick = () => lb.click();
  lb.onchange = (e) => takeLb(e.target.files[0]);
  const ph = $('#invPh'),
    ph1 = $('#invPh1'),
    takePh = (files, angle) => {
      collect();
      const free = INV_ANGLES.map(([k]) => k).filter((k) => !f.photos[k] && !invPhoto(c, k));
      [...files].forEach((file, i) => {
        if (file.size > 5 * 1048576) return ($('#invErr').textContent = `${file.name} is over 5 MB.`);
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
  ph1.onchange = (e) => takePh(e.target.files, slot);
  [
    ['[data-ph]', (fs) => takePh(fs)],
    ['[data-lb]', (fs) => takeLb(fs[0])],
  ].forEach(([sel, fn]) => {
    const z = $(sel);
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
    const btn = e.currentTarget;
    btn.disabled = true;
    try {
      if (f.logbook) {
        const fd = new FormData();
        fd.append('car_id', c.id);
        fd.append('file', f.logbook);
        await API.upload('logbooks.upload', fd);
        f.logbook = null;
        c.logbook_file = true;
      }
      for (const [k] of INV_ANGLES) {
        if (!f.photos[k]) continue;
        const fd = new FormData();
        fd.append('car_id', c.id);
        fd.append('angle', k);
        fd.append('file', f.photos[k]);
        await API.upload('inspections.photo', fd);
        delete f.photos[k];
      }
      const r = await API.post('inspections.save', {
        car_id: c.id,
        date: d.date,
        inspector_id: d.inspector_id,
        odometer: d.odometer,
        condition: d.condition,
        notes: d.notes,
        checklist: d.checklist,
      });
      ui.invForm = null;
      await loadState();
      render();
      invInspected(car(c.id), r);
    } catch (x) {
      $('#invErr').textContent = x.message;
      btn.disabled = false;
    }
  };
}
function invInspected(c, r) {
  const ok = r.result === 'passed';
  srcDone(
    ok ? 'Inspection Saved – Passed' : 'Inspection Saved – Needs Attention',
    ok
      ? `${esc(c.plate || invName(c))} passed inspection and can now be made Available.`
      : `${esc(c.plate || invName(c))} has problems to fix before it can be sold.`,
    [
      [IC.tag, 'Inspection Reference:', r.ref, true],
      [IC.car, 'Registration Number:', c.plate],
      [IC.car, 'Make / Model:', invName(c)],
      [IC.clipCheck, 'Condition:', INV_COND[c.condition] || '—'],
      [IC.clock, 'Odometer:', invKm(c)],
    ],
    ok
      ? 'Next: update the vehicle’s status to Available so it can be sold.'
      : 'Fix the problems noted, then inspect the vehicle again.',
    [
      { label: `${IC.eye} View Vehicle`, fn: async () => setTimeout(() => invView(c), 0) },
      { label: `${IC.list} Back to Records`, fn: async () => (location.hash = '#/inventory-records') },
      ok
        ? { label: `${IC.refresh} Update Status`, cls: 'primary', fn: async () => invGo('inventory-status', c.id) }
        : { label: `${IC.clipCheck} Inspect Again`, cls: 'primary', fn: async () => invGo('inventory-inspect', c.id) },
    ]
  );
}

/* ---------- Update Vehicle Status ---------- */
function viewInventoryStatus() {
  const c = ui.invCar ? car(ui.invCar) : null,
    st = c ? invStage(c) : null,
    off = !c || c.status === 'sold',
    sel = ui.invNew || '',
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
    rows = (list) => list.map(([a, b]) => `<div class="vd"><span>${a}</span><b>${b}</b></div>`).join('');
  return {
    title: 'Update Vehicle Status',
    icon: IC.target,
    crumbs: [['inventory', 'Inventory']],
    crumb: 'Update Status',
    sub: 'Change the current status of the vehicle and add relevant details.',
    html: `${invPicker(c, { filter: (x) => x.status !== 'sold', big: true, hint: 'Sold vehicles cannot be updated', status: `<div class="cst"><b>Current Status</b>${c ? invPill(st) : '<span class="pill gray">Not selected</span>'}</div>` })}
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
                ['Location:', `<span class="tag">${c.location === 'offsite' ? 'Offsite' : 'In Yard'}</span>`],
              ])
            : `<div class="nov">${IC.car}<b>No vehicle selected</b><span>Search for a vehicle above to see its details here.</span></div>`
        }</div>
        <div class="panel rh">${panelH(IC.edit, 'Update Vehicle Status')}
          <form id="invSF" novalidate>
          <label class="sf"><span>New Status <i class="req">*</i></span><select name="status" id="invNew" ${off ? 'disabled' : ''}><option value="">Select new status</option>${c ? choices.map((k) => `<option value="${k}" ${sel === k ? 'selected' : ''} ${canPick(k) ? '' : 'disabled'}>${INV_STAGE[k][0]} — ${why(k)}</option>`).join('') + `<option disabled>Sold — Set from the Sales module</option>` : ''}</select></label>
          <label class="sf"><span>Status Date <i class="req">*</i></span><input type="date" name="date" value="${S().today}" max="${S().today}" ${off ? 'disabled' : ''}></label>
          <label class="sf"><span>Remarks <small class="auto">(Optional${sel === 'reserved' ? '; required for Reserved: who it is held for' : ''})</small></span><textarea name="remarks" id="invRem" maxlength="500" placeholder="Add a note about this status change…" ${off ? 'disabled' : ''}></textarea><small class="cnt0" id="invCnt">0 / 500</small></label>
          ${c ? `<div class="sflow">${invPill(st)}${IC.chevR}${sel ? invPill(sel) : '<span class="pill q">?</span>'}</div>` : `<div class="snote">${IC.info} Select a vehicle first to enable the status fields.</div>`}
          ${c && c.status === 'sold' ? `<div class="snote">${IC.info} Sold vehicles cannot be updated.</div>` : ''}
          ${c && !l && c.status === 'prep' ? `<div class="snote">${IC.info} This vehicle has not been inspected. It can be made Available after it passes inspection. <a href="#" data-insp="${c.id}">Add inspection</a></div>` : ''}
          </form>
        </div>
        <div class="panel rh">${panelH(IC.info, 'Vehicle Status Guide')}
          <table class="sguide"><thead><tr><th>Status</th><th>Description</th></tr></thead><tbody>${['pending', 'available', 'reserved', 'sold', 'unavailable', 'withdrawn', 'attention']
            .map((k) => `<tr class="${st === k ? 'cur' : ''}"><td>${invPill(k)}</td><td>${INV_STAGE[k][3]}${st === k ? '<em>Current</em>' : ''}</td></tr>`)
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
          render();
        }
      );
      invBindActions();
      $('#invBack').onclick = () => (location.hash = '#/inventory-records');
      $('#invCancel').onclick = () => {
        ui.invNew = '';
        ui.invCar = null;
        location.hash = '#/inventory-records';
      };
      if (!c || off) return;
      $('#invNew').onchange = (e) => {
        const rem = $('#invRem').value;
        ui.invNew = e.target.value;
        render();
        $('#invRem').value = rem;
        $('#invCnt').textContent = `${rem.length} / 500`;
      };
      $('#invRem').oninput = (e) => ($('#invCnt').textContent = `${e.target.value.length} / 500`);
      $('#invUpd').onclick = async (e) => {
        const fm = $('#invSF'),
          to = fm.status.value;
        if (to === 'reserved' && !fm.remarks.value.trim())
          return ($('#invErr').textContent = 'Add a remark saying who the vehicle is reserved for.');
        e.currentTarget.disabled = true;
        try {
          await API.post('cars.set_status', { car_id: c.id, status: to, date: fm.date.value, remarks: fm.remarks.value });
          const from = st;
          ui.invNew = '';
          await loadState();
          render();
          srcDone(
            'Status Updated Successfully!',
            `${esc(c.plate || invName(c))} is now ${INV_STAGE[to][0]}.`,
            [
              [IC.car, 'Registration Number:', c.plate],
              [IC.car, 'Make / Model:', invName(c)],
              [IC.refresh, 'Previous Status:', INV_STAGE[from][0]],
              [IC.check, 'New Status:', INV_STAGE[to][0]],
              [IC.cal, 'Status Date:', srcDate(fm.date.value)],
            ],
            'The change has been saved and logged in the vehicle’s history.',
            [
              { label: `${IC.eye} View Vehicle`, fn: async () => setTimeout(() => invView(car(c.id)), 0) },
              { label: `${IC.list} Back to Records`, cls: 'primary', fn: async () => (location.hash = '#/inventory-records') },
            ]
          );
        } catch (x) {
          $('#invErr').textContent = x.message;
          e.target.disabled = false;
        }
      };
    },
  };
}

/* ---------- vehicle and inspection windows ---------- */
function invView(c) {
  if (!c) return;
  const st = invStage(c),
    l = invLast(c),
    s = invSrc(c),
    ins = invInspections(c.id),
    hist = (S().status_log || []).filter((x) => x.car_id === c.id),
    rows = (list) =>
      list
        .filter(Boolean)
        .map(([a, b]) => `<div class="rv"><span>${a}:</span><b>${b == null || b === '' ? '—' : b}</b></div>`)
        .join(''),
    box = (ic, t, body) => `<div class="rbox"><div class="rbox-h">${ic}<b>${t}</b></div>${body}</div>`,
    stat = (lb, v, cls = '') => `<div class="dstat"><span>${lb}</span><b class="${cls}">${v}</b></div>`,
    d = invDays(c);
  const bg = modal(
    `<span class="mh-ic">${IC.car}</span><span class="mh-t"><b>${esc(c.plate || '—')} · ${esc(invName(c))}</b><small><em>${esc(c.stock_no || '')}</em>${s ? ` · ${esc(s.ref)}` : ''} · in stock since ${srcDate(c.in_date)}</small></span><span class="mh-p">${invPill(st)}${invOwnPill(c)}${invLocPill(c)}</span>`,
    `<div class="dstats">${stat('Days in Stock', c.status === 'sold' ? 'Sold' : d != null ? d : '—')}${stat('Odometer', invKm(c))}${stat('Condition', l ? INV_COND[l.condition] : 'Not inspected', l ? (l.result === 'passed' ? 'g' : 'r') : '')}${stat('Logbook', c.logbook_status === 'with_us' ? 'With Us' : c.logbook_status === 'not_received' ? 'Not yet Received' : '—')}</div>
    <div class="rgrid fg">
      ${box(IC.car, 'Vehicle Details', rows([['Registration Number', esc(c.plate)], ['Make', esc(c.make)], ['Model', esc(c.model)], ['Year', c.year], ['Colour', esc(c.color)], ['Chassis Number', esc(c.chassis)], ['Engine No.', esc(c.engine_no)], ['Log Book No.', esc(c.logbook_no)], ['Stock No.', esc(c.stock_no)], ['Sourcing Reference', s ? `<a href="#" data-src="${s.id}" class="ulink">${esc(s.ref)}</a>` : '']]))}
      <div class="rcol">
        ${box(IC.clipCheck, 'Latest Inspection', l ? rows([['Reference', `<a href="#" data-ins="${l.id}" class="ulink">${esc(l.ref)}</a>`], ['Result', l.result === 'passed' ? 'Passed' : 'Needs Attention'], ['Date', srcDate(l.date)], ['Inspector', esc(l.inspector)], ['Condition', INV_COND[l.condition]], ['Notes', esc(l.notes)]]) : '<div class="muted">Not inspected yet.</div>')}
        ${box(IC.refresh, 'Status History', hist.length ? rows(hist.slice(0, 6).map((x) => [srcDate(x.date), `${INV_STAGE[x.to] ? INV_STAGE[x.to][0] : esc(x.to)}${x.remarks ? ' – ' + esc(x.remarks) : ''}`])) : '<div class="muted">No status changes yet.</div>')}
      </div>
    </div>
    ${(c.photos || []).length ? `<div class="vphotos">${INV_ANGLES.map(([k, lb]) => {
      const p = invPhoto(c, k);
      return p ? `<a href="${p.url}" target="_blank" rel="noopener"><img src="${p.thumb}" alt="${lb}"><span>${lb}</span></a>` : '';
    }).join('')}${(c.photos || []).filter((p) => !p.angle).slice(0, 6).map((p) => `<a href="${p.url}" target="_blank" rel="noopener"><img src="${p.thumb}" alt="Photo"></a>`).join('')}</div>` : ''}
    ${ins.length > 1 ? `<div class="muted dby">${pl(ins.length, 'inspection')}: ${ins.map((x) => `<a href="#" data-ins="${x.id}">${esc(x.ref)}</a>`).join(', ')}</div>` : ''}`,
    [
      { label: 'Close', cls: 'f-left' },
      c.status !== 'sold' ? { label: `${IC.clipCheck} Inspect`, fn: async () => invGo('inventory-inspect', c.id) } : null,
      c.status !== 'sold' ? { label: `${IC.refresh} Update Status`, cls: 'primary', fn: async () => invGo('inventory-status', c.id) } : null,
    ].filter(Boolean),
    'xwide'
  );
  bg.classList.add('src-m');
  $$('[data-ins]', bg).forEach(
    (a) =>
      (a.onclick = (e) => {
        e.preventDefault();
        bg.remove();
        invInspView((S().inspections || []).find((x) => x.id === +a.dataset.ins));
      })
  );
  $$('[data-src]', bg).forEach(
    (a) =>
      (a.onclick = (e) => {
        e.preventDefault();
        bg.remove();
        srcModal(srcList().find((r) => r.id === +a.dataset.src));
      })
  );
}
function invInspView(x) {
  if (!x) return;
  const c = car(x.car_id),
    opt = (k, v) => ((INV_ITEMS.find((i) => i[0] === k) || [, , , []])[3].find((o) => o[0] === v) || [, v || '—'])[1];
  const bg = modal(
    `<span class="mh-ic">${IC.clipCheck}</span><span class="mh-t"><b>Inspection ${esc(x.ref)}</b><small>${esc(c ? `${c.plate || ''} · ${invName(c)}` : '')} · ${srcDate(x.date)} · by ${esc(x.inspector || '—')}</small></span><span class="mh-p"><span class="pill ${x.result === 'passed' ? 'good' : 'orange'}">${x.result === 'passed' ? 'Passed' : 'Needs Attention'}</span></span>`,
    `<div class="dstats">${['Odometer', 'Condition', 'Inspector', 'Date'].map((l, i) => `<div class="dstat"><span>${l}</span><b>${[x.odometer != null ? K(x.odometer) + ' km' : '—', INV_COND[x.condition] || '—', esc(x.inspector || '—'), srcDate(x.date)][i]}</b></div>`).join('')}</div>
    <table class="ichk view"><thead><tr><th>Item</th><th>Condition</th></tr></thead><tbody>${INV_ITEMS.map(([k, l, ic]) => `<tr><td>${ic}<b>${l}</b></td><td>${opt(k, x.checklist[k])}</td></tr>`).join('')}</tbody></table>
    ${x.notes ? `<div class="hint">${esc(x.notes)}</div>` : ''}`,
    [
      { label: 'Close', cls: 'f-left' },
      c ? { label: `${IC.eye} View Vehicle`, cls: 'primary', fn: async () => setTimeout(() => invView(c), 0) } : null,
    ].filter(Boolean),
    'wide'
  );
  bg.classList.add('src-m');
}
