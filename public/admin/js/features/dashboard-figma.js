/* ---------- Dashboard (Figma, 4 Dec 2026) ----------
   Greeting, period picker, four headline cards, "Needs attention" chips, Sales & Collections
   (last 6 months), Stock at a Glance, Instalments Behind, Logbook Loans Past Due, Slow Movers,
   Recent Activity and Quick Actions. Built only from the state the app already loads. */
const DH_STAGE = [
  ['available', 'Available', '#16a34a'],
  ['pending', 'Pending Inspection', '#eab308'],
  ['reserved', 'Reserved', '#3b82f6'],
  ['unavailable', 'Unavailable', '#dc2626'],
];
const dhStage = (c) => {
  const k = invStage(c);
  return k === 'attention' ? 'pending' : k;
};
const dhStock = () => S().cars.filter((c) => !['sold', 'withdrawn'].includes(c.status));
const dhM = (v) => {
  v = num(v);
  const a = Math.abs(v);
  return a >= 1e6 ? +(v / 1e6).toFixed(2) + 'M' : a >= 1e3 ? Math.round(v / 1e3) + 'K' : String(Math.round(v));
};
const dhIn = (d, from, to) => !!d && d.slice(0, 10) >= from && d.slice(0, 10) <= to;
/** Money received in a date range: sale payments and loan repayments (approved, real money). */
const dhCollected = (from, to) =>
  [...(S().sales || []).flatMap((s) => s.payments || []), ...(S().loans || []).flatMap((l) => l.payments || [])].filter(
    (p) => p.approval !== 'pending' && !['before', 'tradein'].includes(p.method) && dhIn(p.date, from, to)
  );
const dhDaysLate = (s) => {
  if (s.type === 'credit' && s.sched && s.sched.overdue_days) return s.sched.overdue_days;
  const d = s.next_due || s.balance_due;
  return d ? Math.max(0, slDays(d, S().today)) : 0;
};
const dhBehind = (s) => (s.type === 'credit' && s.sched && s.sched.arrears > 0 ? s.sched.arrears : num(s.balance));
function dhGreeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}
function dhPerShort(per, from) {
  return per === 'month' || per === 'last' ? srcMonth(from.slice(0, 7)).slice(0, 3) : per === 'year' ? from.slice(0, 4) : '3 months';
}
/** Everything that happened lately, newest first: payments, sales, status changes, inspections, sourcing. */
function dhActivity() {
  const out = [],
    c = (id) => car(id) || {},
    when = (x) => x.created_at || x.at || (x.date ? x.date + ' 00:00:00' : '');
  (S().sales || []).forEach((s) => {
    const cc = c(s.car_id);
    if (!s.reserved) out.push({ t: when(s), ic: IC.tag, cls: 'r', h: `${esc(cc.plate || '')} sold to ${esc(s.buyer_name || '')} (${esc(s.ref || '')})`, s: '' });
    (s.payments || []).forEach((p) => {
      if (['before', 'tradein'].includes(p.method)) return;
      out.push({ t: when(p), ic: IC.cash, cls: 'g', h: `Payment received: ${esc(KES(p.amount))} from ${esc(s.buyer_name || '')}${p.ref ? ` (${esc(p.ref)})` : ''}`, s: slMethod(p.method) });
    });
  });
  (S().status_log || []).forEach((l) => {
    const cc = c(l.car_id),
      to = l.to;
    if (to === 'sold') return;
    const h =
      to === 'withdrawn'
        ? `${esc(cc.plate || '')} withdrawn by owner${cc.owner_name ? ' ' + esc(cc.owner_name) : ''}`
        : to === 'reserved'
          ? `${esc(cc.plate || '')} reserved${l.remarks ? ` for ${esc(l.remarks)}` : ''}${cc.reserved_until ? ` until ${srcDate(cc.reserved_until)}` : ''}`
          : `${esc(cc.plate || '')} set to ${esc((INV_STAGE[to] || [to])[0])}`;
    out.push({ t: l.at || when(l), ic: to === 'withdrawn' ? IC.x : to === 'reserved' ? IC.edit : IC.car, cls: to === 'withdrawn' ? 'gr' : 'b', h, s: l.by || '' });
  });
  (S().inspections || []).forEach((x) => {
    const cc = c(x.car_id),
      res = x.result === 'attention' ? 'Needs Attention' : x.result === 'passed' ? 'Passed' : x.result || '';
    out.push({ t: when(x), ic: IC.clipCheck, cls: 'b', h: `${esc(cc.plate || '')} inspected – ${esc(res)}${x.result === 'attention' ? ' → Unavailable' : x.result === 'passed' ? ' → Available' : ''}`, s: x.inspector || x.created_by || '' });
  });
  (S().sourcings || []).forEach((r) => {
    if (['draft', 'void'].includes(r.status) || r.voided_at) return;
    out.push({ t: r.submitted_at || when(r), ic: IC.car, cls: 'gr', h: `${esc(r.plate || '')} sourced (${esc(r.ref || '')}) · ${r.ownership === 'third' ? 'Third-Party' : 'Yard Owned'}`, s: r.by_name || '' });
  });
  return out.filter((x) => x.t).sort((a, b) => String(b.t).localeCompare(String(a.t)));
}
function dhWhen(t) {
  const d = t.slice(0, 10),
    tm = t.slice(11, 16),
    today = S().today,
    y = new Date(D(today).getTime() - 864e5).toISOString().slice(0, 10),
    hm = tm && tm !== '00:00' ? (() => {
      let [h, m] = tm.split(':').map(Number);
      const ap = h >= 12 ? 'PM' : 'AM';
      h = h % 12 || 12;
      return `, ${pad(h)}:${pad(m)} ${ap}`;
    })() : '';
  return (d === today ? 'Today' : d === y ? 'Yesterday' : srcDate(d)) + hm;
}

function viewHome() {
  const per = ui.dhPer || 'month',
    [from, to] = invRange(per),
    months = per === 'quarter' ? 3 : per === 'year' ? 12 : 1,
    prevFrom = addMonthsP(from.slice(0, 7), -months) + '-01',
    prevTo = new Date(D(from).getTime() - 864e5).toISOString().slice(0, 10),
    short = dhPerShort(per, from),
    prevShort = per === 'month' ? srcMonth(prevFrom.slice(0, 7)).slice(0, 3) : 'before',
    today = S().today,
    stock = dhStock(),
    byStage = Object.fromEntries(DH_STAGE.map(([k]) => [k, stock.filter((c) => dhStage(c) === k).length])),
    askVal = sum(stock.map((c) => num(c.ask ?? c.ask_price))),
    sales = slList(),
    sold = sales.filter((s) => dhIn(s.date, from, to)),
    soldPrev = sales.filter((s) => dhIn(s.date, prevFrom, prevTo)),
    soldVal = sum(sold.map((s) => num(s.price))),
    target = num(S().settings.sales_target) * months,
    col = sum(dhCollected(from, to).map((p) => num(p.amount))),
    colPrev = sum(dhCollected(prevFrom, prevTo).map((p) => num(p.amount))),
    owing = sales.filter((s) => num(s.balance) > 0 && s.balance_known !== false),
    loans = (S().loans || []).filter((l) => l.status === 'active'),
    loansKnown = loans.filter((l) => l.balance_known !== false),
    owed = sum(owing.map((s) => num(s.balance))) + sum(loansKnown.map((l) => num(l.balance))),
    behind = owing.filter((s) => s.pay_status === 'overdue').sort((a, b) => dhDaysLate(b) - dhDaysLate(a)),
    loLate = loans.filter((l) => l.overdue).sort((a, b) => b.overdue_days - a.overdue_days),
    late = sum(behind.map(dhBehind)) + sum(loLate.map((l) => num(l.balance))),
    noPrice = stock.filter((c) => !num(c.ask ?? c.ask_price)).length,
    noPhoto = stock.filter((c) => !(c.photos || []).length).length,
    sellerLate = (S().sourcings || []).filter((r) => r.ownership === 'yard' && num(r.owed) > 0 && r.due_date && r.due_date < today),
    apprN = isOwner() ? (S().sourcings || []).filter((r) => r.status === 'pending').length : 0,
    slow = stock.filter((c) => daysIn(c) > 60).sort((a, b) => daysIn(b) - daysIn(a)),
    avgDays = stock.length ? Math.round(sum(stock.map(daysIn)) / stock.length) : 0,
    acts = dhActivity().slice(0, 5),
    first = String((App.me && App.me.name) || '').split(' ')[0],
    dow = new Date(D(today)).toLocaleDateString('en-GB', { weekday: 'long' }),
    pctOf = (a, b) => (b ? Math.min(100, Math.round((a / b) * 100)) : 0),
    delta = (a, b, fmt) =>
      b || a
        ? `<span class="dh-d ${a >= b ? 'up' : 'dn'}">${a >= b ? '▲' : '▼'} ${fmt(a, b)}</span>`
        : '',
    chip = (n, label, href, key) => (n ? `<a class="dh-chip" href="${href}" data-chip="${key}">${label} ${IC.chevR}</a>` : ''),
    chips = [
      chip(apprN, `${pl(apprN, 'sourced vehicle')} waiting for approval`, '#/sourcing-records', 'appr'),
      chip(noPrice, `${pl(noPrice, 'car')} ${noPrice === 1 ? 'has' : 'have'} no asking price`, '#/inventory-records', 'price'),
      chip(noPhoto, `${pl(noPhoto, 'car')} ${noPhoto === 1 ? 'has' : 'have'} no photos`, '#/inventory-records', 'photo'),
      chip(behind.length, `${pl(behind.length, 'instalment')} overdue`, '#/sales-records', 'late'),
      chip(loLate.length, `${pl(loLate.length, 'logbook loan')} past due`, '#/loans', 'loan'),
      chip(sellerLate.length, `${pl(sellerLate.length, 'seller balance')} overdue`, '#/sourcing-records', 'seller'),
    ].filter(Boolean),
    bar = (pct, cls) => `<div class="dh-bar ${cls}"><i style="width:${Math.max(0, Math.min(100, pct))}%"></i></div>`,
    loOk = loans.filter((l) => !l.overdue),
    nextDue = loOk.map((l) => (l.sched && l.sched.next) || l.due_date).filter(Boolean).sort()[0];
  return {
    title: `${dhGreeting()}${first ? ', ' + esc(first) : ''}`,
    icon: IC.home,
    crumb: 'Dashboard',
    sub: `Here’s how ${esc(App.business)} is doing today · ${dow}, ${srcDate(today)}`,
    head: `<label class="per per2">${IC.cal}<span><select id="dhPer" aria-label="Period">${Object.entries(INV_PERIODS)
      .map(([k, l]) => `<option value="${k}" ${k === per ? 'selected' : ''}>${l}</option>`)
      .join('')}</select><small>${srcDate(from)} – ${srcDate(to)}</small></span></label><a class="btn red" href="#/sales-new">${IC.plus} New Sale</a>`,
    html: `<div class="dh">
      <div class="dh-kpis">
        <a class="dh-k hero" href="#/inventory-records"><span class="dh-kh"><i>${IC.car}</i>Cars in the yard</span>
          <b class="dh-v">${stock.length} <small>cars</small></b><span class="dh-s">KES ${dhM(askVal)} at asking prices</span>
          <div class="dh-seg">${DH_STAGE.map(([k, l, c]) => (byStage[k] ? `<i style="flex:${byStage[k]};background:${c}" title="${l}: ${byStage[k]}"></i>` : '')).join('')}</div></a>
        <a class="dh-k" href="#/sales-records"><span class="dh-kh"><i class="r">${IC.tag}</i>Sold in ${short}</span>
          <div class="dh-vr"><b class="dh-v">${sold.length} <small>${sold.length === 1 ? 'car' : 'cars'}</small></b>${delta(sold.length, soldPrev.length, (a, b) => `${Math.abs(a - b)} vs ${prevShort}`)}</div>
          <span class="dh-s">KES ${dhM(soldVal)}${target ? ` · ${pctOf(soldVal, target)}% of ${dhM(target)} target` : ''}</span>${bar(target ? pctOf(soldVal, target) : sold.length ? 100 : 0, 'r')}</a>
        <a class="dh-k" href="#/payments"><span class="dh-kh"><i class="g">${IC.cash}</i>Collected in ${short}</span>
          <div class="dh-vr"><b class="dh-v">${dhM(col)}</b>${colPrev ? delta(col, colPrev, (a, b) => `${Math.abs(Math.round(((a - b) / b) * 100))}%`) : ''}</div>
          <span class="dh-s">KES${target ? ` · ${pctOf(col, target)}% of ${dhM(target)} goal` : ` · ${pl(dhCollected(from, to).length, 'payment')}`}</span>${bar(target ? pctOf(col, target) : col ? 100 : 0, 'g')}</a>
        <a class="dh-k" href="#/sales-records" data-chip="owing"><span class="dh-kh"><i class="a">${IC.clock}</i>Owed to the yard</span>
          <div class="dh-vr"><b class="dh-v">${dhM(owed)}</b>${late ? `<span class="dh-d late">${dhM(late)} late</span>` : ''}</div>
          <span class="dh-s">${pl(owing.length, 'sale')} with a balance${S().loans ? ` · ${pl(loans.length, 'loan')}` : ''}</span>${bar(owed ? pctOf(late, owed) : 0, 'a')}</a>
      </div>
      ${
        chips.length
          ? `<div class="dh-att"><b>${IC.warn} Needs attention</b><div class="dh-chips">${chips.join('')}</div></div>`
          : `<div class="dh-att ok"><b>${IC.checkCircle} All clear</b><span>No overdue payments, and every car has a price and photos.</span></div>`
      }
      <div class="dh-row2">
        <div class="panel">${panelH(IC.chart, 'Sales &amp; Collections <small class="muted">Last 6 months · KES</small>', '<span class="dh-lg"><i class="s"></i>Sales <i class="c"></i>Collected</span>')}
          <div class="dh-chart"><canvas id="dhSC"></canvas></div></div>
        <div class="panel">${panelH(IC.pie, 'Stock at a Glance', `<a class="vall" href="#/inventory">Inventory ${IC.chevR}</a>`)}
          <div class="dh-stock"><div class="dh-donut"><canvas id="dhDo"></canvas><div class="dh-dc"><b>${stock.length}</b><span>in stock</span></div></div>
            <ul class="dh-leg">${DH_STAGE.map(([k, l, c]) => `<li><i style="background:${c}"></i><span>${l}</span><b>${byStage[k]}</b></li>`).join('')}</ul></div>
          <div class="dh-sf"><span>Stock value <b>KES ${dhM(askVal)}</b></span><span>Avg. ${pl(avgDays, 'day')} in yard</span></div></div>
      </div>
      <div class="dh-row3">
        <div class="panel">${panelH(IC.people, `Instalments Behind <em class="dh-n">${behind.length}</em>`)}
          ${
            behind.length
              ? `<ul class="dh-list">${behind
                  .slice(0, 3)
                  .map((s) => {
                    const cc = car(s.car_id) || {};
                    return `<li data-sale="${s.id}">${slAvatar(s.buyer_name)}<div><b>${esc(s.buyer_name || '')}</b><small>${esc(cc.plate || '')} · ${esc(s.ref || '')}</small></div><div class="r"><b>${esc(KES(dhBehind(s)))}</b><span class="pill bad sm">${dhDaysLate(s) ? `${pl(dhDaysLate(s), 'day')} late` : 'Overdue'}</span></div></li>`;
                  })
                  .join('')}</ul><button type="button" class="btn dh-rem" id="dhRem">${IC.mail} Send payment reminders</button>`
              : `<div class="dh-ok">${IC.checkCircle}<span><b>No one is behind</b><small>Every instalment is paid up to date.</small></span></div>`
          }
          <a class="dh-more" href="#/sales-records" data-chip="late">All instalments ${IC.chevR}</a></div>
        <div class="panel">${panelH(IC.doc, `Logbook Loans Past Due <em class="dh-n">${loLate.length}</em>`)}
          ${
            !S().loans
              ? '<div class="empty">Only the owner sees logbook loans.</div>'
              : `${
                  loLate.length
                    ? `<ul class="dh-list">${loLate
                        .slice(0, 2)
                        .map(
                          (l) =>
                            `<li data-loan="${l.id}">${slAvatar(l.borrower)}<div><b>${esc(l.borrower || '')}</b><small>${esc(l.plate || l.vehicle || '')}${l.due_date ? ` · due ${srcDate(l.due_date)}` : ''}</small></div><div class="r"><b>${esc(KES(l.balance))}</b><span class="pill orange sm">${pl(l.overdue_days, 'day')}</span></div></li>`
                        )
                        .join('')}</ul>`
                    : ''
                }${
                  loOk.length || !loLate.length
                    ? `<div class="dh-ok">${IC.checkCircle}<span><b>${loLate.length ? `${pl(loOk.length, 'other loan')} ${loOk.length === 1 ? 'is' : 'are'} on time` : loans.length ? `All ${pl(loans.length, 'loan')} on time` : 'No active loans'}</b><small>${loOk.length ? `KES ${dhM(sum(loOk.map((l) => num(l.balance))))} out${nextDue ? ` · next due ${srcDate(nextDue)}` : ''}` : 'Nothing is past due.'}</small></span></div>`
                    : ''
                }`
          }
          <a class="dh-more" href="#/loans">All loans ${IC.chevR}</a></div>
        <div class="panel">${panelH(IC.clock, `Slow Movers <em class="dh-n">${slow.length}</em><small class="muted">over 60 days</small>`)}
          ${
            slow.length
              ? `<ul class="dh-list cars">${slow
                  .slice(0, 3)
                  .map(
                    (c) =>
                      `<li data-car="${c.id}"><span class="dh-ci">${IC.car}</span><div><b>${esc(c.plate || '')} · ${esc([c.make, c.model].filter(Boolean).join(' '))}${c.year ? ' ' + c.year : ''}</b><small>${num(c.ask ?? c.ask_price) ? esc(KES(c.ask ?? c.ask_price)) : 'No asking price'}</small></div><div class="r"><span class="pill orange sm">${pl(daysIn(c), 'day')}</span></div></li>`
                  )
                  .join('')}</ul><p class="muted dh-tip">Tip: review the price or move to the front row</p>`
              : `<div class="dh-ok">${IC.checkCircle}<span><b>Nothing is slow</b><small>No car has been in the yard over 60 days.</small></span></div>`
          }
          <a class="dh-more" href="#/report-stock">Stock aging ${IC.chevR}</a></div>
      </div>
      <div class="dh-row2 b">
        <div class="panel">${panelH(IC.trend, 'Recent Activity', isOwner() ? `<a class="vall" href="#/activity">View all ${IC.chevR}</a>` : '')}
          ${acts.length ? `<ul class="dh-act">${acts.map((a) => `<li><i class="${a.cls}">${a.ic}</i><div><b>${a.h}</b><small>${dhWhen(a.t)}${a.s ? ' · ' + esc(a.s) : ''}</small></div></li>`).join('')}</ul>` : '<div class="empty">Nothing yet.</div>'}</div>
        <div class="panel">${panelH(IC.bolt, 'Quick Actions')}
          <div class="dh-qa">${[
            ['#/sales-new', IC.tag, 'New Sale', 'on'],
            ['#/payment-new', IC.cash, 'Record Payment'],
            ['#/sourcing-add', IC.car, 'Add Sourced Vehicle'],
            ['#/inventory-inspect', IC.clipCheck, 'Add Inspection'],
            ['#/customer-add', IC.user, 'Add Customer'],
            ['#/reports', IC.chart, 'Reports'],
          ]
            .map(([h, ic, l, on]) => `<a href="${h}" class="${on || ''}" ${h === '#/inventory-inspect' ? 'data-new' : ''}><i>${ic}</i>${l}</a>`)
            .join('')}</div></div>
      </div></div>`,
    bind: () => {
      $('#dhPer').onchange = (e) => {
        ui.dhPer = e.target.value;
        render();
      };
      $$('[data-chip="late"]').forEach((a) => (a.onclick = () => (ui.slF = { tab: 'owing' })));
      $$('[data-chip="owing"]').forEach((a) => (a.onclick = () => (ui.slF = { tab: 'owing' })));
      $$('.dh-list [data-sale]').forEach((li) => (li.onclick = () => slOpen(+li.dataset.sale)));
      $$('.dh-list [data-car]').forEach((li) => (li.onclick = () => invGo('inventory-vehicle', +li.dataset.car)));
      $$('.dh-list [data-loan]').forEach((li) => (li.onclick = () => (location.hash = '#/loans')));
      if ($('#dhRem')) $('#dhRem').onclick = () => dhReminders(behind);
      if (!window.Chart) return;
      // Sales & Collections: the six months up to this one; this month is drawn lighter ("so far")
      const cur = today.slice(0, 7),
        ms = [];
      for (let i = 5; i >= 0; i--) ms.push(addMonthsP(cur, -i));
      const end = (m) => {
          const d = new Date(+m.slice(0, 4), +m.slice(5, 7), 0);
          return `${m}-${pad(d.getDate())}`;
        },
        sv = ms.map((m) => sum(sales.filter((s) => (s.date || '').startsWith(m)).map((s) => num(s.price)))),
        cv = ms.map((m) => sum(dhCollected(m + '-01', end(m)).map((p) => num(p.amount)))),
        best = sv.indexOf(Math.max(...sv)),
        bestLabel = {
          id: 'dhBest',
          afterDatasetsDraw(ch) {
            if (!(sv[best] > 0)) return;
            const bar = ch.getDatasetMeta(0).data[best];
            if (!bar) return;
            const t = `Best: KES ${dhM(sv[best])}`,
              x = ch.ctx;
            x.save();
            x.font = '600 11px Inter, system-ui, sans-serif';
            const w = x.measureText(t).width + 14,
              y = Math.max(2, bar.y - 26),
              cx = Math.min(ch.chartArea.right - w / 2, Math.max(ch.chartArea.left + w / 2, bar.x + 6));
            x.fillStyle = '#111827';
            x.beginPath();
            x.roundRect ? x.roundRect(cx - w / 2, y, w, 20, 5) : x.rect(cx - w / 2, y, w, 20);
            x.fill();
            x.fillStyle = '#fff';
            x.textAlign = 'center';
            x.textBaseline = 'middle';
            x.fillText(t, cx, y + 10);
            x.restore();
          },
        };
      charts.push(
        new Chart($('#dhSC'), {
          type: 'bar',
          data: {
            labels: ms.map((m, i) => (i === 5 ? [srcMonth(m).slice(0, 3), 'so far'] : srcMonth(m).slice(0, 3))),
            datasets: [
              { label: 'Sales', data: sv, backgroundColor: ms.map((_, i) => (i === 5 ? 'rgba(200,16,46,0.45)' : '#c8102e')), borderRadius: 4, maxBarThickness: 26 },
              { label: 'Collected', data: cv, backgroundColor: ms.map((_, i) => (i === 5 ? 'rgba(30,41,59,0.45)' : '#1e293b')), borderRadius: 4, maxBarThickness: 26 },
            ],
          },
          options: {
            maintainAspectRatio: false,
            layout: { padding: { top: 28 } },
            plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => `${c.dataset.label}: KES ${dhM(c.raw)}` } } },
            scales: { y: { beginAtZero: true, ticks: { callback: (v) => dhM(v) }, grid: { color: '#eef0f3' } }, x: { grid: { display: false } } },
          },
          plugins: [bestLabel],
        })
      );
      charts.push(
        new Chart($('#dhDo'), {
          type: 'doughnut',
          data: {
            labels: DH_STAGE.map((x) => x[1]),
            datasets: [{ data: DH_STAGE.map(([k]) => byStage[k]), backgroundColor: DH_STAGE.map((x) => x[2]), borderWidth: 2, borderColor: '#fff' }],
          },
          options: { cutout: '68%', maintainAspectRatio: false, plugins: { legend: { display: false } } },
        })
      );
    },
  };
}

/** "Send payment reminders": one row per buyer behind, each opening WhatsApp or SMS with the message ready. */
function dhReminders(list) {
  const biz = App.business,
    pay = S().settings.pay_details ? ` Pay via ${S().settings.pay_details}.` : '',
    msg = (s) => {
      const c = car(s.car_id) || {},
        first = String(s.buyer_name || '').split(' ')[0];
      return `Hello ${first}, this is ${biz}. Your payment of ${KES(dhBehind(s))} for ${c.plate || 'your car'} is ${dhDaysLate(s) ? `${pl(dhDaysLate(s), 'day')} late` : 'overdue'}. Kindly pay at your earliest.${pay} Thank you.`;
    },
    e164 = (p) => String(p || '').replace(/\s/g, '').replace(/^\+/, '').replace(/^0/, '254');
  modal(
    `<span class="mh-ic">${IC.mail}</span><span class="mh-t"><b>Send Payment Reminders</b><small>${pl(list.length, 'buyer')} behind on payments</small></span>`,
    `<p class="muted">Each button opens WhatsApp or your phone’s SMS app with the message ready to send.</p>
      <ul class="dh-rl">${list
        .map((s) => {
          const ph = s.buyer_phone || '',
            m = encodeURIComponent(msg(s));
          return `<li><div><b>${esc(s.buyer_name || '')}</b><small>${esc(ph || 'No phone number')} · ${esc(KES(dhBehind(s)))} · ${dhDaysLate(s) ? `${pl(dhDaysLate(s), 'day')} late` : 'overdue'}</small></div>${
            ph
              ? `<a class="btn sm" target="_blank" rel="noopener" href="https://wa.me/${e164(ph)}?text=${m}">${IC.chat} WhatsApp</a><a class="btn sm" href="sms:${esc(ph.replace(/\s/g, ''))}?body=${m}">${IC.mail} SMS</a>`
              : ''
          }</li>`;
        })
        .join('')}</ul>`,
    [{ label: 'Close', cls: 'f-left' }]
  );
}
