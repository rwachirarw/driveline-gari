'use strict';

/* ================= REPORTS (Figma 16–19, Dec 2026) =================
   Sales, Collections, Stock and Profit reports, built from the data the app already has.
   Print prints the page; Export PDF opens the same print window (choose "Save as PDF");
   Excel downloads the table as a CSV file that Excel opens. */

const RP_PER = { month: 'This month', last: 'Last month', quarter: 'Last 3 months', year: 'This year', all: 'All time' };
function rpRange(k) {
  return k === 'all' ? ['0000-01-01', '9999-12-31'] : invRange(k);
}
const rpLabel = (k) => {
  const [a, b] = rpRange(k);
  return k === 'all' ? 'All time' : `${srcDate(a)} – ${srcDate(b)}`;
};
/** Weekly buckets over a period (1–7, 8–14, …) or months for longer periods. */
function rpBuckets(from, to) {
  const out = [];
  if (from === '0000-01-01') {
    for (let i = 5; i >= 0; i--) {
      const m = addMonthsP(S().today.slice(0, 7), -i);
      out.push([m + '-01', m + '-31', srcMonth(m).slice(0, 3)]);
    }
    return out;
  }
  if (slDays(from, to) > 40) {
    for (let m = from.slice(0, 7); m <= to.slice(0, 7); m = addMonthsP(m, 1)) out.push([m + '-01', m + '-31', srcMonth(m).slice(0, 3)]);
    return out;
  }
  let d = D(from);
  while (d <= D(to)) {
    const a = d.toISOString().slice(0, 10),
      e = new Date(Math.min(d.getTime() + 6 * 864e5, D(to).getTime())).toISOString().slice(0, 10);
    out.push([a, e, `${+a.slice(8)}–${+e.slice(8)} ${srcMonth(e.slice(0, 7)).slice(0, 3)}`]);
    d = new Date(D(e).getTime() + 864e5);
  }
  return out;
}
function rpCSV(name, rows) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['﻿' + rows.map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\n')], { type: 'text/csv' }));
  a.download = `${name}_${S().today}.csv`;
  a.click();
}
const rpHead = () => `<button type="button" class="btn" id="rpPrint">${IC.print} Print</button><button type="button" class="btn" id="rpXls">${IC.dl} Excel</button><button type="button" class="btn red" id="rpPdf">${IC.dl} Export PDF</button>`;
function rpBar(filters) {
  return `<form class="panel rpbar" id="rpF">${filters.map(([id, label, list, cur]) => `<label class="ff"><span>${label}</span><select id="${id}">${list.map(([v, l]) => `<option value="${esc(v)}" ${String(cur) === String(v) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`).join('')}<button type="submit" class="btn dark">${IC.refresh} Generate</button></form>`;
}
const rpTile = (cls, l, v, sub) => `<div class="rptile ${cls}"><span>${l}</span><b>${v}</b><small>${sub || ''}</small></div>`;
function rpBind(key, ids, csv) {
  $('#rpF').onsubmit = (e) => {
    e.preventDefault();
    const o = {};
    ids.forEach((id) => (o[id] = $('#' + id).value));
    ui[key] = o;
    ui.rpAll = false;
    render();
  };
  ids.forEach((id) => ($('#' + id).onchange = () => $('#rpF').requestSubmit()));
  $('#rpPrint').onclick = $('#rpPdf').onclick = () => window.print();
  $('#rpXls').onclick = csv;
  if ($('#rpAll'))
    $('#rpAll').onclick = (e) => {
      e.preventDefault();
      ui.rpAll = !ui.rpAll;
      render();
    };
  $$('[data-sale]').forEach(
    (a) =>
      (a.onclick = (e) => {
        e.preventDefault();
        slOpen(+a.dataset.sale);
      })
  );
}
const rpMore = (n, total) => (total > n ? `<a href="#" id="rpAll" class="vall">${ui.rpAll ? 'Show fewer' : `Showing ${n} of ${total} · View all`}</a>` : `<span class="muted">${pl(total, 'row')}</span>`);
const rpHbars = (rows, max, fmt) => `<ul class="rph">${rows.map(([l, v, cls, right]) => `<li><span>${esc(l)}</span><span class="bar"><i class="${cls || ''}" style="width:${max ? Math.max(2, (v / max) * 100) : 0}%"></i></span><b>${right ?? fmt(v)}</b></li>`).join('')}</ul>`;
const rpChartOpts = (stack) => ({
  maintainAspectRatio: false,
  plugins: { legend: { display: !!stack, position: 'top', align: 'start', labels: { boxWidth: 12, font: { size: 11 } } } },
  scales: { x: { stacked: !!stack, grid: { display: false } }, y: { stacked: !!stack, beginAtZero: true } },
});

/* ---------- Sales Report ---------- */
function viewReportSales() {
  const F = { per: 'month', type: '', agent: '', make: '', ...(ui.rpS || {}) },
    [from, to] = rpRange(F.per),
    all = slList().filter((s) => (s.date || '') >= from && (s.date || '') <= to && (!F.type || s.type === F.type) && (!F.agent || String(s.agent_id) === F.agent) && (!F.make || (car(s.car_id) || {}).make === F.make)),
    prevR = F.per === 'month' ? invRange('last') : null,
    prev = prevR ? slList().filter((s) => (s.date || '') >= prevR[0] && (s.date || '') <= prevR[1]) : null,
    value = sum(all.map((s) => num(s.price))),
    ask = (s) => num(((car(s.car_id) || {}).ask ?? (car(s.car_id) || {}).ask_price)),
    disc = sum(all.map((s) => Math.max(0, ask(s) - num(s.price)))),
    asks = sum(all.map(ask)),
    by = (t) => all.filter((s) => s.type === t),
    maxT = Math.max(1, ...Object.keys(SL_TYPE).map((t) => sum(by(t).map((s) => num(s.price))))),
    rows = all.slice().sort((a, b) => String(b.date).localeCompare(String(a.date))),
    shown = ui.rpAll ? rows : rows.slice(0, 8),
    makes = [...new Set(invCars().map((c) => c.make).filter(Boolean))].sort(),
    staff = (S().users || []).filter((u) => u.active);
  return {
    title: 'Sales Report',
    icon: IC.chart,
    sub: 'Cars sold, their value and how they were paid for, over the period you choose.',
    head: rpHead(),
    html: `${rpBar([
      ['per', 'Period', Object.entries(RP_PER), F.per],
      ['type', 'Payment Type', [['', 'All types'], ...Object.entries(SL_TYPE)], F.type],
      ['agent', 'Salesperson', [['', 'All staff'], ...staff.map((u) => [String(u.id), u.name])], F.agent],
      ['make', 'Make', [['', 'All makes'], ...makes.map((m) => [m, m])], F.make],
    ])}
      <div class="rptiles">${rpTile('red', 'Cars Sold', all.length, prev ? `${all.length >= prev.length ? '▲' : '▼'} ${Math.abs(all.length - prev.length)} vs last month` : rpLabel(F.per))}${rpTile('blue', 'Sales Value', 'KES ' + slShort(value), prev && sum(prev.map((s) => num(s.price))) ? `${value >= sum(prev.map((s) => num(s.price))) ? '▲' : '▼'} ${Math.abs(Math.round((value / sum(prev.map((s) => num(s.price))) - 1) * 100))}% vs last month` : '')}${rpTile('gray', 'Average Price', 'KES ' + slShort(all.length ? value / all.length : 0), 'per car sold')}${rpTile('amber', 'Discounts Given', 'KES ' + slShort(disc), asks ? `${((disc / asks) * 100).toFixed(1)}% of asking prices` : '')}</div>
      <div class="sldash">
        <div class="panel">${panelH(IC.chart, 'Sales Value by Period (KES M)')}<div class="chart-box"><canvas id="rpC"></canvas></div></div>
        <div class="panel">${panelH(IC.pie, 'By Payment Type')}<div class="ipb">${rpHbars(Object.entries(SL_TYPE).map(([t, l]) => [l, sum(by(t).map((s) => num(s.price))), t]), maxT, (v) => 'KES ' + slShort(v))}
          <div class="rpcnt">${Object.entries(SL_TYPE).map(([t, l]) => `<div><b>${pl(by(t).length, 'car')}</b><small>${l}</small></div>`).join('')}</div></div></div>
      </div>
      <div class="panel">${panelH(IC.list, 'Sales in Period', rpMore(shown.length, rows.length))}
        ${rows.length ? `<div class="tbl-wrap"><table class="tbl rpt"><thead><tr><th>Sale No.</th><th>Date</th><th>Vehicle</th><th>Customer</th><th>Payment</th><th>Salesperson</th><th class="ra">Asking (KES)</th><th class="ra">Discount</th><th class="ra">Sold For (KES)</th></tr></thead><tbody>${shown
          .map((s) => {
            const c = car(s.car_id) || {};
            return `<tr><td><a href="#" class="sref" data-sale="${s.id}">${esc(s.ref)}</a></td><td>${srcDate(s.date).slice(0, 6)}</td><td><b>${esc(c.plate || '')} ${esc(c.model || '')}</b></td><td>${esc(s.buyer_name || '')}</td><td class="t-${s.type}">${SL_TYPE[s.type]}</td><td>${esc(slUser(s.agent_id))}</td><td class="ra">${ask(s) ? K(ask(s)) : '—'}</td><td class="ra o">${ask(s) > num(s.price) ? K(ask(s) - num(s.price)) : '—'}</td><td class="ra"><b>${K(s.price)}</b></td></tr>`;
          })
          .join('')}</tbody><tfoot><tr><td colspan="6"><b>Total (${pl(rows.length, 'sale')})</b></td><td class="ra"><b>${K(asks)}</b></td><td class="ra o"><b>${K(disc)}</b></td><td class="ra"><b>${K(value)}</b></td></tr></tfoot></table></div>` : '<div class="empty">No sales in this period.</div>'}
      </div>`,
    bind: () => {
      rpBind('rpS', ['per', 'type', 'agent', 'make'], () =>
        rpCSV('Sales_Report', [['Sale No.', 'Date', 'Reg. No.', 'Vehicle', 'Customer', 'Payment', 'Salesperson', 'Asking', 'Discount', 'Sold For']].concat(rows.map((s) => {
          const c = car(s.car_id) || {};
          return [s.ref, s.date, c.plate, invName(c), s.buyer_name, SL_TYPE[s.type], slUser(s.agent_id), ask(s), Math.max(0, ask(s) - num(s.price)), s.price];
        })))
      );
      if (!window.Chart) return;
      const b = rpBuckets(from, to),
        v = b.map(([a, e]) => all.filter((s) => s.date >= a && s.date <= e)),
        vals = v.map((x) => +(sum(x.map((s) => num(s.price))) / 1e6).toFixed(1));
      charts.push(new Chart($('#rpC'), { type: 'bar', data: { labels: b.map((x) => x[2]), datasets: [{ data: vals, backgroundColor: '#c8102e', borderRadius: 3, maxBarThickness: 44 }] }, options: { ...rpChartOpts(), plugins: { legend: { display: false }, tooltip: { callbacks: { label: (x) => `KES ${x.raw}M · ${pl(v[x.dataIndex].length, 'car')}` } } } } }));
    },
  };
}

/* ---------- Collections Report ---------- */
function viewReportCollection() {
  const F = { per: 'month', m: '', by: '', show: '', ...(ui.rpC || {}) },
    [from, to] = rpRange(F.per),
    pays = pyAll().filter((p) => p.approval !== 'pending' && p.date >= from && p.date <= to && (!F.m || (F.m === 'bank' ? ['bank', 'financier', 'cheque'].includes(p.method) : p.method === F.m)) && (!F.by || String(p.received_by || p.created_by) === F.by)),
    got = sum(pays.map((p) => num(p.amount) + num(p.late_fee))),
    owing = slList().filter((s) => num(s.balance) > 0),
    owed = sum(owing.map((s) => num(s.balance))),
    late = owing.filter((s) => s.pay_status === 'overdue'),
    lateAmt = sum(late.map((s) => num(s.balance))),
    age = (s) => (s.pay_status === 'overdue' && s.next_due ? slDays(s.next_due, S().today) : -1),
    ages = [
      ['Not yet due', sum(owing.filter((s) => age(s) < 0).map((s) => num(s.balance))), 'b'],
      ['1–30 days late', sum(owing.filter((s) => age(s) >= 0 && age(s) <= 30).map((s) => num(s.balance))), 'a'],
      ['31–60 days late', sum(owing.filter((s) => age(s) > 30 && age(s) <= 60).map((s) => num(s.balance))), 'o'],
      ['60+ days late', sum(owing.filter((s) => age(s) > 60).map((s) => num(s.balance))), 'r'],
    ],
    dueRows = owing.filter((s) => (F.show === 'late' ? s.pay_status === 'overdue' : true)).sort((a, b) => age(b) - age(a) || String(a.next_due || '9').localeCompare(String(b.next_due || '9'))),
    shown = ui.rpAll ? dueRows : dueRows.slice(0, 8),
    dueInPer = owing.filter((s) => s.next_due && s.next_due >= from && s.next_due <= to),
    rate = got + sum(dueInPer.map((s) => num(s.balance))) ? Math.round((got / (got + sum(dueInPer.map((s) => num(s.balance))))) * 100) : 100,
    staff = (S().users || []).filter((u) => u.active);
  return {
    title: 'Collections Report',
    icon: IC.wallet,
    sub: 'Money received, money still owed, and who is late, for the period you choose.',
    head: rpHead(),
    html: `${rpBar([
      ['per', 'Period', Object.entries(RP_PER), F.per],
      ['m', 'Method', [['', 'All methods'], ['mpesa', 'M-Pesa'], ['bank', 'Bank'], ['cash', 'Cash']], F.m],
      ['by', 'Received By', [['', 'All staff'], ...staff.map((u) => [String(u.id), u.name])], F.by],
      ['show', 'Show', [['', 'All balances'], ['late', 'Late only']], F.show],
    ])}
      <div class="rptiles">${rpTile('green', 'Collected', 'KES ' + slShort(got), pl(pays.length, 'payment'))}${rpTile('blue', 'Still Owed', 'KES ' + slShort(owed), `on ${pl(owing.length, 'sale')}`)}${rpTile('gray', 'Collection Rate', rate + '%', 'of amounts due in the period')}${rpTile('late', 'Overdue', 'KES ' + slShort(lateAmt), `${pl(new Set(late.map((s) => s.customer_id || s.buyer_name)).size, 'customer')} late`)}</div>
      <div class="sldash">
        <div class="panel">${panelH(IC.chart, 'Collected by Period and Method (KES M)')}<div class="chart-box"><canvas id="rpC"></canvas></div></div>
        <div class="panel">${panelH(IC.clock, 'Balances by Age')}<div class="ipb">${rpHbars(ages.map(([l, v, c]) => [l, v, c]), Math.max(1, ...ages.map((a) => a[1])), (v) => 'KES ' + slShort(v))}
          ${owed ? `<div class="hint bad">KES ${slShort(lateAmt)} overdue = ${Math.round((lateAmt / owed) * 100)}% of all balances</div>` : ''}</div></div>
      </div>
      <div class="panel">${panelH(IC.list, 'Due and Overdue Payments', rpMore(shown.length, dueRows.length))}
        ${dueRows.length ? `<div class="tbl-wrap"><table class="tbl rpt"><thead><tr><th>Customer</th><th>Phone</th><th>Sale</th><th>Vehicle</th><th>Due Date</th><th class="ra">Amount Due</th><th>Status</th><th>Last Payment</th></tr></thead><tbody>${shown
          .map((s) => {
            const c = car(s.car_id) || {},
              a = age(s),
              lp = s.payments[s.payments.length - 1],
              amt = s.type === 'credit' && a < 0 ? Math.min(num(s.credit_monthly), num(s.balance)) : num(s.balance);
            return `<tr class="${a >= 0 ? 'late' : ''}"><td><b>${esc(s.buyer_name || '')}</b></td><td>${esc(s.buyer_phone || '')}</td><td><a href="#" class="sref" data-sale="${s.id}">${esc(s.ref)}</a></td><td>${esc(c.plate || '')}</td><td>${s.next_due ? srcDate(s.next_due) : '—'}</td><td class="ra ${a >= 0 ? 'r2' : ''}"><b>${K(amt)}</b></td><td class="${a >= 0 ? 'r2' : s.type === 'bank' ? 'p2' : 'b2'}"><b>${a >= 0 ? pl(a, 'day') + ' late' : s.type === 'bank' ? `${esc(s.bank || 'Financer')} loan due` : 'On schedule'}</b></td><td class="muted">${lp ? `${slMethod(lp.method)} · ${srcDate(lp.date).slice(0, 6)}` : '—'}</td></tr>`;
          })
          .join('')}</tbody><tfoot><tr><td colspan="5"><b>Total overdue</b></td><td class="ra r2"><b>${K(lateAmt)}</b></td><td class="r2"><b>${pl(late.length, 'sale')}</b></td><td></td></tr></tfoot></table></div>` : '<div class="empty">Nothing is owed.</div>'}
      </div>`,
    bind: () => {
      rpBind('rpC', ['per', 'm', 'by', 'show'], () =>
        rpCSV('Collections_Report', [['Receipt', 'Date', 'Customer', 'Sale', 'Method', 'Reference', 'Amount', 'Late Fee', 'Received By']].concat(pays.map((p) => [p.ref, p.date, p.s.buyer_name, p.s.ref, slMethod(p.method), p.reference, p.amount, p.late_fee || '', slUser(p.received_by || p.created_by)])).concat([[], ['Balances'], ['Customer', 'Phone', 'Sale', 'Due Date', 'Balance', 'Days Late']]).concat(dueRows.map((s) => [s.buyer_name, s.buyer_phone, s.ref, s.next_due, s.balance, Math.max(0, age(s))])))
      );
      if (!window.Chart) return;
      const b = rpBuckets(from, to),
        grp = (ms) => b.map(([a, e]) => +(sum(pays.filter((p) => p.date >= a && p.date <= e && ms.includes(p.method)).map((p) => num(p.amount) + num(p.late_fee))) / 1e6).toFixed(2));
      charts.push(new Chart($('#rpC'), { type: 'bar', data: { labels: b.map((x) => x[2]), datasets: [{ label: 'M-Pesa', data: grp(['mpesa']), backgroundColor: '#15803d' }, { label: 'Bank', data: grp(['bank', 'financier', 'cheque']), backgroundColor: '#7c3aed' }, { label: 'Cash', data: grp(['cash']), backgroundColor: '#ca8a04' }] }, options: rpChartOpts(true) }));
    },
  };
}

/* ---------- Stock Report ---------- */
function viewReportStock() {
  const F = { st: '', make: '', loc: '', src: '', ...(ui.rpK || {}) },
    stock = invCars().filter((c) => !['sold', 'withdrawn'].includes(c.status)),
    ready = (c) => c.status === 'available' || c.status === 'reserved',
    cars = stock.filter((c) => (!F.st || (F.st === 'ready' ? ready(c) : !ready(c))) && (!F.make || c.make === F.make) && (!F.loc || (c.location || 'yard') === F.loc) && (!F.src || (F.src === 'third' ? c.ownership === 'consignment' : c.ownership !== 'consignment'))),
    days = (c) => invDays(c) || 0,
    cost = (c) => {
      const s = invSrc(c);
      return num(c.buy) || (s ? num(s.agreed_price) : 0);
    },
    over90 = cars.filter((c) => days(c) > 90),
    bk = [
      ['0–30 days', cars.filter((c) => days(c) <= 30).length, 'g'],
      ['31–60 days', cars.filter((c) => days(c) > 30 && days(c) <= 60).length, 'b'],
      ['61–90 days', cars.filter((c) => days(c) > 60 && days(c) <= 90).length, 'a'],
      ['Over 90 days', over90.length, 'r'],
    ],
    soldDays = slList().map(slDaysToSell).filter((x) => x != null),
    slow = cars.filter((c) => days(c) > 60).sort((a, b) => days(b) - days(a)),
    shown = ui.rpAll ? slow : slow.slice(0, 8),
    act = (c) => (c.status === 'reserved' ? ['Chase buyer', 'b2'] : !ready(c) ? ['Finish repairs', 'r2'] : days(c) > 120 ? ['Cut price 5%', 'r2'] : ['Feature online', 'r2']),
    makes = [...new Set(invCars().map((c) => c.make).filter(Boolean))].sort();
  return {
    title: 'Stock Report',
    icon: IC.car,
    sub: 'Every car in the yard, what it is worth and how long it has been waiting to sell.',
    head: rpHead(),
    html: `${rpBar([
      ['st', 'Status', [['', 'All in yard'], ['ready', 'Ready to sell'], ['notready', 'Not ready']], F.st],
      ['make', 'Make', [['', 'All makes'], ...makes.map((m) => [m, m])], F.make],
      ['loc', 'Location', [['', 'All locations'], ['yard', 'In yard'], ['offsite', 'Offsite']], F.loc],
      ['src', 'Source', [['', 'All sources'], ['yard', 'Yard-owned'], ['third', 'Third-party']], F.src],
    ])}
      <div class="rptiles">${rpTile('dark', 'Cars in Yard', cars.length, `KES ${slShort(sum(cars.map((c) => num((c.ask ?? c.ask_price)))))} at asking price`)}${rpTile('green', 'Ready to Sell', cars.filter((c) => c.status === 'available').length, `Available · ${cars.filter((c) => c.status === 'reserved').length} more reserved`)}${rpTile('amber', 'Not Ready', cars.filter((c) => !ready(c)).length, 'Inspection or repairs')}${rpTile('late', 'Over 90 Days', over90.length, `KES ${slShort(sum(over90.map(cost)))} tied up (cost)`)}</div>
      <div class="sldash">
        <div class="panel">${panelH(IC.chart, 'Cars in Yard by Make')}<div class="chart-box"><canvas id="rpC"></canvas></div></div>
        <div class="panel">${panelH(IC.clock, 'Days in Yard')}<div class="ipb">${rpHbars(bk.map(([l, v, c]) => [l, v, c, pl(v, 'car')]), Math.max(1, ...bk.map((x) => x[1])))}
          <div class="cukin"><b>Average: ${soldDays.length ? Math.round(sum(soldDays) / soldDays.length) : '—'} days in yard before sale</b></div></div></div>
      </div>
      <div class="panel">${panelH(IC.list, 'Slow-Moving Stock (over 60 days)', rpMore(shown.length, slow.length))}
        ${slow.length ? `<div class="tbl-wrap"><table class="tbl rpt"><thead><tr><th>Stock No.</th><th>Vehicle</th><th>Year</th><th>Status</th><th>Arrived</th><th class="ra">Days</th>${isMgr() ? '<th class="ra">Cost (KES)</th>' : ''}<th class="ra">Asking (KES)</th><th>Suggested Action</th></tr></thead><tbody>${shown
          .map((c) => {
            const a = act(c),
              st = invStage(c);
            return `<tr><td><a href="#" class="sref" data-car="${c.id}">${esc(c.stock_no || '')}</a></td><td><b>${esc(c.plate || '')} ${esc(c.model || '')}</b></td><td>${c.year || '—'}</td><td class="${st === 'available' ? 'g2' : st === 'reserved' ? 'b2' : 'o2'}"><b>${INV_STAGE[st][0]}</b></td><td>${srcDate(c.in_date)}</td><td class="ra r2"><b>${days(c)}</b></td>${isMgr() ? `<td class="ra">${cost(c) ? K(cost(c)) : '—'}</td>` : ''}<td class="ra">${num((c.ask ?? c.ask_price)) ? K((c.ask ?? c.ask_price)) : '—'}</td><td class="${a[1]}"><b>${a[0]}</b></td></tr>`;
          })
          .join('')}</tbody><tfoot><tr><td colspan="6"><b>Over 90 days: ${pl(over90.length, 'car')}</b></td>${isMgr() ? `<td class="ra"><b>${K(sum(over90.map(cost)))}</b></td>` : ''}<td class="ra"><b>${K(sum(over90.map((c) => num((c.ask ?? c.ask_price)))))}</b></td><td></td></tr></tfoot></table></div>` : '<div class="empty">No car has been in the yard over 60 days.</div>'}
      </div>`,
    bind: () => {
      rpBind('rpK', ['st', 'make', 'loc', 'src'], () =>
        rpCSV('Stock_Report', [['Stock No.', 'Reg. No.', 'Vehicle', 'Year', 'Status', 'Arrived', 'Days', 'Cost', 'Asking']].concat(cars.map((c) => [c.stock_no, c.plate, invName(c), c.year, INV_STAGE[invStage(c)][0], c.in_date, days(c), isMgr() ? cost(c) : '', (c.ask ?? c.ask_price)])))
      );
      $$('[data-car]').forEach(
        (a) =>
          (a.onclick = (e) => {
            e.preventDefault();
            invGo('inventory-vehicle', +a.dataset.car);
          })
      );
      if (!window.Chart) return;
      const mk = [...new Set(cars.map((c) => c.make || 'Other'))].sort((a, b) => cars.filter((c) => (c.make || 'Other') === b).length - cars.filter((c) => (c.make || 'Other') === a).length).slice(0, 8),
        cnt = (f) => mk.map((m) => cars.filter((c) => (c.make || 'Other') === m && f(c)).length);
      charts.push(new Chart($('#rpC'), { type: 'bar', data: { labels: mk, datasets: [{ label: 'Available', data: cnt((c) => c.status === 'available'), backgroundColor: '#15803d' }, { label: 'Reserved', data: cnt((c) => c.status === 'reserved'), backgroundColor: '#2563eb' }, { label: 'Not ready', data: cnt((c) => !ready(c)), backgroundColor: '#ca8a04' }] }, options: rpChartOpts(true) }));
    },
  };
}

/* ---------- Profit Report ---------- */
function viewReportProfit() {
  const F = { per: 'month', cmp: '6', make: '', src: '', ...(ui.rpP || {}) },
    [from, to] = rpRange(F.per),
    third = (c) => c.ownership === 'consignment',
    calc = (s) => {
      const c = car(s.car_id) || {},
        src = invSrc(c),
        buy = num(c.buy) || (src ? num(src.agreed_price) : 0),
        prep = sum((c.costs || []).map((x) => x.amount)),
        sold = num(s.price),
        profit = sold - buy - prep;
      return { s, c, buy, prep, sold, profit, margin: sold ? (profit / sold) * 100 : 0, days: slDaysToSell(s) };
    },
    rows = slList()
      .filter((s) => (s.date || '') >= from && (s.date || '') <= to && s.price != null && (!F.make || (car(s.car_id) || {}).make === F.make) && (!F.src || (F.src === 'third') === third(car(s.car_id) || {})))
      .map(calc)
      .sort((a, b) => String(b.s.date).localeCompare(String(a.s.date))),
    known = rows.filter((r) => r.buy > 0),
    val = sum(rows.map((r) => r.sold)),
    costT = sum(known.map((r) => r.buy + r.prep)),
    prof = sum(known.map((r) => r.profit)),
    soldK = sum(known.map((r) => r.sold)),
    shown = ui.rpAll ? rows : rows.slice(0, 8),
    byMake = {},
    makes = [...new Set(invCars().map((c) => c.make).filter(Boolean))].sort();
  known.forEach((r) => {
    const m = r.c.make || 'Other';
    byMake[m] = byMake[m] || { n: 0, p: 0, v: 0 };
    byMake[m].n++;
    byMake[m].p += r.profit;
    byMake[m].v += r.sold;
  });
  const mm = Object.entries(byMake).map(([m, x]) => [m, x.v ? (x.p / x.v) * 100 : 0, x.n]).sort((a, b) => b[1] - a[1]).slice(0, 6);
  if (!isMgr()) return { title: 'Profit Report', html: '<div class="empty">Only the owner and managers can see profit.</div>' };
  return {
    title: 'Profit Report',
    icon: IC.trend,
    sub: 'What each car cost, what it sold for, and the profit left after preparation costs.',
    head: rpHead(),
    html: `${rpBar([
      ['per', 'Period', Object.entries(RP_PER), F.per],
      ['cmp', 'Compare With', [['6', 'Last 6 months'], ['12', 'Last 12 months']], F.cmp],
      ['make', 'Make', [['', 'All makes'], ...makes.map((m) => [m, m])], F.make],
      ['src', 'Source', [['', 'All sources'], ['yard', 'Yard-owned'], ['third', 'Third-party']], F.src],
    ])}
      <div class="rptiles">${rpTile('dark', 'Sales Value', 'KES ' + slShort(val), pl(rows.length, 'car') + ' sold')}${rpTile('dark2', 'Cost of Cars Sold', 'KES ' + slShort(costT), 'buying price + preparation')}${rpTile('green', 'Gross Profit', 'KES ' + slShort(prof), soldK ? `${((prof / soldK) * 100).toFixed(1)}% margin` : '')}${rpTile('blue', 'Profit per Car', 'KES ' + slShort(known.length ? prof / known.length : 0), known.length < rows.length ? `${rows.length - known.length} sale(s) have no buying price` : 'average in the period')}</div>
      <div class="sldash">
        <div class="panel">${panelH(IC.chart, 'Gross Profit by Month (KES M)')}<div class="chart-box"><canvas id="rpC"></canvas></div></div>
        <div class="panel">${panelH(IC.pie, 'Margin by Make')}<div class="ipb">${mm.length ? rpHbars(mm.map(([m, p, n]) => [`${m} (${n})`, Math.max(0, p), p >= 14 ? 'g' : 'a', p.toFixed(1) + '%']), Math.max(20, ...mm.map((x) => x[1]))) : '<div class="empty sm">Add buying prices to see margins.</div>'}<small class="muted">Margin = profit ÷ selling price</small></div></div>
      </div>
      <div class="panel">${panelH(IC.list, 'Profit per Sale', rpMore(shown.length, rows.length))}
        ${rows.length ? `<div class="tbl-wrap"><table class="tbl rpt"><thead><tr><th>Sale No.</th><th>Vehicle</th><th>Source</th><th class="ra">Sold For</th><th class="ra">Buying Cost</th><th class="ra">Preparation</th><th class="ra">Profit (KES)</th><th class="ra">Margin</th><th class="ra">Days</th></tr></thead><tbody>${shown
          .map((r) => `<tr><td><a href="#" class="sref" data-sale="${r.s.id}">${esc(r.s.ref)}</a></td><td><b>${esc(r.c.plate || '')} ${esc(r.c.model || '')}</b></td><td class="muted">${third(r.c) ? 'Third-party' : 'Yard-owned'}</td><td class="ra">${K(r.sold)}</td><td class="ra">${r.buy ? K(r.buy) : '<span class="muted">not set</span>'}</td><td class="ra">${K(r.prep)}</td><td class="ra ${r.profit >= 0 ? 'g2' : 'r2'}"><b>${r.buy ? K(r.profit) : '—'}</b></td><td class="ra"><b>${r.buy ? r.margin.toFixed(1) + '%' : '—'}</b></td><td class="ra muted">${r.days ?? '—'}</td></tr>`)
          .join('')}</tbody><tfoot><tr><td colspan="3"><b>All ${pl(rows.length, 'sale')}</b></td><td class="ra"><b>${K(val)}</b></td><td class="ra"><b>${K(sum(known.map((r) => r.buy)))}</b></td><td class="ra"><b>${K(sum(known.map((r) => r.prep)))}</b></td><td class="ra g2"><b>${K(prof)}</b></td><td class="ra"><b>${soldK ? ((prof / soldK) * 100).toFixed(1) + '%' : '—'}</b></td><td class="ra"><b>${rows.filter((r) => r.days != null).length ? Math.round(sum(rows.map((r) => r.days || 0)) / rows.filter((r) => r.days != null).length) : '—'}</b></td></tr></tfoot></table></div>` : '<div class="empty">No sales in this period.</div>'}
      </div>`,
    bind: () => {
      rpBind('rpP', ['per', 'cmp', 'make', 'src'], () =>
        rpCSV('Profit_Report', [['Sale No.', 'Date', 'Reg. No.', 'Vehicle', 'Source', 'Sold For', 'Buying Cost', 'Preparation', 'Profit', 'Margin %', 'Days']].concat(rows.map((r) => [r.s.ref, r.s.date, r.c.plate, invName(r.c), third(r.c) ? 'Third-party' : 'Yard-owned', r.sold, r.buy, r.prep, r.buy ? r.profit : '', r.buy ? r.margin.toFixed(1) : '', r.days])))
      );
      if (!window.Chart) return;
      const n = +F.cmp,
        ms = [];
      for (let i = n - 1; i >= 0; i--) ms.push(addMonthsP(S().today.slice(0, 7), -i));
      const all = slList().filter((s) => s.price != null).map(calc).filter((r) => r.buy > 0),
        vals = ms.map((m) => +(sum(all.filter((r) => (r.s.date || '').startsWith(m)).map((r) => r.profit)) / 1e6).toFixed(2));
      charts.push(new Chart($('#rpC'), { type: 'bar', data: { labels: ms.map((m) => srcMonth(m).slice(0, 3)), datasets: [{ data: vals, backgroundColor: ms.map((m, i) => (i === ms.length - 1 ? '#15803d' : '#9fbfa8')), borderRadius: 3, maxBarThickness: 44 }] }, options: { ...rpChartOpts(), plugins: { legend: { display: false } } } }));
    },
  };
}
