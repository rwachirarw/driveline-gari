'use strict';

/* ================= SALES (Figma, Dec 2026) =================
   Sales Dashboard, New Sale, Sales Records, Sale Details, Record Payment and the receipt.
   The Sales menu has no Reservations or Installment Plans pages (Richard, 1 Dec 2026):
   reservations are made in Inventory → Update Status, and installments live on each sale. */

const slList = () => (S().sales || []).filter((s) => !s.reserved);
const slSale = (id) => (S().sales || []).find((s) => s.id === +id);
const slCust = (id) => (S().customers || []).find((c) => c.id === +id);
const SL_TYPE = { cash: 'Cash', credit: 'Installments', bank: 'Financer' };
const SL_METHODS = [
  ['mpesa', 'M-Pesa'],
  ['bank', 'Bank Transfer'],
  ['cash', 'Cash'],
  ['cheque', 'Cheque'],
];
const slMethod = (m) => ({ mpesa: 'M-Pesa', bank: 'Bank Transfer', cash: 'Cash', cheque: 'Cheque', financier: 'Financer', tradein: 'Trade-in', before: 'Before the system' })[m] || m || '—';
const slUser = (id) => ((S().users || []).find((u) => u.id === +id) || {}).name || '—';
const slPct = (s) => (s.payable ? Math.min(100, Math.round((num(s.paid) / s.payable) * 100)) : 0);
const slShort = (v) => {
  v = num(v);
  return v >= 1e6 ? +(v / 1e6).toFixed(1) + 'M' : v >= 1e3 ? +(v / 1e3).toFixed(0) + 'K' : String(Math.round(v));
};
const slDays = (a, b) => Math.round((D(b) - D(a)) / 864e5);
const SL_STATUS = {
  paid: ['Fully Paid', 'good'],
  partial: ['Partially Paid', 'info'],
  overdue: ['Overdue', 'orange'],
  reserved: ['Reserved', 'info'],
  unknown: ['Balance not confirmed', 'gray'],
};
function slStatusPill(s) {
  const [l, c] = SL_STATUS[s.pay_status] || SL_STATUS.partial;
  return `<span class="pill ${c}"><i class="dot"></i>${s.pay_status === 'partial' && s.type === 'credit' ? 'On Installments' : l}</span>`;
}
const slAvatar = (n) => `<span class="slav">${esc(initials(n || '?'))}</span>`;
/** "Installments · 6 months", "Financer · KCB Bank", "Cash · M-Pesa / cash" */
function slTypeLine(s) {
  const methods = [...new Set((s.payments || []).filter((p) => !['tradein', 'before'].includes(p.method)).map((p) => slMethod(p.method)))];
  const sub = s.type === 'credit' ? pl(s.credit_months || 0, 'month') : s.type === 'bank' ? s.bank || 'Financer' : methods.join(' / ') || '—';
  return `<span class="sltype ${s.type}"><i></i><b>${SL_TYPE[s.type]}</b><small>${esc(sub)}</small></span>`;
}
/** Days from the car arriving to the sale. */
function slDaysToSell(s) {
  const c = car(s.car_id);
  return c && c.in_date && s.date ? Math.max(0, slDays(c.in_date, s.date)) : null;
}
function slInRange(s, from, to) {
  return (s.date || '') >= from && (s.date || '') <= to;
}

/* ---------- Sales Dashboard ---------- */
function viewSalesDash() {
  const per = ui.slPer || 'month',
    [from, to] = invRange(per),
    all = slList(),
    sold = all.filter((s) => slInRange(s, from, to)),
    value = sum(sold.map((s) => num(s.price))),
    prevFrom = addMonthsP(from.slice(0, 7), -(per === 'quarter' ? 3 : per === 'year' ? 12 : 1)) + '-01',
    prevTo = new Date(D(from).getTime() - 864e5).toISOString().slice(0, 10),
    prev = all.filter((s) => slInRange(s, prevFrom, prevTo)),
    prevVal = sum(prev.map((s) => num(s.price))),
    days = sold.map(slDaysToSell).filter((x) => x != null),
    pdays = prev.map(slDaysToSell).filter((x) => x != null),
    avg = days.length ? Math.round(sum(days) / days.length) : 0,
    pavg = pdays.length ? Math.round(sum(pdays) / pdays.length) : null,
    owing = all.filter((s) => num(s.balance) > 0),
    overdue = owing.filter((s) => s.pay_status === 'overdue'),
    target = num(S().settings.sales_target),
    month = S().today.slice(0, 7),
    monthVal = sum(all.filter((s) => (s.date || '').startsWith(month)).map((s) => num(s.price))),
    left = Math.max(0, slDays(S().today, invRange('month')[1])),
    pct = target ? Math.round((monthVal / target) * 100) : 0,
    prevName = per === 'month' ? srcMonth(addMonthsP(month, -1)).slice(0, 3) : 'last period',
    delta = (a, b, fmt, better = 1) => {
      if (b == null) return '';
      const d = a - b;
      if (!d) return `<small class="muted">same as ${prevName}</small>`;
      const up = d > 0;
      return `<small class="${(up ? 1 : -1) * better > 0 ? 'g' : 'r'}">${up ? '↑' : '↓'} ${fmt(Math.abs(d))} vs ${prevName}</small>`;
    },
    byMake = {};
  sold.forEach((s) => {
    const c = car(s.car_id),
      m = (c && c.make) || 'Other';
    byMake[m] = byMake[m] || { n: 0, v: 0, d: [] };
    byMake[m].n++;
    byMake[m].v += num(s.price);
    const d = slDaysToSell(s);
    if (d != null) byMake[m].d.push(d);
  });
  const makes = Object.entries(byMake).sort((a, b) => b[1].n - a[1].n || b[1].v - a[1].v),
    top = makes.slice(0, 5),
    maxN = Math.max(1, ...top.map((x) => x[1].n)),
    speed = makes.filter((x) => x[1].d.length).map(([m, x]) => [m, Math.round(sum(x.d) / x.d.length)]).sort((a, b) => a[1] - b[1]).slice(0, 5),
    maxD = Math.max(1, ...speed.map((x) => x[1])),
    tileF = (cls, ic, l, v, sub) => `<div class="stile ${cls}"><span class="stile-ic">${ic}</span><div><span>${l}</span><b>${v}</b>${sub || ''}</div></div>`,
    pend = owing.slice().sort((a, b) => (a.pay_status === 'overdue' ? 0 : 1) - (b.pay_status === 'overdue' ? 0 : 1) || String(a.next_due || '9').localeCompare(String(b.next_due || '9'))).slice(0, 5);
  return {
    title: 'Sales Dashboard',
    icon: IC.tag,
    sub: 'Track sales performance, targets and money still to be collected.',
    head: `<label class="per per2">${IC.cal}<span><select id="slPer" aria-label="Period">${Object.entries(INV_PERIODS)
      .map(([k, l]) => `<option value="${k}" ${k === per ? 'selected' : ''}>${l}</option>`)
      .join('')}</select><small>${srcDate(from)} – ${srcDate(to)}</small></span></label>`,
    html: `<div class="stiles t4">
        ${tileF('s-red', IC.tag, 'Vehicles Sold', sold.length, delta(sold.length, prev.length, (x) => x))}
        ${tileF('s-green', IC.cash, 'Sales Value', 'KES ' + slShort(value), prevVal ? `<small class="${value >= prevVal ? 'g' : 'r'}">${value >= prevVal ? '↑' : '↓'} ${Math.abs(Math.round(((value - prevVal) / prevVal) * 100))}% vs ${prevName}</small>` : '')}
        ${tileF('s-blue', IC.clock, 'Avg. Days to Sell', pl(avg, 'day'), pavg != null && days.length ? delta(avg, pavg, (x) => pl(x, 'day') + (avg < pavg ? ' faster' : ' slower'), -1).replace(/ vs [^<]*/, '') : '')}
        ${tileF('s-amber', IC.wallet, 'Pending Payments', 'KES ' + slShort(sum(owing.map((s) => num(s.balance)))), `<small class="r">${pl(owing.length, 'sale')} · ${overdue.length} overdue</small>`)}
      </div>
      <div class="sldash">
        <div class="panel">${panelH(IC.trend, 'Revenue vs Target', '<span class="rlg"><i class="r"></i>Revenue <i class="t"></i>Target</span>')}
          <div class="rvt"><div class="rvt-l">
            <small>${srcMonth(month).split(' ')[0]} progress</small>
            ${target ? `<b class="big">${pct}%</b><span>of KES ${slShort(target)} target</span><div class="pbar"><i style="width:${Math.min(100, pct)}%"></i></div>` : `<b class="big">KES ${slShort(monthVal)}</b><span>No monthly target set. Add one in Settings.</span>`}
            <dl><dt>Achieved</dt><dd>${esc(KES(monthVal))}</dd>${target ? `<dt>Remaining</dt><dd class="r">${esc(KES(Math.max(0, target - monthVal)))}</dd>` : ''}<dt>Days left</dt><dd>${pl(left, 'day')}</dd></dl>
          </div><div class="chart-box"><canvas id="slRev"></canvas></div></div></div>
        <div class="panel">${panelH(IC.chart, 'Top-Selling Makes', '<span class="muted">Units sold</span>')}
          ${
            top.length
              ? `<ol class="tmk">${top.map(([m, x], i) => `<li><em>${i + 1}</em><b>${esc(m)}</b><span class="bar"><i style="width:${(x.n / maxN) * 100}%" class="${i ? 'l' : ''}"></i></span><strong>${x.n}</strong><small>KES ${slShort(x.v)}</small></li>`).join('')}</ol>
                <p class="muted tmk-f">${esc(top[0][0])} is ${Math.round((top[0][1].n / sold.length) * 100)}% of ${per === 'month' ? srcMonth(month).split(' ')[0] : 'these'} sales</p>`
              : '<div class="empty">No sales in this period.</div>'
          }</div>
        <div class="panel">${panelH(IC.wallet, 'Pending Payments', '<a href="#/sales-records" id="slAllPend" class="vall">View all →</a>')}
          ${
            pend.length
              ? `<div class="tbl-wrap"><table class="tbl slpend"><thead><tr><th>Customer</th><th>Vehicle</th><th>Balance</th><th>Due Date</th><th>Status</th></tr></thead><tbody>${pend
                  .map((s) => {
                    const c = car(s.car_id) || {},
                      late = s.pay_status === 'overdue',
                      soon = !late && s.next_due && slDays(S().today, s.next_due) <= 7;
                    return `<tr data-sale="${s.id}"><td><b>${esc(s.buyer_name || '—')}</b><div class="muted">${esc(s.buyer_phone || '')}</div></td><td><b>${esc(c.plate || '')}</b><div class="muted">${esc(invName(c))}</div></td>
                      <td class="nw"><b class="${late ? 'r' : ''}">${esc(KES(s.balance))}</b></td><td class="nw ${late ? 'r' : ''}">${s.next_due ? srcDate(s.next_due) : '—'}</td>
                      <td>${late ? '<span class="pill orange">Overdue</span>' : soon ? '<span class="pill warn">Due Soon</span>' : s.type === 'credit' ? '<span class="pill info">Installment</span>' : s.type === 'bank' ? '<span class="pill info">Financer</span>' : '<span class="pill info">Balance</span>'}</td></tr>`;
                  })
                  .join('')}</tbody></table></div>`
              : '<div class="empty">Nothing is owed on any sale.</div>'
          }</div>
        <div class="panel">${panelH(IC.clock, 'Avg. Days to Sell')}
          <div class="ads"><b>${avg}</b><span>days on average${pavg != null && days.length ? `<small class="${avg <= pavg ? 'g' : 'r'}">${avg <= pavg ? '↓' : '↑'} ${pl(Math.abs(avg - pavg), 'day')} vs ${prevName}</small>` : ''}</span></div>
          ${speed.length ? `<ul class="adsl">${speed.map(([m, d]) => `<li><span>${esc(m)}</span><span class="bar"><i style="width:${(d / maxD) * 100}%" class="${d <= 25 ? 'g' : d <= 35 ? 'a' : 'o'}"></i></span><b>${d} d</b></li>`).join('')}</ul>` : '<div class="empty">No sales in this period.</div>'}</div>
      </div>`,
    bind: () => {
      $('#slPer').onchange = (e) => {
        ui.slPer = e.target.value;
        render();
      };
      $('#slAllPend').onclick = () => (ui.slF = { tab: 'owing' });
      $$('[data-sale]').forEach((tr) => (tr.onclick = () => slOpen(+tr.dataset.sale)));
      if (!window.Chart) return;
      const ms = [];
      for (let i = 5; i >= 0; i--) ms.push(addMonthsP(month, -i));
      const rev = ms.map((m) => sum(all.filter((s) => (s.date || '').startsWith(m)).map((s) => num(s.price))) / 1e6);
      charts.push(
        new Chart($('#slRev'), {
          type: 'bar',
          data: {
            labels: ms.map((m) => srcMonth(m).slice(0, 3)),
            datasets: [
              { type: 'bar', data: rev.map((v) => +v.toFixed(1)), backgroundColor: rev.map((v, i) => (i === 5 || v === Math.max(...rev) ? '#e02424' : '#f28b8b')), borderRadius: 3, maxBarThickness: 46, order: 2 },
              ...(target ? [{ type: 'line', data: ms.map(() => target / 1e6), borderColor: '#111827', borderDash: [5, 4], borderWidth: 2, pointRadius: 3, pointBackgroundColor: '#fff', fill: false, order: 1 }] : []),
            ],
          },
          options: {
            maintainAspectRatio: false,
            plugins: { legend: { display: false }, tooltip: { callbacks: { label: (x) => `KES ${x.raw}M` } } },
            scales: { y: { beginAtZero: true, title: { display: true, text: 'KES millions', font: { size: 10 } }, ticks: { callback: (v) => v + 'M' } }, x: { grid: { display: false } } },
          },
        })
      );
    },
  };
}

/* ---------- Sales Records ---------- */
const SL_PER_PAGE = 10;
const SL_RANGES = { month: 'This month', last: 'Last month', quarter: 'Last 3 months', year: 'This year', all: 'All time' };
function slFiltered() {
  const F = ui.slF || {},
    q = (F.q || '').toLowerCase().replace(/\s/g, ''),
    range = F.range || 'all',
    [from, to] = range === 'all' ? ['0000', '9999'] : invRange(range);
  return slList().filter((s) => {
    const c = car(s.car_id) || {};
    return (
      (!F.tab || F.tab === 'all' || (F.tab === 'owing' ? num(s.balance) > 0 : s.pay_status === F.tab)) &&
      (!F.type || s.type === F.type) &&
      slInRange(s, from, to) &&
      (!q || [s.ref, c.plate, c.stock_no, s.buyer_name, s.buyer_phone, c.make, c.model].join(' ').toLowerCase().replace(/\s/g, '').includes(q))
    );
  });
}
function viewSalesRecords() {
  const F = ui.slF || {},
    all = slList(),
    month = S().today.slice(0, 7),
    mine = all.filter((s) => (s.date || '').startsWith(month)),
    cnt = (k) => all.filter((s) => s.pay_status === k),
    list = slFiltered(),
    pages = Math.max(1, Math.ceil(list.length / SL_PER_PAGE)),
    page = Math.min(ui.slPage || 1, pages),
    shown = list.slice((page - 1) * SL_PER_PAGE, page * SL_PER_PAGE),
    tileF = (cls, ic, l, v, sub) => `<div class="stile ${cls}"><span class="stile-ic">${ic}</span><div><span>${l}</span><b>${v}<small>${sub}</small></b></div></div>`,
    tab = (k, l, n) => `<button type="button" class="chip ${(F.tab || 'all') === k ? 'on' : ''}" data-tab="${k}">${l} <i>${n}</i></button>`;
  return {
    title: 'Sales Records',
    icon: IC.tag,
    sub: 'Every vehicle sale, its buyer and how much has been paid.',
    head: `<button type="button" class="btn" id="slExp">${IC.dl} Export</button><a class="btn red" href="#/sales-new" id="slNew">${IC.plus} New Sale</a>`,
    html: `<div class="stiles t4">
        ${tileF('s-red', IC.tag, 'Sales This Month', mine.length, `KES ${slShort(sum(mine.map((s) => num(s.price))))} total`)}
        ${tileF('s-green', IC.check, 'Fully Paid', cnt('paid').length, `KES ${slShort(sum(cnt('paid').map((s) => num(s.price))))}`)}
        ${tileF('s-blue', IC.clock, 'Partially Paid', cnt('partial').length, `KES ${slShort(sum(cnt('partial').map((s) => num(s.balance))))} balance`)}
        ${tileF('s-amber', IC.warn, 'Overdue', cnt('overdue').length, `KES ${slShort(sum(cnt('overdue').map((s) => num(s.balance))))} balance`)}
      </div>
      <form class="panel slfil" id="slFl">
        <div class="chips">${tab('all', 'All', all.length)}${tab('paid', 'Fully Paid', cnt('paid').length)}${tab('partial', 'Partially Paid', cnt('partial').length)}${tab('overdue', 'Overdue', cnt('overdue').length)}</div>
        <span class="grow"></span>
        <select id="slType" aria-label="Payment type"><option value="">All payment types</option>${Object.entries(SL_TYPE).map(([k, l]) => `<option value="${k}" ${F.type === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
        <label class="selic">${IC.cal}<select id="slRange" aria-label="Period">${Object.entries(SL_RANGES).map(([k, l]) => `<option value="${k}" ${(F.range || 'all') === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
        <span class="qbox">${IC.search}<input type="search" id="slQ" value="${esc(F.q || '')}" placeholder="Search sale no., reg. or customer…"></span>
      </form>
      <div class="panel">${panelH(IC.tag, 'Sales', '<span class="muted">Newest first</span>')}
        ${
          shown.length
            ? `<div class="tbl-wrap"><table class="tbl slt"><thead><tr><th>Sale</th><th>Vehicle</th><th>Customer</th><th>Price (KES)</th><th>Paid / Balance</th><th>Payment</th><th>Status</th><th class="c">Actions</th></tr></thead><tbody>${shown
                .map((s) => {
                  const c = car(s.car_id) || {},
                    p = slPct(s),
                    late = s.pay_status === 'overdue';
                  return `<tr class="${late ? 'late' : ''}"><td class="nw"><a href="#" class="sref" data-view="${s.id}">${esc(s.ref)}</a><div class="muted">${srcDate(s.date)}</div></td>
                    <td><b>${esc(c.plate || '—')}</b><div class="muted">${esc(invName(c))}</div></td>
                    <td><span class="slcu">${slAvatar(s.buyer_name)}<span><b>${esc(s.buyer_name || '—')}</b><small class="muted">${esc(s.buyer_phone || '')}</small></span></span></td>
                    <td class="num"><b>${s.price != null ? K(s.price) : '—'}</b></td>
                    <td class="slpb"><span><b class="${late ? 'o' : s.pay_status === 'paid' ? 'g' : 'b'}">${K(s.paid)}</b><small>Bal. ${K(s.balance)}</small></span><span class="pbar ${late ? 'o' : s.pay_status === 'paid' ? 'g' : ''}"><i style="width:${p}%"></i></span><small class="muted">${p}% paid</small></td>
                    <td>${slTypeLine(s)}</td><td>${slStatusPill(s)}</td>
                    <td class="nw c"><span class="iacts"><button type="button" class="ib" data-view="${s.id}" title="View sale" aria-label="View ${esc(s.ref)}">${IC.eye}</button><button type="button" class="ib ${late ? 'hot' : ''}" data-pay="${s.id}" ${num(s.balance) > 0 ? '' : 'disabled'} title="Record payment" aria-label="Record payment for ${esc(s.ref)}">${IC.cash}</button><button type="button" class="ib" data-rcpt="${s.id}" ${s.payments.length ? '' : 'disabled'} title="Receipt" aria-label="Receipt for ${esc(s.ref)}">${IC.receipt}</button></span></td></tr>`;
                })
                .join('')}</tbody></table></div>`
            : `<div class="empty">${all.length ? 'No sales match these filters.' : 'No sales yet. Use <b>New Sale</b> to record the first one.'}</div>`
        }
        ${list.length ? slPager(list.length, page, pages) : ''}
      </div>`,
    bind: () => {
      const set = (k, v) => {
        ui.slF = { ...(ui.slF || {}), [k]: v };
        ui.slPage = 1;
        render();
      };
      $('#slNew').onclick = () => (ui.sl = null);
      $$('[data-tab]').forEach((b) => (b.onclick = () => set('tab', b.dataset.tab)));
      $('#slType').onchange = (e) => set('type', e.target.value);
      $('#slRange').onchange = (e) => set('range', e.target.value);
      $('#slFl').onsubmit = (e) => {
        e.preventDefault();
        set('q', $('#slQ').value);
      };
      $('#slQ').onsearch = () => set('q', $('#slQ').value);
      $$('[data-pg]').forEach(
        (b) =>
          (b.onclick = () => {
            ui.slPage = +b.dataset.pg;
            render();
          })
      );
      $$('[data-view]').forEach(
        (b) =>
          (b.onclick = (e) => {
            e.preventDefault();
            slOpen(+b.dataset.view);
          })
      );
      $$('[data-pay]').forEach((b) => (b.onclick = () => slPayModal(slSale(b.dataset.pay))));
      $$('[data-rcpt]').forEach((b) => (b.onclick = () => slReceiptModal(slSale(b.dataset.rcpt))));
      $('#slExp').onclick = () => slExport(list);
    },
  };
}
function slPager(total, page, pages) {
  const nums = [];
  for (let p = 1; p <= pages; p++)
    if (p === 1 || p === pages || Math.abs(p - page) <= 2) nums.push(p);
    else if (nums[nums.length - 1] !== '…') nums.push('…');
  return `<div class="spager"><span>Showing <b>${(page - 1) * SL_PER_PAGE + 1} – ${Math.min(total, page * SL_PER_PAGE)}</b> of <b>${total}</b> sales</span>
    <span class="slkey">${IC.eye} View sale ${IC.cash} Record payment ${IC.receipt} Receipt</span><div class="pg">
    <button type="button" data-pg="${page - 1}" ${page === 1 ? 'disabled' : ''} aria-label="Previous page">${IC.chevL}</button>${nums.map((p) => (p === '…' ? '<span>…</span>' : `<button type="button" data-pg="${p}" class="${p === page ? 'on' : ''}">${p}</button>`)).join('')}<button type="button" data-pg="${page + 1}" ${page === pages ? 'disabled' : ''} aria-label="Next page">${IC.chevR}</button></div></div>`;
}
function slExport(list) {
  const rows = [['Sale No.', 'Date', 'Reg. No.', 'Vehicle', 'Customer', 'Phone', 'Payment Type', 'Price', 'Paid', 'Balance', 'Next Due', 'Status']].concat(
    list.map((s) => {
      const c = car(s.car_id) || {};
      return [s.ref, s.date, c.plate, invName(c), s.buyer_name, s.buyer_phone, SL_TYPE[s.type], s.price, s.paid, s.balance, s.next_due || '', (SL_STATUS[s.pay_status] || [''])[0]];
    })
  );
  const csv = rows.map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
  a.download = `Sales_Records_${S().today}.csv`;
  a.click();
}
function slOpen(id) {
  ui.slView = id;
  if (location.hash === '#/sales-view') render();
  else location.hash = '#/sales-view';
}

/* ---------- New Sale ---------- */
const slDraftKey = () => `dl.saleDraft.${App.me ? App.me.id : 0}`;
function slBlank() {
  return { car: null, file: null, d: { date: S().today, agent_id: App.me ? App.me.id : '', type: 'cash', method: 'mpesa', months: '6' } };
}
function slForm() {
  if (!ui.sl) {
    ui.sl = slBlank();
    try {
      const x = JSON.parse(localStorage.getItem(slDraftKey()) || 'null');
      if (x && x.d) {
        ui.sl.d = { ...ui.sl.d, ...x.d };
        ui.sl.car = x.car && car(x.car) && slSellable(car(x.car)) ? x.car : null;
        ui.sl.agr = ui.sl.car && x.agr ? x.agr : null;
        ui.sl.restored = true;
      }
    } catch (e) {}
  }
  return ui.sl;
}
const slSellable = (c) => ['available', 'reserved', 'prep'].includes(c.status);
/** The sale (if any) holding a reserved car with a booking deposit. */
const slHold = (c) => c && (S().sales || []).find((s) => s.car_id === c.id && s.reserved);
const slMoney = (v) => {
  const x = String(v ?? '').replace(/[^\d.]/g, '');
  return x === '' ? '' : x;
};
/** Next sale number, shown before saving. */
const slNextRef = () => `SAL-${S().today.slice(0, 4)}-${String(Math.max(0, ...(S().sales || []).map((s) => s.id)) + 1).padStart(5, '0')}`;
function slFigures(f) {
  const d = f.d,
    c = f.car ? car(f.car) : null,
    hold = slHold(c),
    price = num(slMoney(d.price)),
    ask = c ? num((c.ask ?? c.ask_price)) : 0,
    dep = hold ? num(hold.paid) : 0,
    now = num(slMoney(d.amount)),
    bal = Math.max(0, price - dep - now),
    months = Math.max(1, +d.months || 1),
    loan = d.type === 'bank' ? num(slMoney(d.finance_amount)) || bal : 0;
  return { c, hold, price, ask, dep, now, bal, months, monthly: Math.round(bal / months / 100) * 100, loan, disc: ask && price ? ask - price : 0 };
}
function viewSalesNew() {
  const f = slForm(),
    d = f.d,
    x = slFigures(f),
    c = x.c,
    cust = d.customer_id ? slCust(d.customer_id) : null,
    stage = c ? invStage(c) : null,
    l = c ? invLast(c) : null,
    avail = invCars().filter((v) => v.status === 'available').length,
    resv = invCars().filter((v) => v.status === 'reserved').length,
    locked = !c || !x.price,
    staff = (S().users || []).filter((u) => u.active),
    custs = S().customers || [],
    inp = (k, label, ph, req, extra = '') =>
      `<label class="sf" data-k="${k}"><span>${label}${req ? ' <i class="req">*</i>' : ''}</span><input name="${k}" value="${esc(d[k] ?? '')}" placeholder="${esc(ph)}" ${extra}></label>`,
    kes = (k, label, req, extra = '', right = '') =>
      `<label class="sf" data-k="${k}"><span>${label}${req ? ' <i class="req">*</i>' : ''}</span><span class="kes"><b>KES</b><input name="${k}" inputmode="decimal" value="${d[k] ? esc(K(slMoney(d[k]))) : ''}" placeholder="0.00" ${extra}>${right}</span></label>`,
    row = (a, b, cls = '') => `<div class="slr ${cls}"><span>${a}</span><b>${b}</b></div>`,
    typeBox =
      d.type === 'credit'
        ? `<div class="sltb inst"><b>Installment Plan</b><div class="sg2">
            <label class="sf" data-k="months"><span>Months <i class="req">*</i></span><select name="months">${((cfg('sales_rules').plans || []).length ? cfg('sales_rules').plans : [1, 2, 3, 4, 5, 6, 9, 12, 18, 24, 36]).map((m) => `<option ${+d.months === m ? 'selected' : ''}>${m}</option>`).join('')}</select></label>
            <label class="sf" data-k="first_due"><span>First Due <i class="req">*</i></span><input type="date" name="first_due" value="${esc(d.first_due || slNextMonth(d.date))}" min="${esc(d.date)}"></label></div></div>
           <div class="slr hl"><span>Monthly installment</span><b class="b">${x.bal ? esc(KES(x.monthly)) : '—'}</b></div>`
        : d.type === 'bank'
          ? `<div class="sltb fin"><b>Financer Details</b><div class="sg2">
              ${inp('bank', 'Financer', 'e.g. KCB Bank', 1, 'list="slBanks"')}<datalist id="slBanks">${(cfg('sales_rules').banks || cfg('lists').banks || ['KCB', 'Equity', 'NCBA', 'Co-op']).map((b) => `<option value="${esc(b)}">`).join('')}</datalist>${inp('finance_ref', 'Approval / Offer No.', 'e.g. KCB-AF-88213')}
              ${kes('finance_amount', 'Loan Amount', 1)}${inp('finance_officer', 'Loan Officer', 'Name')}
              <span></span>${inp('finance_officer_phone', 'Officer’s phone', 'e.g. 0722 410 556', 0, 'inputmode="tel"')}</div></div>
             <div class="slr hl"><span>Financed</span><b class="p">${x.price && x.loan ? `${Math.round((x.loan / x.price) * 100)}% by ${esc(d.bank || 'the financer')}` : '—'}</b></div>`
          : `<div class="sltb cash"><b>Cash Sale</b><ul><li>Full price is paid at the time of sale.</li><li>No installment plan or bank financing.</li><li>Car can be released once payment clears.</li></ul>
             ${x.price && x.bal ? `<label class="sf" data-k="balance_due"><span>Balance due by <i class="req">*</i></span><input type="date" name="balance_due" value="${esc(d.balance_due || '')}" min="${esc(d.date)}"></label><small class="muted">The buyer has not paid the full price. The sale shows as Partially Paid until the balance is cleared.</small>` : ''}</div>
             <div class="slr hl"><span>Amount to collect</span><b class="g">${x.price ? esc(KES(x.price - x.dep)) : '—'}</b></div>`,
    balBox =
      d.type === 'bank'
        ? `<div class="slbal fin"><span>Awaiting Bank Disbursement</span><small>Auto-calculated</small><b>${esc(KES(x.bal))}</b><em>From ${esc(d.bank || 'financer')}</em></div>`
        : x.bal
          ? `<div class="slbal due"><span>Balance Due</span><small>Auto-calculated</small><b>${esc(KES(x.bal))}</b>${d.type === 'credit' ? `<em>${x.months} × ${esc(KES(x.monthly))}</em>` : ''}</div>`
          : `<div class="slbal ok"><span>Balance Due</span><small>Auto-calculated</small><b>KES 0</b><em class="pill good">Fully Paid</em></div>`,
    fileCard = f.file
      ? `<div class="sfile">${IC.doc}<b>${esc(f.file.name)}</b><span>${srcMB(f.file.size)}</span><button type="button" class="btn sm" data-pick>${IC.upload} Replace</button></div>`
      : `<div class="sdrop" data-pick>${IC.upload}<span>Upload signed copy (photo or scan)${d.type === 'bank' ? ' with the financer offer letter' : ''} · <u>browse</u></span></div>`;
  const status = c
    ? `<div class="cst"><b>Current Status</b>${invPill(stage === 'attention' ? 'pending' : stage, 'big')}<small>${c.status === 'reserved' && c.reserved_for ? `For ${esc(c.reserved_for)}${c.reserved_until ? ` until ${srcDate(c.reserved_until)}` : ''}` : `${c.location === 'offsite' ? 'Offsite' : 'In yard'} · ${pl(invDays(c) || 0, 'day')} in stock`}</small></div>`
    : `<div class="cst"><b>Current Status</b><span class="pill gray big">Not selected</span><small>Only Available or Reserved cars</small></div>`;
  return {
    title: 'New Sale',
    icon: IC.tag,
    sub: cust && !c ? 'Customer is filled in. Now select the vehicle and the payment received.' : c ? 'Record the sale of a vehicle, the buyer and the payment received.' : 'Select a vehicle, then add the buyer and the payment received.',
    head: `<div class="slno"><small>Sale No.</small><b>${slNextRef()}</b></div>`,
    html: `<form id="slF" class="slw" autocomplete="off" novalidate>
      ${f.restored ? `<div class="hint info">${IC.info} Your unfinished sale was restored. <a href="#" id="slDiscard">Start over</a></div>` : ''}
      <div class="ipick slpick ${c ? 'has' : 'none'}${f.carErr ? ' bad' : ''}">
        <div class="ipick-v">${c && invPhoto(c, 'front') ? `<img src="${invPhoto(c, 'front').thumb}" alt="">` : `<span class="ph">${IC.car}<small>${c ? 'Vehicle photo' : 'No vehicle<br>selected'}</small></span>`}
          ${
            c
              ? `<div class="ipick-n"><b>${esc(c.plate || '—')}</b><span>${esc(invName(c))}</span><small>Year: ${c.year || '—'}</small><a href="#" id="slChange">Change vehicle</a></div>`
              : `<label class="ipick-s"><span>Vehicle <i class="req">*</i></span><span class="qbox">${IC.search}<input id="slPick" list="slPickL" placeholder="Search reg. or stock no…" autocomplete="off"></span><datalist id="slPickL">${invCars()
                  .filter(slSellable)
                  .map((v) => `<option value="${esc(`${v.plate || ''} · ${invName(v)}`)}" label="${esc(`${v.stock_no || ''} · ${INV_STAGE[invStage(v)][0]}`)}">`)
                  .join('')}</datalist><small class="ipick-h g">● ${avail} available · ${resv} reserved</small>${f.carErr ? `<small class="ferr">${IC.info} ${esc(f.carErr)}</small>` : ''}</label>`
          }</div>
        <div class="ipick-i sli"><div><span>Stock No.:</span>${c ? `<b class="ref">${esc(c.stock_no || '—')}</b>` : '<b class="nil">—</b>'}</div>
          <div><span>Inspection:</span>${c ? (l ? `<b class="tag ${l.result === 'passed' ? 'ok' : 'att'}">${l.result === 'passed' ? 'Passed' : 'Needs Attention'}${c.condition ? ' · ' + esc(INV_COND[c.condition] || c.condition) : ''}</b>` : '<b class="tag att">Not inspected</b>') : '<b class="nil">—</b>'}</div>
          <div><span>Asking Price:</span>${c ? `<b class="tag">${x.ask ? esc(KES(x.ask)) : isMgr() ? `Not set · <a href="#" id="slSetAsk">Set it</a>` : 'Not set'}</b>` : '<b class="nil">—</b>'}</div></div>
        <div class="ipick-s2">${status}</div></div>
      ${c && c.status === 'prep' ? `<div class="hint warn">${IC.info} ${esc(c.plate)} has not passed inspection yet. You can still sell it, but check the car with the buyer.</div>` : ''}
      <div class="slg">
        <div class="panel rh">${panelH(IC.user, 'Customer Details')}<div class="ipb">
          ${f.custNew ? `<div class="hint ok">${IC.check} New customer added just now</div>` : x.hold && x.hold.buyer_name ? `<div class="hint info">${IC.info} Filled from the reservation for ${esc(x.hold.buyer_name)}</div>` : cust ? `<div class="hint info">${IC.info} Filled from Customer Records</div>` : '<div class="hint plain">Pick an existing customer or add a new one</div>'}
          <label class="sf" data-k="buyer_name"><span class="sfh2"><span>Customer <i class="req">*</i></span><a href="#" id="slNewCust">+ New customer</a></span><span class="qbox cu">${cust ? slAvatar(cust.name) : IC.search}<input name="buyer_name" id="slCustIn" list="slCustL" value="${esc(d.buyer_name || '')}" placeholder="Search customer by name or phone…"></span>
            <datalist id="slCustL">${custs.map((u) => `<option value="${esc(u.name)}" label="${esc(`${u.phone || ''} · ${u.ref}`)}">`).join('')}</datalist></label>
          ${inp('buyer_phone', 'Phone Number', 'e.g. 0722 123 456', 1, 'inputmode="tel"')}
          ${inp('buyer_id_no', 'National ID', 'Enter national ID', 1, 'inputmode="numeric"')}
          ${inp('buyer_kra', 'KRA PIN', cust && !cust.kra ? 'Needed before logbook transfer' : 'Enter KRA PIN', 0, 'maxlength="11" autocapitalize="characters"')}
          ${cust && !cust.kra && !d.buyer_kra ? '<small class="ferr2">Missing on profile, add it here</small>' : ''}
          ${inp('buyer_postal', 'P.O. Box <i class="newtag">NEW</i>', 'e.g. 5560-30100, Eldoret')}
          ${inp('buyer_email', 'Email', 'name@example.com', 0, 'type="email"')}
          ${inp('buyer_address', 'Physical Address', 'e.g. Elgon View, Eldoret')}
          <small class="muted">P.O. Box is used on the agreement</small>
        </div></div>
        <div class="panel rh">${panelH(IC.tag, 'Sale & Pricing')}<div class="ipb">
          <div class="sg2"><label class="sf" data-k="date"><span>Sale Date <i class="req">*</i></span><input type="date" name="date" value="${esc(d.date)}" max="${S().today}"></label>
            <label class="sf" data-k="agent_id"><span>Salesperson <i class="req">*</i></span><select name="agent_id">${opts(staff.map((u) => [String(u.id), u.name]), String(d.agent_id || ''), 'Select')}</select></label></div>
          <label class="sf"><span>Asking Price</span><span class="kes ro"><b>KES</b><input value="${x.ask ? K(x.ask) : '—'}" readonly tabindex="-1"><small>${c ? (x.ask ? 'From inventory' : 'Not set in inventory') : 'Fills from the vehicle'}</small></span></label>
          ${kes('price', 'Selling Price', 1, c ? '' : 'disabled')}
          <div class="sldisc ${x.disc > 0 ? 'on' : ''}"><span>Discount</span><b>${x.disc > 0 ? `${esc(KES(x.disc))} (${((x.disc / x.ask) * 100).toFixed(1)}%)` : x.disc < 0 ? `+ ${esc(KES(-x.disc))} above asking` : '—'}</b></div>
          <div class="sf" data-k="type"><span>Payment Type <i class="req">*</i></span><span class="sradios">${Object.entries(SL_TYPE).filter(([k]) => k !== 'credit' || cfg('sales_rules').installments !== false).map(([k, lb]) => `<label><input type="radio" name="type" value="${k}" ${d.type === k ? 'checked' : ''}> ${lb}</label>`).join('')}</span></div>
          ${typeBox}
        </div></div>
        <div class="panel rh">${panelH(IC.wallet, 'Payment')}<div class="ipb">
          ${
            locked
              ? `${row('Selling price', '—', 'dim')}${row('Reservation deposit (paid)', '—', 'dim')}<hr>
                 <div class="sllock-f"><span>Amount Paid Now</span><i></i><span>Method</span><span>Reference No.</span><i></i><i></i></div>
                 <div class="slbal dim"><span>Balance Due</span><b>KES 0.00</b></div>
                 <div class="sllock">${IC.lock}<b>Payment is locked</b><span>Select a vehicle and enter the selling price to record payment.</span></div>`
              : `${row('Selling price', esc(KES(x.price)))}${row('Reservation deposit' + (x.dep ? ' (paid)' : ''), x.dep ? `<span class="g">− ${esc(KES(x.dep))}</span>` : 'None')}<hr>
                 ${kes('amount', d.type === 'bank' ? 'Customer Deposit Paid' : 'Amount Paid Now', d.type !== 'cash' || 1, '', `<em class="kes-r">${d.type === 'bank' && x.now ? Math.round((x.now / x.price) * 100) + '% deposit' : x.now && x.now + x.dep >= x.price ? 'Full amount' : ''}</em>`)}
                 <div class="sg2"><label class="sf" data-k="method"><span>Method <i class="req">*</i></span><select name="method">${opts(SL_METHODS, d.method)}</select></label>
                 ${inp('reference', d.method === 'mpesa' ? 'M-Pesa Code' : 'Reference No.', d.method === 'cash' ? 'Optional' : 'e.g. SKR4H7Q2LM', d.method !== 'cash', 'autocapitalize="characters"')}</div>
                 ${balBox}
                 <small class="muted">Deposit and balance go on the agreement in figures and words.</small>`
          }
        </div></div>
      </div>
      ${slAgrCard(f, x, fileCard)}
      <div class="err" id="slErr"></div>
      <div class="src-acts plain"><button type="button" class="btn big" id="slCancel">${IC.back} Cancel</button><span class="grow"></span>
        <small class="muted slnote">${locked || !d.buyer_name ? 'Complete Sale unlocks once the vehicle, customer and price are filled in.' : `Completing marks ${esc(c.plate)} as Sold and creates the logbook handover task.`}</small>
        <button type="button" class="btn big" id="slDraft">${IC.save} Save as Draft</button><button type="button" class="btn red big" id="slDone" ${locked || !d.buyer_name ? 'disabled' : ''}>${IC.check} Complete Sale</button></div>
    </form>`,
    bind: bindSalesNew,
  };
}
/* ---------- Sales Agreement card (Figma, 15 Dec 2026) ----------
   Generate the agreement from this sale, print and sign it, then attach the signed copy. */
const SL_COMES = [
  ['comes_spare', 'spare', 'Spare tyre', 'spare_wheel'],
  ['comes_jack', 'jack', 'Jack', ''],
  ['comes_spanner', 'spanner', 'Wheel spanner', 'wheel_spanner'],
];
/** What comes with the car: as ticked, else what the inspection found. */
function slComes(f) {
  const ins = (f.car && car(f.car) && car(f.car).inspection) || {},
    o = {};
  SL_COMES.forEach(([k, key, , from]) => (o[key] = f.d[k] !== undefined ? f.d[k] === '1' : !!(from && /^(yes|available|ok|good|present)/i.test(String(ins[from] || '')))));
  return o;
}
const slAgrReady = (f, x) => !!(x.c && f.d.buyer_name && x.price);
function slAgrData(f) {
  const d = f.d,
    x = slFigures(f);
  return agrFromSale({
    ref: slNextRef(),
    date: d.date,
    car: x.c,
    buyer_name: d.buyer_name,
    buyer_postal: d.buyer_postal,
    buyer_phone: d.buyer_phone,
    buyer_id_no: d.buyer_id_no,
    price: x.price,
    deposit: x.now + x.dep,
    balance: d.type === 'bank' ? Math.max(0, x.price - x.now - x.dep) : x.bal,
    type: d.type,
    months: x.months,
    monthly: x.monthly,
    first_due: d.first_due || slNextMonth(d.date),
    bank: d.bank,
    finance_ref: d.finance_ref,
    balance_due: d.balance_due,
    comes: slComes(f),
  });
}
const slAgrName = (f) => {
  const c = f.car ? car(f.car) : null;
  return `Sales-Agreement-${String((c && c.plate) || (f.agr && f.agr.ref) || '').replace(/\s+/g, '')}.pdf`;
};
const slFileKind = (n) => (/\.pdf$/i.test(n || '') ? 'PDF' : /\.png$/i.test(n || '') ? 'PNG' : 'JPG');
const slWhen = (s) => (s ? agrWhen(s).replace(/ \d{4},/, ',') : '');
function slAgrCard(f, x, fileCard) {
  const ready = slAgrReady(f, x),
    comes = slComes(f),
    file = !!f.file,
    stale = f.agr && ready && agrKey({ ...slAgrData(f), ref: f.agr.ref }) !== agrKey(f.agr),
    // Generated → Printed & signed → Signed copy attached (a copy signed on paper completes all three)
    done = [!!f.agr || file, file, file],
    cur = done.indexOf(false),
    st = (n, t) => `<span class="${done[n - 1] ? 'done' : cur === n - 1 ? 'on' : ''}"><i>${done[n - 1] ? IC.check : n}</i>${t}</span>`;
  const slot1 = f.agr
    ? `<div class="agr-file">${'<i class="ftag pdf">PDF</i>'}<span class="t"><b>${esc(slAgrName(f))}</b><small>Generated ${esc(slWhen(f.agr.generated_at))}${f.agr.by ? ` · ${esc(f.agr.by)}` : ''}</small></span><button type="button" class="lnk" id="slAgrV">View</button><button type="button" class="lnk" id="slAgrP">Print</button><button type="button" class="lnk" id="slAgrG" ${ready ? '' : 'disabled'}>Regenerate</button></div>`
    : `<div class="gen-row"><button type="button" class="agr-gen" id="slAgrG" ${ready ? '' : 'disabled'}>${IC.doc} Generate Agreement</button>${ready ? '<small class="agr-ready">✓ Customer, vehicle and prices filled</small>' : '<small class="agr-ready no">Unlocks once the customer, vehicle and selling price are filled in</small>'}</div>`;
  const slot2 = file
    ? `<div class="agr-file ok"><i class="ftag ${slFileKind(f.file.name) === 'PDF' ? 'pdf' : 'img'}">${slFileKind(f.file.name)}</i><span class="t"><b>${esc(f.file.name)}</b><small>✓ Signed · uploaded ${esc(slWhen(f.fileAt))}</small></span><button type="button" class="lnk" id="slFileV">View</button><button type="button" class="lnk" data-pick>Replace</button></div>`
    : f.agr
      ? `<div class="agr-wait"><i>!</i><span class="t"><b>Awaiting signed copy</b><small>Print, sign with the customer, then upload</small></span><button type="button" class="btn sm red-o" data-pick>Upload signed copy</button></div>`
      : fileCard;
  const msg = f.agr && file
    ? '<p class="agr-msg ok">Agreement complete: generated, signed and attached. The car can be released once payment clears.</p>'
    : file
      ? '<p class="agr-msg ok">Signed copy attached. The car can be released once payment clears.</p>'
      : f.agr
        ? '<p class="agr-msg bad">The sale can be saved now. The car can’t be released until the signed copy is attached.</p>'
        : '';
  return `<div class="panel rh slagr">${panelH(IC.doc, 'Sales Agreement <small>Generate it from this sale, print and sign, then attach the signed copy.</small>')}
    <div class="slagr-b">
      <div><h5>Comes with the car</h5><div class="comes">${SL_COMES.map(([k, key, label]) => `<label><input type="checkbox" name="${k}" ${comes[key] ? 'checked' : ''}> ${label}</label>`).join('')}</div>
        <small class="hint2">Prints on the “Spare tyres, jack, wheel spanner” line</small></div>
      <div><h5>Agreement status</h5><div class="agr-steps">${st(1, 'Generated')}<em></em>${st(2, 'Printed &amp; signed')}<em></em>${st(3, 'Signed copy attached')}</div></div>
      <hr>
      <div><h5>1. Agreement (generated)</h5>${slot1}${stale ? `<div class="agr-stale">${IC.info} The sale changed after the agreement was generated. Click Regenerate and print the new copy.</div>` : ''}</div>
      <div data-k="agreement"><h5>2. Signed copy</h5>${slot2}<input type="file" id="slFile" accept="application/pdf,image/jpeg,image/png" hidden>
        ${file || f.agr ? '' : '<small class="hint2">PDF, JPG or PNG · max 10 MB · already signed on paper? Upload it here</small>'}</div>
      ${msg ? `<div class="agr-msgs">${msg}</div>` : ''}
    </div></div>`;
}
function slAgrBind(f, again, err) {
  $$('[name^="comes_"]').forEach((el) => (el.onchange = again));
  const g = $('#slAgrG');
  if (g)
    g.onclick = () => {
      slCollect(f);
      const x = slFigures(f);
      if (!slAgrReady(f, x)) return err('Fill in the customer, vehicle and selling price first.');
      const data = slAgrData(f);
      err('');
      agrModal(data, {
        from: 'sale',
        sub: `Filled in from this sale · ${[x.c.plate, x.c.make, x.c.model].filter(Boolean).join(' ')} · buyer ${f.d.buyer_name}`,
        attachLabel: 'Attach to Sale',
        onPrinted: (dd) => {
          if (f.agr === dd) again();
        },
        onAttach: async (dd) => {
          f.agr = dd;
          again();
          toast('Agreement attached. Print it, sign, then upload the signed copy.');
        },
      });
    };
  if ($('#slAgrV'))
    $('#slAgrV').onclick = () =>
      agrModal(f.agr, {
        from: 'sale',
        sub: `Attached to this sale · ${f.agr.ref || ''}`,
        onPrinted: () => again(),
      });
  if ($('#slFileV'))
    $('#slFileV').onclick = () => {
      const u = URL.createObjectURL(f.file);
      window.open(u, '_blank', 'noopener');
      setTimeout(() => URL.revokeObjectURL(u), 60000);
    };
  if ($('#slAgrP'))
    $('#slAgrP').onclick = () => {
      f.agr.printed_at = f.agr.printed_at || agrStamp();
      again();
      agrPrint(f.agr);
    };
}
const slNextMonth = (d) => {
  const x = D(d || S().today);
  x.setMonth(x.getMonth() + 1);
  return x.toISOString().slice(0, 10);
};
function slCollect(f) {
  $$('#slF [name]').forEach((el) => {
    if (el.type === 'radio') {
      if (el.checked) f.d[el.name] = el.value;
      return;
    }
    if (el.type === 'checkbox') {
      f.d[el.name] = el.checked ? '1' : '';
      return;
    }
    if (el.type === 'file') return;
    let v = el.value.trim();
    if (['price', 'amount', 'finance_amount'].includes(el.name)) v = slMoney(v);
    if (['buyer_kra', 'reference'].includes(el.name)) v = v.toUpperCase();
    f.d[el.name] = v;
  });
}
function slPickCustomer(f, cu) {
  Object.assign(f.d, {
    customer_id: cu.id,
    buyer_name: cu.name,
    buyer_phone: cu.phone || '',
    buyer_id_no: cu.id_no || '',
    buyer_kra: cu.kra || '',
    buyer_email: cu.email || '',
    buyer_address: [cu.address, cu.town].filter(Boolean).join(', '),
    buyer_postal: cu.postal || '',
  });
}
function bindSalesNew() {
  const f = slForm(),
    root = $('#slF'),
    err = (m) => {
      $('#slErr').innerHTML = m || '';
      if (m) $('#slErr').scrollIntoView({ block: 'nearest' });
    },
    again = () => {
      slCollect(f);
      const y = window.scrollY;
      render();
      window.scrollTo(0, y);
    };
  root.onsubmit = (e) => e.preventDefault();
  if ($('#slDiscard'))
    $('#slDiscard').onclick = (e) => {
      e.preventDefault();
      try {
        localStorage.removeItem(slDraftKey());
      } catch (x) {}
      ui.sl = slBlank();
      render();
    };
  if ($('#slPick'))
    $('#slPick').onchange = (e) => {
      const v = e.target.value.trim().toLowerCase(),
        c = invCars()
          .filter(slSellable)
          .find((x) => `${x.plate || ''} · ${invName(x)}`.toLowerCase() === v || (x.plate || '').toLowerCase().replace(/\s/g, '') === v.replace(/\s/g, '') || (x.stock_no || '').toLowerCase() === v);
      if (!c) return;
      slCollect(f);
      f.car = c.id;
      f.carErr = '';
      if (!f.d.price && (c.ask ?? c.ask_price)) f.d.price = String((c.ask ?? c.ask_price));
      // a reserved car: fill the customer from the reservation
      const hold = slHold(c),
        who = (hold && hold.buyer_name) || c.reserved_for;
      if (who && !f.d.buyer_name) {
        const cu = (hold && hold.customer_id && slCust(hold.customer_id)) || (S().customers || []).find((u) => u.name.toLowerCase() === String(who).toLowerCase());
        if (cu) slPickCustomer(f, cu);
        else Object.assign(f.d, { buyer_name: who, buyer_phone: (hold && hold.buyer_phone) || '' });
      }
      render();
    };
  if ($('#slSetAsk'))
    $('#slSetAsk').onclick = (e) => {
      e.preventDefault();
      slCollect(f);
      invPriceModal(car(f.car), (ask) => {
        if (!num(f.d.price)) f.d.price = String(ask);
        render();
      });
    };
  if ($('#slChange'))
    $('#slChange').onclick = (e) => {
      e.preventDefault();
      slCollect(f);
      f.car = null;
      render();
    };
  dupWatch(root, {
    buyer_id_no: (v) => dupCustomer('id_no', v, f.d.customer_id, (cu) => (slCollect(f), slPickCustomer(f, cu), render())),
    buyer_kra: (v) => dupCustomer('kra', v, f.d.customer_id, (cu) => (slCollect(f), slPickCustomer(f, cu), render())),
  });
  $('#slCustIn').onchange = (e) => {
    const v = e.target.value.trim().toLowerCase(),
      cu = (S().customers || []).find((u) => u.name.toLowerCase() === v || (u.phone || '').replace(/\s/g, '') === v.replace(/\s/g, ''));
    slCollect(f);
    if (cu) {
      slPickCustomer(f, cu);
      f.custNew = false;
      render();
    } else f.d.customer_id = null;
  };
  $('#slNewCust').onclick = (e) => {
    e.preventDefault();
    slCollect(f);
    custQuickAdd(f.d.buyer_name, (cu) => {
      slPickCustomer(f, cu);
      f.custNew = true;
      render();
    });
  };
  $$('[name="type"], [name="months"], [name="method"], [name="date"], [name="first_due"]').forEach((el) => (el.onchange = again));
  $$('.kes input[name]').forEach((el) => {
    el.addEventListener('focus', () => (el.value = slMoney(el.value)));
    el.addEventListener('change', again);
  });
  $$('[name="buyer_name"], [name="bank"]').forEach((el) => el.addEventListener('change', () => slCollect(f)));
  slAgrBind(f, again, err);
  const fileIn = $('#slFile');
  if (fileIn) {
    const take = (file) => {
      if (!file) return;
      if (tooBig(file, 10)) return err('The file is over 10 MB.');
      if (!/\.(pdf|jpe?g|png)$/i.test(file.name)) return err('The agreement must be a PDF, JPG or PNG.');
      slCollect(f);
      f.file = file;
      f.fileAt = agrStamp();
      render();
    };
    $$('[data-pick]').forEach((b) => (b.onclick = () => fileIn.click()));
    fileIn.onchange = (e) => take(e.target.files[0]);
    const slot = $('[data-k="agreement"]');
    if (slot) slot.addEventListener('dragover', (e) => e.preventDefault());
    if (slot)
    slot.addEventListener('drop', (e) => {
      e.preventDefault();
      take(e.dataTransfer.files[0]);
    });
  }
  $('#slCancel').onclick = () => {
    ui.sl = null;
    location.hash = '#/sales-records';
  };
  $('#slDraft').onclick = () => {
    slCollect(f);
    try {
      localStorage.setItem(slDraftKey(), JSON.stringify({ car: f.car, d: f.d, agr: f.agr || null }));
      toast('Draft saved on this device. Open New Sale to continue it.');
    } catch (x) {
      err('This browser could not keep the draft.');
    }
  };
  $('#slDone').onclick = async (e) => {
    slCollect(f);
    const d = f.d,
      x = slFigures(f),
      need = [];
    if (!x.c) need.push('the vehicle');
    if (!d.buyer_name) need.push('the customer');
    if (!d.buyer_phone) need.push('the phone number');
    if (!d.buyer_id_no) need.push('the national ID');
    if (!x.price) need.push('the selling price');
    if (!d.agent_id) need.push('the salesperson');
    if (d.type === 'credit' && !x.now) need.push('the amount paid now');
    if (d.type === 'bank' && !d.bank) need.push('the financer');
    if (d.type === 'bank' && !num(slMoney(d.finance_amount))) need.push('the loan amount');
    if (x.now && d.method !== 'cash' && !d.reference) need.push(d.method === 'mpesa' ? 'the M-Pesa code' : 'the reference number');
    if (d.type === 'cash' && x.bal && !d.balance_due) need.push('the date the balance is due');
    if (!f.file && !f.agr) need.push('the sales agreement (generate it, or upload a copy signed on paper)');
    if (need.length) return err(`Please add ${need.join(', ')}.`);
    if (dupBlocked(root)) return err(esc(dupBlocked(root)));
    if (x.now + x.dep > x.price) return err('The amount paid is more than the selling price.');
    const btn = e.currentTarget;
    btn.disabled = true;
    try {
      const res = await API.post('sales.create', {
        car_id: x.c.id,
        customer_id: d.customer_id || '',
        buyer_name: d.buyer_name,
        buyer_phone: d.buyer_phone,
        buyer_id_no: d.buyer_id_no,
        buyer_kra: d.buyer_kra,
        buyer_email: d.buyer_email,
        buyer_address: d.buyer_address,
        buyer_postal: d.buyer_postal,
        price: x.price,
        type: d.type,
        amount: x.now || '',
        method: d.method,
        reference: d.reference,
        date: d.date,
        agent_id: d.agent_id,
        months: d.type === 'credit' ? d.months : '',
        rate: d.type === 'credit' ? 0 : '',
        first_due: d.type === 'credit' ? d.first_due || slNextMonth(d.date) : '',
        bank: d.bank,
        finance_ref: d.finance_ref,
        finance_amount: d.type === 'bank' ? slMoney(d.finance_amount) : '',
        finance_officer: d.finance_officer,
        finance_officer_phone: d.finance_officer_phone,
        balance_due: d.type === 'cash' && x.bal ? d.balance_due : '',
      });
      if (f.agr) {
        try {
          await API.post('sales.agreement_gen', { id: res.sale_id, data: { ...f.agr, ref: res.ref || f.agr.ref } });
        } catch (u) {
          toast('The sale was saved, but the generated agreement was not kept: ' + u.message, true);
        }
      }
      if (f.file) {
        const fd = new FormData();
        fd.append('id', res.sale_id);
        fd.append('file', f.file);
        try {
          await API.upload('sales.agreement', fd);
        } catch (u) {
          toast('The sale was saved, but the agreement did not upload: ' + u.message, true);
        }
      }
      try {
        localStorage.removeItem(slDraftKey());
      } catch (z) {}
      const before = x.c.status;
      ui.sl = null;
      await loadState();
      location.hash = '#/sales-records';
      render();
      slDoneModal(slSale(res.sale_id), before, res.pending);
    } catch (z) {
      err(esc(z.message));
      btn.disabled = false;
    }
  };
}
/** "Sale Completed Successfully!" */
function slDoneModal(s, before, pending) {
  if (!s) return toast('Sale saved');
  const c = car(s.car_id) || {},
    row = (ic, l, v) => `<div>${ic}<span>${l}</span><b>${v}</b></div>`,
    pct = slPct(s),
    note =
      s.type === 'credit' && s.sched
        ? `Installment plan created: first ${esc(KES(s.credit_monthly))} due ${srcDate(s.sched.dues[0])}. The yard keeps the logbook until the final payment is made.`
        : s.type === 'bank'
          ? `${esc(KES(s.balance))} is awaited from ${esc(s.bank || 'the financer')}. The car is marked Sold and the logbook is released once the money is received.`
          : num(s.balance) > 0
            ? `${esc(KES(s.balance))} is still to be paid by ${srcDate(s.next_due)}.`
            : `${esc(c.plate || 'The car')} is now Sold and removed from available stock. A logbook handover task has been created for ${esc(s.buyer_name)}.`;
  modal(
    '',
    `<div class="done"><div class="done-ic">${IC.check}</div><h2>Sale Completed Successfully!</h2><p>${esc(c.plate || 'The vehicle')} has been sold to ${esc(s.buyer_name)}${s.type === 'credit' ? ' on installments' : ''}.</p>
      <div class="done-rows">
        ${row(IC.tag, 'Sale No.:', `<span class="ref">${esc(s.ref)}</span>`)}
        ${row(IC.car, 'Vehicle:', `${esc(c.plate || '')} · ${esc(invName(c))}`)}
        ${row(IC.user, 'Customer:', esc(s.buyer_name))}
        ${row(IC.cash, 'Selling Price:', esc(KES(s.price)))}
        ${row(IC.wallet, s.type === 'bank' ? 'Deposit Paid:' : 'Paid So Far:', `${esc(KES(s.paid))} <small class="pill ${pct >= 100 ? 'good' : 'info'}">${pct >= 100 ? 'Fully Paid' : pct + '%'}</small>`)}
        ${num(s.balance) > 0 ? row(IC.clock, 'Balance:', `<span class="r">${esc(KES(s.balance))}</span>${s.type === 'credit' ? ` <small class="muted">${s.credit_months} × ${esc(KES(s.credit_monthly))}</small>` : ''}`) : ''}
        ${row(IC.refresh, 'Vehicle Status:', `<span class="stflow">${invPill(before === 'reserved' ? 'reserved' : 'available')}<span class="arr">→</span>${invPill('sold')}</span>`)}
      </div>
      ${pending ? `<div class="done-note warn">${IC.info}<span>The sale is waiting for the owner’s approval.</span></div>` : ''}
      <div class="done-note">${IC.info}<span>${note}</span></div></div>`,
    [
      { label: `${IC.eye} View Sale`, fn: async () => slOpen(s.id) },
      { label: `${IC.list} Go to Sales Records`, cls: 'primary red' },
    ],
    'done-m'
  );
}

/* "+ New customer" on New Sale: the short form (Figma 11, frame 07). */
function custQuickAdd(name, onSaved) {
  const S_ = S(),
    bg = modal(
      `<span class="mh-ic">${IC.user}</span><span class="mh-t"><b>Add New Customer</b><small>The customer is saved to Customers and selected on this sale.</small></span>`,
      `<div class="sg2 cqa">
        <label class="field"><span>Full Name <i class="req">*</i></span><input id="qN" value="${esc(name || '')}" placeholder="e.g. Daniel Kiprop"></label>
        <label class="field"><span>Phone Number <i class="req">*</i></span><input id="qP" inputmode="tel" placeholder="e.g. 0729 884 210"><small id="qPm" class="muted"></small></label>
        <label class="field"><span>National ID <i class="req">*</i></span><input id="qI" inputmode="numeric" placeholder="Enter national ID"></label>
        <label class="field"><span>KRA PIN</span><input id="qK" maxlength="11" placeholder="e.g. A011223344K"></label>
        <label class="field"><span>Email</span><input id="qE" type="email" placeholder="name@example.com"></label>
        <label class="field"><span>Alternative Phone</span><input id="qP2" inputmode="tel" placeholder="Optional"></label>
        <label class="field"><span>Physical Address / Town</span><input id="qA" placeholder="e.g. Langas, Eldoret"></label>
        <label class="field"><span>How did they hear about us?</span><select id="qH">${opts(S_.heard_from || [], '', 'Select source')}</select></label>
      </div>
      <div class="muted cqa-n">${IC.info} Copies of the ID and KRA certificate can be added on the customer’s profile.</div>`,
      [
        { label: 'Cancel', cls: 'f-left' },
        {
          label: `${IC.check} Save &amp; Use Customer`,
          cls: 'primary red',
          fn: async (bg) => {
            const v = (id) => $(id, bg).value.trim();
            if (!v('#qN') || !v('#qP') || !v('#qI')) throw new Error('Enter the full name, phone number and national ID.');
            if (dupBlocked(bg)) throw new Error(dupBlocked(bg));
            const r = await API.post('customers.save', { name: v('#qN'), phone: v('#qP'), id_no: v('#qI'), kra: v('#qK').toUpperCase(), email: v('#qE'), phone2: v('#qP2'), address: v('#qA'), heard_from: v('#qH') });
            await loadState();
            onSaved(slCust(r.id));
          },
        },
      ],
      'wide'
    );
  $('#qP', bg).oninput = (e) => {
    const p = e.target.value.replace(/\D/g, '').slice(-9),
      hit = p.length === 9 && (S_.customers || []).find((u) => (u.phone || '').replace(/\D/g, '').endsWith(p));
    $('#qPm', bg).innerHTML = hit ? `<span class="r">Already a customer: ${esc(hit.name)} (${esc(hit.ref)})</span>` : p.length === 9 ? 'No existing customer with this number' : '';
  };
  dupWatch(bg, { qI: (v) => dupCustomer('id_no', v, null, (c) => (bg._close(), onSaved(c))), qK: (v) => dupCustomer('kra', v, null, (c) => (bg._close(), onSaved(c))) });
  $('#qN', bg).focus();
}

/* ---------- Sale Details (Figma 12, frame 01) ---------- */
/** The installments with what has been paid against each, in order. */
function slInstallments(s) {
  if (s.type !== 'credit' || !s.sched) return [];
  let left = num(s.sched.credit_paid);
  return s.sched.dues.map((due, i) => {
    const amt = i === s.sched.dues.length - 1 ? Math.max(0, s.sched.credit - num(s.credit_monthly) * (s.sched.dues.length - 1)) : num(s.credit_monthly),
      paid = Math.min(amt, left);
    left -= paid;
    return { n: i + 1, due, amt, paid, done: paid + 0.5 >= amt, late: paid + 0.5 < amt && due < S().today };
  });
}
function slNextSteps(s) {
  const st = [],
    paid = num(s.balance) <= 0,
    up = num(s.paid) > 0;
  if (s.type === 'credit') {
    st.push([up, 'Down payment received']);
    st.push([s.logbook !== 'pending' || paid, 'Release car to customer']);
    st.push([paid, `Collect ${pl(s.credit_months || 0, 'installment')}, then hand over logbook`]);
  } else if (s.type === 'bank') {
    st.push([up, 'Deposit received']);
    st.push([num(s.finance_due) <= 0 && s.finance_received > 0, `Await ${s.bank || 'financer'} disbursement`]);
    st.push([s.logbook === 'transferred', 'Release car & send logbook to the financer']);
  } else {
    st.push([paid, 'Full payment received']);
    st.push([paid && s.logbook !== 'pending', 'Release car to customer']);
    st.push([s.logbook === 'transferred', 'Hand over logbook & start NTSA transfer']);
  }
  return st;
}
function viewSalesView() {
  const s = slSale(ui.slView);
  if (!s) {
    setTimeout(() => (location.hash = '#/sales-records'), 0);
    return { title: 'Sale Details', html: '' };
  }
  const c = car(s.car_id) || {},
    cu = s.customer_id ? slCust(s.customer_id) : null,
    pct = slPct(s),
    ins = slInstallments(s),
    paidN = ins.filter((i) => i.done).length,
    next = ins.find((i) => !i.done),
    owe = num(s.balance) > 0,
    ask = num((c.ask ?? c.ask_price)),
    disc = ask && s.price ? ask - num(s.price) : 0,
    photo = invPhoto(c, 'front'),
    row = (a, b, cls = '') => `<div class="slr ${cls}"><span>${a}</span><b>${b}</b></div>`,
    kv = (a, b) => (b ? `<div class="slkv"><small>${a}</small><b>${esc(b)}</b></div>` : ''),
    payStatus = s.pay_status === 'paid' ? ['Fully Paid', 'good', IC.check] : s.pay_status === 'overdue' ? ['Overdue', 'orange', IC.warn] : s.type === 'credit' ? ['On Installments', 'info', IC.clock] : s.type === 'bank' ? ['Awaiting Financer', 'purple', IC.clock] : ['Partially Paid', 'info', IC.clock],
    logbookTxt = { pending: 'Held by yard', held: 'Held by yard', initiated: 'Transfer started', transferred: 'Handed over' }[s.logbook] || '—';
  const pays = s.payments
    .filter((p) => p.method !== 'before' || num(p.amount))
    .map(
      (p) => `<div class="slpay ${p.approval === 'pending' ? 'pend' : ''}"><i>${IC.check}</i><div><b>${esc(slPayLabel(s, p))}</b><span>${esc(slMethod(p.method))}${p.reference ? ' · ' + esc(p.reference) : ''}</span><small>${srcWhen(p.created_at || p.date)}${p.approval === 'pending' ? ' · awaiting approval' : ''}</small></div><strong>${esc(KES(p.amount))}</strong><button type="button" class="ib sm" data-rc="${p.id}" title="Receipt ${esc(p.ref)}">${IC.receipt}</button></div>`
    )
    .join('');
  const plan =
    s.type === 'credit'
      ? `<div class="slplan"><b>Installment Plan</b>${row('Plan', `${s.credit_months} × ${esc(KES(s.credit_monthly))} monthly`)}${row('Next due', next ? `<span class="${next.late ? 'r' : 'r'}">${srcDate(next.due)}</span>` : 'All paid')}${row('Final due', ins.length ? srcDate(ins[ins.length - 1].due) : '—')}${row('Installments paid', `${paidN} of ${ins.length}`)}${row('Logbook', logbookTxt)}</div>`
      : s.type === 'bank'
        ? `<div class="slplan fin"><b>Financer</b>${row('Financer', esc(s.bank || '—'))}${row('Approval / Offer No.', esc(s.finance_ref || '—'))}${row('Loan amount', esc(KES(s.finance_amount)))}${row('Loan officer', esc([s.finance_officer, s.finance_officer_phone].filter(Boolean).join(' · ') || '—'))}${row('Received from financer', esc(KES(s.finance_received || 0)))}${row('Logbook', num(s.finance_due) > 0 ? 'To be held as security' : logbookTxt)}</div>`
        : `<div class="slplan cash"><b>Vehicle Handover</b>${row('Handover status', s.logbook === 'pending' ? (owe ? '<span class="o">Pending</span>' : '<span class="o">Pending</span>') : 'Released')}${row('Collection date', '—')}${row('Logbook', logbookTxt)}${row('NTSA transfer', s.logbook === 'transferred' ? 'Done' : 'Not started')}${s.balance_due && owe ? row('Balance due by', `<span class="${s.pay_status === 'overdue' ? 'r' : ''}">${srcDate(s.balance_due)}</span>`) : ''}</div>`;
  return {
    title: 'Sale Details',
    badge: ` <span class="href">${esc(s.ref)}</span>`,
    icon: IC.tag,
    crumbs: [['sales-records', 'Sales Records']],
    crumb: esc(s.ref),
    sub: 'Read-only record of this sale, its payments and documents.',
    head: `<button type="button" class="btn" id="svRc" ${s.payments.length ? '' : 'disabled'}>${IC.print} Print Receipt</button>${owe ? `<button type="button" class="btn red" id="svPay">${IC.cash} Record Payment</button>` : ''}`,
    html: `<div class="ipick has slpick">
        <div class="ipick-v">${photo ? `<img src="${photo.thumb}" alt="">` : `<span class="ph">${IC.car}<small>Vehicle photo</small></span>`}<div class="ipick-n"><b>${esc(c.plate || '—')}</b><span>${esc(invName(c))}</span><small>Year: ${c.year || '—'} · ${esc(c.stock_no || '')}</small></div></div>
        <div class="ipick-i sli"><div><span>Sale Date:</span><b class="tag">${srcDate(s.date)}</b></div><div><span>Salesperson:</span><b class="tag">${esc(slUser(s.agent_id))}</b></div><div><span>Payment Type:</span><b class="tag t-${s.type}">${SL_TYPE[s.type]}</b></div></div>
        <div class="ipick-s2"><div class="cst"><b>Payment Status</b><span class="pill ${payStatus[1]} big">${payStatus[2]}${payStatus[0]}</span><span class="pbar g"><i style="width:${pct}%"></i></span><small>${pct}% paid</small></div></div>
      </div>
      <div class="slg">
        <div class="panel rh">${panelH(IC.user, 'Customer')}<div class="ipb">
          <div class="slwho">${slAvatar(s.buyer_name)}<div><b>${esc(s.buyer_name || '—')}</b><small>${cu ? `Customer since ${srcDate(String(cu.created_at).slice(0, 10))}` : ''}</small></div></div>
          ${kv('Phone Number', s.buyer_phone)}${kv('National ID', s.buyer_id_no)}${kv('KRA PIN', s.buyer_kra || (cu && cu.kra))}${kv('Email', s.buyer_email || (cu && cu.email))}${kv('Physical Address', s.buyer_address || (cu && [cu.address, cu.town].filter(Boolean).join(', ')))}${kv('Heard About Us', cu && cu.heard_from)}
          ${!s.buyer_kra && !(cu && cu.kra) ? `<div class="hint warn">${IC.info} KRA PIN missing: needed before logbook transfer.</div>` : ''}
          ${cu ? `<a href="#" class="sllink" id="svCust">Customer profile ${esc(cu.ref)} <b>View</b></a>` : ''}
        </div></div>
        <div class="panel rh">${panelH(IC.tag, s.type === 'credit' ? 'Pricing & Installments' : s.type === 'bank' ? 'Pricing & Financing' : 'Pricing & Handover')}<div class="ipb">
          ${row('Asking price', ask ? esc(KES(ask)) : '—')}${disc > 0 ? row('Discount', `<span class="o">− ${esc(KES(disc))}</span>`) : ''}${row('Selling price', esc(KES(s.price)), 'big')}
          <span class="pbar g two"><i style="width:${pct}%"></i></span>
          ${row('<i class="dot g"></i>Paid so far', `<span class="g">${esc(KES(s.paid))}</span>`)}${owe ? row(`<i class="dot b"></i>${s.type === 'credit' ? 'Balance on installments' : s.type === 'bank' ? 'Balance from financer' : 'Balance'}`, `<span class="b">${esc(KES(s.balance))}</span>`) : ''}
          ${plan}
          <h4 class="vsub">Next Steps</h4><ul class="slsteps">${slNextSteps(s).map(([ok, t]) => `<li class="${ok ? 'ok' : ''}"><i>${ok ? IC.check : ''}</i>${esc(t)}</li>`).join('')}</ul>
        </div></div>
        <div class="panel rh">${panelH(IC.wallet, 'Payments & Documents')}<div class="ipb">
          <h4 class="vsub">Payment History</h4>${pays || '<div class="muted">No payments recorded yet.</div>'}
          ${next ? `<div class="slpay next ${next.late ? 'late' : ''}"><i>${IC.clock}</i><div><b>Installment ${next.n} of ${ins.length}</b><span>Due ${srcDate(next.due)}</span><small>${next.paid ? `${esc(KES(next.paid))} paid` : 'Not paid yet'}</small></div><strong>${esc(KES(next.amt - next.paid))}</strong></div>` : ''}
          ${row('Balance outstanding', `<span class="${owe ? 'r' : 'g'}">${esc(KES(s.balance))}</span>`, 'big')}
          <h4 class="vsub">Documents</h4>
          ${s.agreement_gen ? `<div class="dfile"><i class="ftag">DOC</i><div><b>Sales Agreement (generated)</b><span>${agrPill(s.agreement_gen, s.agreement_file)} · ${esc(agrWhen(s.agreement_gen.generated_at))}</span></div><button type="button" class="ib" id="svGenV" title="View" aria-label="View the generated agreement">${IC.eye}</button><button type="button" class="ib" id="svGenP" title="Print" aria-label="Print the generated agreement">${IC.print}</button></div>` : ''}
          ${s.agreement_file ? `<div class="dfile"><i class="ftag">PDF</i><div><b>${esc(s.agreement_name || 'Sale agreement')}</b><span>${s.agreement_size ? srcMB(s.agreement_size) : ''}</span></div><a class="ib" href="api/?r=sales.file&id=${s.id}" target="_blank" rel="noopener" title="View">${IC.eye}</a><a class="ib" href="api/?r=sales.file&id=${s.id}&download=1" title="Download">${IC.dl}</a></div>` : `<div class="dfile none"><span>${s.agreement_gen ? 'Awaiting the signed copy. The car can’t be released until it is attached.' : 'No signed agreement uploaded.'}</span><button type="button" class="btn sm red-o" id="svAg">${IC.upload} Upload</button><input type="file" id="svAgF" accept="application/pdf,image/jpeg,image/png" hidden></div>`}
          ${s.payments.filter((p) => p.has_proof).map((p) => `<div class="dfile"><i class="ftag">${/\.pdf$/i.test(p.proof_name || '') ? 'PDF' : 'IMG'}</i><div><b>${esc(p.proof_name || 'Proof of payment')}</b><span>${esc(p.ref)}</span></div><a class="ib" href="api/?r=payments.file&id=${p.id}" target="_blank" rel="noopener" title="View">${IC.eye}</a></div>`).join('')}
        </div></div>
      </div>
      <div class="src-acts plain"><button type="button" class="btn big" id="svBack">${IC.back} Back to Sales</button><span class="grow"></span><small class="muted">Recorded by <b>${esc(slUser(s.created_by))}</b> · ${srcWhen(s.created_at)}</small></div>`,
    bind: () => {
      $('#svBack').onclick = () => (location.hash = '#/sales-records');
      if ($('#svPay')) $('#svPay').onclick = () => slPayModal(s);
      $('#svRc').onclick = () => slReceiptModal(s);
      $$('[data-rc]').forEach((b) => (b.onclick = () => slReceiptModal(s, +b.dataset.rc)));
      if ($('#svCust'))
        $('#svCust').onclick = (e) => {
          e.preventDefault();
          if (typeof custOpen === 'function') custOpen(cu.id);
        };
      if ($('#svGenV')) $('#svGenV').onclick = () => agrModal(s.agreement_gen, { from: 'sale', sub: `${s.ref} · ${[c.plate, c.make, c.model].filter(Boolean).join(' ')}` });
      if ($('#svGenP')) $('#svGenP').onclick = () => agrPrint(s.agreement_gen);
      if ($('#svAg')) {
        $('#svAg').onclick = () => $('#svAgF').click();
        $('#svAgF').onchange = async (e) => {
          const fd = new FormData();
          fd.append('id', s.id);
          fd.append('file', e.target.files[0]);
          try {
            await API.upload('sales.agreement', fd);
            await refresh('Agreement uploaded');
          } catch (x) {
            toast(x.message, true);
          }
        };
      }
    },
  };
}
/** What a payment was for, as the history and receipts say it. */
function slPayLabel(s, p) {
  if (p.method === 'tradein') return 'Trade-in car';
  if (p.method === 'financier') return `${s.bank || 'Financer'} disbursement`;
  const n = String(p.note || '');
  if (/booking|reserv/i.test(n)) return 'Reservation deposit';
  if (/^deposit$/i.test(n)) return s.type === 'bank' ? 'Customer deposit' : 'Down payment';
  return n || 'Payment';
}

/** Late fee for an overdue installment: the flat fee from Sales Rules, else the monthly rate. */
function slLateFee(i) {
  const R = cfg('sales_rules'),
    rate = num(S().settings.loan_penalty_rate);
  if (num(R.late_fee) > 0) return num(R.late_fee);
  return rate && i ? Math.round((((i.amt - i.paid) * rate) / 100) / 100) * 100 : 0;
}

/* ---------- Record Payment (Figma 12, frames 03 and 04; Payments → Record Payment) ---------- */
function slPayModal(s, cfg = {}) {
  if (!s) return;
  const c = car(s.car_id) || {},
    ins = slInstallments(s),
    next = ins.find((i) => !i.done),
    missed = ins.filter((i) => i.late),
    late = s.pay_status === 'overdue',
    lateDays = next && next.late ? slDays(next.due, S().today) : s.balance_due && late ? slDays(s.balance_due, S().today) : 0,
    rate = num(S().settings.loan_penalty_rate),
    feeSug = late ? slLateFee(next) : 0,
    forOpts = [
      ...ins.filter((i) => !i.done).slice(0, 3).map((i) => [`i${i.n}`, `Installment ${i.n} of ${ins.length}${i.late ? ' (overdue)' : ''}`, i.amt - i.paid]),
      ...(s.type === 'bank' && num(s.finance_due) > 0 ? [['fin', `${s.bank || 'Financer'} disbursement`, num(s.finance_due)]] : []),
      ['bal', s.type === 'credit' ? 'Clear full balance' : 'Balance payment', num(s.balance)],
      ['part', 'Part payment', ''],
    ],
    first = forOpts[0],
    staff = (S().users || []).filter((u) => u.active),
    pct = slPct(s);
  const bg = modal(
    `<span class="mh-ic">${IC.cash}</span><span class="mh-t"><b>Record Payment ${late ? '<span class="pill orange sm">Overdue</span>' : ''}</b><small>${esc(s.ref)} · ${esc(c.plate || '')} ${esc(invName(c))} · ${esc(s.buyer_name || '')}</small></span>`,
    `<div class="pysum"><div><small>Selling Price</small><b>${esc(KES(s.price))}</b></div><div><small>Paid So Far</small><b class="g">${esc(KES(s.paid))}</b></div><div><small>Balance</small><b class="r">${esc(KES(s.balance))}</b></div>
      <span class="pbar ${late ? 'o' : ''}"><i style="width:${pct}%"></i></span><em>${pct}% paid</em></div>
    ${missed.length ? `<div class="pymiss">${IC.warn}<span><b>Missed:</b> Installment ${missed[0].n} of ${ins.length} · ${esc(KES(missed[0].amt - missed[0].paid))} · was due ${srcDate(missed[0].due)}</span><b>${pl(lateDays, 'day')} overdue</b></div>` : late && s.balance_due ? `<div class="pymiss">${IC.warn}<span><b>Overdue:</b> balance was due ${srcDate(s.balance_due)}</span><b>${pl(lateDays, 'day')} overdue</b></div>` : ''}
    <div class="sg2 pyf">
      <label class="field"><span>Payment For <i class="req">*</i></span><select id="pyFor">${forOpts.map(([k, l]) => `<option value="${k}">${esc(l)}</option>`).join('')}</select></label>
      <label class="field"><span>Amount Received (KES) <i class="req">*</i></span><input id="pyAmt" inputmode="decimal" value="${first[2] ? K(first[2] + feeSug) : ''}"><small class="g" id="pyHint"></small></label>
      <label class="field"><span>Payment Date <i class="req">*</i></span><input type="date" id="pyDate" value="${S().today}" max="${S().today}"></label>
      <label class="field"><span>Payment Method <i class="req">*</i></span><select id="pyM">${opts(s.type === 'bank' ? [...SL_METHODS, ['financier', 'Paid by financer']] : SL_METHODS, s.type === 'bank' && first[0] === 'fin' ? 'financier' : 'mpesa')}</select></label>
      <label class="field"><span>Reference / Transaction No.</span><input id="pyRef" autocapitalize="characters" placeholder="e.g. SL8N3P6RWD"></label>
      <label class="field"><span>Received By</span><select id="pyBy">${opts(staff.map((u) => [String(u.id), u.name]), String(App.me.id))}</select></label>
      ${s.type === 'credit' || late ? `<label class="field"><span>Late Fee (KES)</span><span class="kes"><input id="pyFee" inputmode="decimal" value="${feeSug ? K(feeSug) : ''}" placeholder="0"><a href="#" id="pyWaive">Waive</a></span></label>` : '<span></span>'}
      <label class="field"><span>Proof of Payment <small class="muted">(Optional)</small></span><span class="sdrop sm" id="pyProof">${IC.upload}<span>Upload M-Pesa message or slip</span></span><input type="file" id="pyFile" accept="application/pdf,image/jpeg,image/png" hidden></label>
    </div>
    <div class="pyafter" id="pyAfter"></div>`,
    [
      { label: 'Cancel', cls: 'f-left' },
      { label: `${IC.print} Save &amp; Print Receipt`, fn: (bg) => save(bg, true) },
      { label: `${IC.check} Save Payment`, cls: 'primary red', fn: (bg) => save(bg, false) },
    ],
    'wide pym'
  );
  let proof = null;
  const amt = () => num(slMoney($('#pyAmt', bg).value)),
    fee = () => ($('#pyFee', bg) ? num(slMoney($('#pyFee', bg).value)) : 0),
    after = () => {
      const a = Math.max(0, amt() - fee()),
        paid = num(s.paid) + a,
        bal = Math.max(0, num(s.balance) - a),
        p2 = s.payable ? Math.min(100, Math.round((paid / s.payable) * 100)) : 0,
        nxt = (() => {
          if (s.type !== 'credit') return null;
          let left = a;
          for (const i of ins) {
            const owe = i.amt - i.paid;
            if (owe <= 0.5) continue;
            if (left + 0.5 < owe) return i.due;
            left -= owe;
          }
          return null;
        })(),
        st = bal <= 0 ? 'Fully Paid' : 'Partially Paid';
      $('#pyHint', bg).textContent = fee() ? `✓ ${K(amt() - fee())} applied + late fee ${K(fee())}` : '';
      $('#pyAfter', bg).innerHTML = `<div><b>After this payment</b><small>${late ? 'Overdue → ' : ''}${st}</small><span class="pbar g"><i style="width:${p2}%"></i></span><em>${p2}% paid</em></div><div><small>Paid</small><b class="g">${esc(KES(paid))}</b></div><div><small>Balance</small><b>${esc(KES(bal))}</b></div>${nxt ? `<div><small>Next due</small><b>${srcDate(nxt)}</b></div>` : ''}`;
    };
  $('#pyFor', bg).onchange = (e) => {
    const o = forOpts.find((x) => x[0] === e.target.value);
    $('#pyAmt', bg).value = o[2] ? K(o[2] + (o[0].startsWith('i') ? fee() : 0)) : '';
    if (o[0] === 'fin') $('#pyM', bg).value = 'financier';
    after();
  };
  $('#pyAmt', bg).oninput = after;
  if ($('#pyFee', bg)) $('#pyFee', bg).oninput = after;
  if ($('#pyWaive', bg))
    $('#pyWaive', bg).onclick = (e) => {
      e.preventDefault();
      const f = fee();
      $('#pyFee', bg).value = '';
      $('#pyAmt', bg).value = K(Math.max(0, amt() - f));
      after();
    };
  $('#pyProof', bg).onclick = () => $('#pyFile', bg).click();
  $('#pyFile', bg).onchange = (e) => {
    proof = e.target.files[0] || null;
    if (proof) $('#pyProof', bg).innerHTML = `${IC.doc}<span>${esc(proof.name)}</span>`;
  };
  after();
  async function save(bg, print) {
    const a = amt(),
      f = fee(),
      m = $('#pyM', bg).value,
      ref = $('#pyRef', bg).value.trim().toUpperCase();
    if (!a) throw new Error('Enter the amount received.');
    if (a - f > num(s.balance) + 0.5) throw new Error(`That is more than the balance of ${KES(s.balance)}.`);
    if (m !== 'cash' && !ref) throw new Error('Enter the reference or transaction number.');
    const forTxt = $('#pyFor', bg).selectedOptions[0].textContent.replace(' (overdue)', '');
    const r = await API.post('sales.pay', { sale_id: s.id, amount: a - f, late_fee: f || '', date: $('#pyDate', bg).value, method: m, reference: ref, received_by: $('#pyBy', bg).value, note: forTxt });
    if (proof) {
      const fd = new FormData();
      fd.append('id', r.id);
      fd.append('file', proof);
      try {
        await API.upload('payments.proof', fd);
      } catch (x) {
        toast('Payment saved; the proof did not upload: ' + x.message, true);
      }
    }
    await loadState();
    render();
    const s2 = slSale(s.id);
    setTimeout(() => (print ? slReceiptModal(s2, r.id) : slPaidModal(s2, r, a, f, late)), 0);
    if (cfg.onSaved) cfg.onSaved(r);
  }
}
/** "Payment Recorded Successfully!" */
function slPaidModal(s, r, a, f, wasLate) {
  const c = car(s.car_id) || {},
    row = (ic, l, v) => `<div>${ic}<span>${l}</span><b>${v}</b></div>`,
    st = s.pay_status === 'paid' ? invPill('available').replace('Available', 'Fully Paid') : slStatusPill(s);
  modal(
    '',
    `<div class="done"><div class="done-ic">${IC.check}</div><h2>Payment Recorded Successfully!</h2><p>${esc(KES(a))} received from ${esc(s.buyer_name)} for ${esc(c.plate || 'the car')}.</p>
      <div class="done-rows">
        ${row(IC.tag, 'Receipt No.:', `<span class="ref">${esc(r.ref)}</span>`)}
        ${row(IC.car, 'Sale:', `${esc(s.ref)} · ${esc(c.plate || '')}`)}
        ${row(IC.user, 'Customer:', esc(s.buyer_name))}
        ${row(IC.cash, 'Amount Received:', `<span class="g">${esc(KES(a))}</span>${f ? ` <small class="muted">incl. ${K(f)} late fee</small>` : ''}`)}
        ${row(IC.wallet, 'Balance:', `<span class="${num(s.balance) ? 'r' : 'g'}">${esc(KES(s.balance))}</span> <small class="pill ${num(s.balance) ? 'info' : 'good'}">${slPct(s)}% paid</small>`)}
        ${row(IC.refresh, 'Payment Status:', `<span class="stflow">${wasLate ? '<span class="pill orange">Overdue</span><span class="arr">→</span>' : ''}${st}</span>`)}
      </div>
      ${r.pending ? `<div class="done-note warn">${IC.info}<span>The payment is waiting for the owner’s approval before it counts.</span></div>` : ''}
      <div class="done-note">${IC.info}<span>${s.next_due ? `Next payment due ${srcDate(s.next_due)}.` : 'The sale is fully paid.'} Receipt ${esc(r.ref)} is ready to print.</span></div></div>`,
    [
      { label: `${IC.eye} View Sale`, fn: async () => slOpen(s.id) },
      { label: `${IC.print} Print Receipt`, fn: async () => setTimeout(() => slReceiptModal(s, r.id), 0) },
      { label: `${IC.list} Back to Records`, cls: 'primary red', fn: async () => (location.hash = '#/sales-records') },
    ],
    'done-m'
  );
}

/* ---------- Receipt (Figma 12, frames 05 and 06) ---------- */
function slReceiptHTML(s, p) {
  const c = car(s.car_id) || {},
    upTo = s.payments.filter((x) => x.date < p.date || (x.date === p.date && x.id <= p.id)),
    paidTo = sum(upTo.filter((x) => x.approval !== 'pending').map((x) => x.amount)),
    remaining = Math.max(0, num(s.payable) - paidTo),
    fee = num(p.late_fee),
    tot = num(p.amount) + fee;
  return `<div class="rcpt"><div class="rcpt-h"><div><b class="brand-r">${esc(App.business)}</b><small>${esc(S().settings.location || '')}${S().settings.phone ? ' · ' + esc(S().settings.phone) : ''}</small></div><div class="r"><b>RECEIPT</b><span>No. ${esc(p.ref)}</span><small>${srcWhen(p.created_at || p.date)}</small></div></div>
    <div class="rcpt-g"><div><small>Received from</small><b>${esc(s.buyer_name || '')}</b><span>${esc(s.buyer_phone || '')}</span></div><div><small>Sale No.</small><b class="ref">${esc(s.ref)}</b><span>${SL_TYPE[s.type]}${s.type === 'credit' ? ' · ' + pl(s.credit_months, 'month') : ''}</span></div>
      <div><small>Vehicle</small><b>${esc(c.plate || '')} · ${esc(invName(c))}</b></div><div><small>Payment Method</small><b>${esc(slMethod(p.method))}${p.reference ? ' · ' + esc(p.reference) : ''}</b></div></div>
    <table class="rcpt-t"><thead><tr><th>Description</th><th>Amount (KES)</th></tr></thead><tbody><tr><td>${esc(slPayLabel(s, p))}${/installment/i.test(p.note || '') ? '' : ' on vehicle purchase'}</td><td>${K(p.amount)}</td></tr>${fee ? `<tr><td>Late payment fee</td><td>${K(fee)}</td></tr>` : ''}</tbody></table>
    <div class="rcpt-tot"><span>Amount Paid</span><b>${esc(KES(tot))}</b></div><p class="rcpt-w">${esc(amountWords(tot))} only</p>
    <div class="rcpt-sum"><b>Account Summary</b><div><span>Selling price</span><b>${esc(KES(s.price))}</b></div><div><span>Total paid to date</span><b class="g">${esc(KES(paidTo))}</b></div><div><span>Balance remaining</span><b class="r">${esc(KES(remaining))}</b></div>${s.type === 'credit' && remaining > 0 && s.next_due ? `<div><span>Next installment</span><b>${esc(KES(s.credit_monthly))} due ${srcDate(s.next_due)}</b></div>` : ''}</div>
    <div class="rcpt-f"><div><small>Served by</small><b>${esc(slUser(p.received_by || p.created_by))}</b></div><div class="stamp">PAID</div><div class="sig"><span></span><small>Authorised signature</small></div></div>
    <p class="rcpt-ty">Thank you for choosing ${esc(App.business)}.</p></div>`;
}
function slReceiptModal(s, payId) {
  if (!s || !s.payments.length) return;
  const list = s.payments.slice().reverse(),
    p0 = list.find((p) => p.id === payId) || list[0],
    bg = modal(
      `<span class="mh-ic">${IC.receipt}</span><span class="mh-t"><b>Payment Receipt</b><small>${esc(s.ref)} · ${esc((car(s.car_id) || {}).plate || '')} · ${esc(s.buyer_name || '')}</small></span>`,
      `<label class="rcsel">Receipt for <select id="rcSel">${list.map((p) => `<option value="${p.id}" ${p.id === p0.id ? 'selected' : ''}>${esc(p.ref)} · ${esc(slPayLabel(s, p))} · ${srcDate(p.date)}</option>`).join('')}</select></label><div id="rcBox">${slReceiptHTML(s, p0)}</div><p class="muted rc-n">${IC.info} Print it, or choose “Save as PDF” in the print window to send the customer a copy${s.buyer_email ? ` at ${esc(s.buyer_email)}` : ''}.</p>`,
      [
        { label: 'Close', cls: 'f-left' },
        { label: `${IC.print} Print`, cls: 'primary red', fn: async (bg) => (printHTML($('#rcBox', bg).innerHTML), false) },
      ],
      'rcm'
    );
  $('#rcSel', bg).onchange = (e) => ($('#rcBox', bg).innerHTML = slReceiptHTML(s, s.payments.find((p) => p.id === +e.target.value)));
}
