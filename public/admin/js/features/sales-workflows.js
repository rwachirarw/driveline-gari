function saleWizard(c, r, pre) {
  const st = S().settings,
    paidSoFar = r ? r.paid : 0;
  pre = pre || {};
  const bg = modal(
    `${r ? 'Complete sale' : 'Reserve or sell'} · ${esc(carName(c))}`,
    `
    <div class="form-grid"><label class="field">Buyer's full name<input id="wN" value="${esc(r ? r.buyer_name : pre.name || '')}"></label><label class="field">Buyer's phone<input id="wP" type="tel" value="${esc(r ? r.buyer_phone : pre.phone || '')}" placeholder="07XX XXX XXX"></label>
      <label class="field">National ID no. (for the agreement)<input id="wI" value="${esc(r ? r.buyer_id_no : '')}"></label><label class="field">KRA PIN (for the logbook transfer)<input id="wK" value="${esc(r ? r.buyer_kra : '')}"></label></div>
    <div class="form-grid"><label class="field">Agreed price (KES)<input type="number" id="wPr" value="${r && r.price ? r.price : c.ask || ''}"></label><label class="field">Sold by<select id="wA">${S()
      .users.filter((u) => u.active)
      .map(
        (u) =>
          `<option value="${u.id}" ${u.id === (r ? r.agent_id : App.me.id) ? 'selected' : ''}>${esc(u.name)}</option>`
      )
      .join('')}</select></label>
      ${isMgr() ? `<label class="field">Agent's commission (KES, as agreed)<input type="number" id="wCm" min="0" value="${r && r.commission_amount ? r.commission_amount : ''}" placeholder="Leave blank if none"></label>` : ''}</div>
    <div class="field" style="font-size:12px;font-weight:600;color:var(--muted)">How is the buyer paying?<div class="seg" id="wT">${['cash', 'credit', 'bank'].map((t) => `<button type="button" data-t="${t}" class="${(r ? r.type : 'cash') === t ? 'on' : ''}">${DEAL[t]}</button>`).join('')}</div></div>
    <div id="wCr" class="form-grid" hidden><label class="field">Pay the balance over<select id="wMo">${[1, 2, 3, 4, 5, 6, 8, 10, 12, 18, 24].map((m) => `<option value="${m}" ${m === 3 ? 'selected' : ''}>${pl(m, 'month')}</option>`).join('')}</select></label><label class="field">Interest (% a month, flat)<input type="number" id="wRt" step="0.1" min="0" value="${st.credit_rate}"></label></div>
    <div id="wBank" hidden class="form-grid"><label class="field">Financier (bank / SACCO / asset finance)<input id="wBk" placeholder="e.g. Equity Bank"></label><label class="field">Approval / reference no.<input id="wFr" placeholder="Optional"></label>
      <label class="field">Amount the financier will pay the yard (KES)<input type="number" id="wFa" placeholder="Blank = price less what the buyer pays"></label></div>
    ${
      r
        ? ''
        : `<label class="switch"><input type="checkbox" id="wTi"> The buyer is trading in a car</label>
    <div id="wTiBox" hidden class="form-grid"><label class="field">Trade-in car (make and model)<input id="wTm" placeholder="Toyota Premio"></label><label class="field">Plate<input id="wTp" placeholder="KCB 123A"></label><label class="field">Agreed trade-in value (KES)<input type="number" id="wTv" value="0"></label><label class="field">Body<select id="wTb">${Object.entries(
      BODYNAME
    )
      .map(([v, l]) => `<option value="${v}">${l}</option>`)
      .join('')}</select></label></div>`
    }
    <div class="form-grid"><label class="field">${r ? 'Paying now' : 'Paying now (deposit or full amount)'} (KES)<input type="number" id="wAm" value="${r ? Math.max(0, num(r.price) - paidSoFar) || '' : ''}"></label><label class="field">Paid by<select id="wM">${methodOpts()}</select></label>
      <label class="field">M-Pesa code / reference<input id="wRef" placeholder="e.g. TJK4XXXXXX"></label><label class="field">Date<input type="date" id="wD" value="${S().today}" max="${S().today}"></label></div>
    <div class="hint" id="wSum"></div>`,
    [
      { label: 'Cancel' },
      ...(r ? [] : [{ label: 'Reserve with deposit', fn: (bg) => finish(bg, true) }]),
      { label: r ? 'Complete sale' : 'Record sale', cls: 'primary', fn: (bg) => finish(bg, false) },
    ],
    true
  );
  let type = r ? r.type : 'cash';
  const price = () => num(fv(bg, 'wPr')),
    tiv = () => (fv(bg, 'wTi') ? num(fv(bg, 'wTv')) : 0);
  const upd = () => {
    $('#wCr', bg).hidden = type !== 'credit';
    $('#wBank', bg).hidden = type !== 'bank';
    const p = price(),
      ti = tiv(),
      now = num(fv(bg, 'wAm')),
      up = paidSoFar + now + ti,
      lines = [];
    if (isMgr() && c.buy != null)
      lines.push(
        `Profit at ${KES(p)}: <b class="${p - carCost(c) < 0 ? 'down' : 'up'}">${KES(p - carCost(c))}</b>`
      );
    if (c.floor && p < c.floor)
      lines.push(
        `<span class="down">Below the lowest price (${KES(c.floor)})${isMgr() ? '' : ' — the owner or a manager must record it'}</span>`
      );
    if (ti) lines.push(`Trade-in counts as ${KES(ti)} paid`);
    if (type === 'credit') {
      const amt = Math.max(0, p - up),
        m = num(fv(bg, 'wMo')),
        t = creditTerms(amt, m, num(fv(bg, 'wRt'))),
        minDep = round100((p * st.min_deposit) / 100);
      lines.push(
        `Deposit ${KES(up)}${up < minDep ? ` <span class="down">(minimum ${st.min_deposit}% is ${KES(minDep)})</span>` : ''} · balance on credit <b>${KES(amt)}</b>${t.interest ? ` + interest ${KES(t.interest)}` : ''} → <b>${pl(m, 'instalment')} of ${KES(t.monthly)}</b>. The logbook is held until fully paid.`
      );
    } else if (type === 'cash')
      lines.push(
        `Paid ${r ? 'so far ' + KES(paidSoFar) + ' + ' : ''}now ${KES(now + ti)} of ${KES(p)}${up < p ? ` · <b>${KES(p - up)}</b> short — use "Reserve with deposit" for a part payment, or Credit` : ''}`
      );
    else
      lines.push(
        `The buyer pays ${KES(now + ti)} now; the financier pays the yard <b>${KES(num(fv(bg, 'wFa')) || Math.max(0, p - up))}</b>. Record it under <b>Financiers</b> when it arrives. The logbook is released after full payment.`
      );
    if (fv(bg, 'wM') === 'mpesa' && now > 250000)
      lines.push(
        '<span class="down">M-Pesa allows up to KES 250,000 per transaction — record two payments or use a bank transfer.</span>'
      );
    $('#wSum', bg).innerHTML = lines.join('<br>');
  };
  $$('#wT button', bg).forEach(
    (x) =>
      (x.onclick = () => {
        type = x.dataset.t;
        $$('#wT button', bg).forEach((y) => y.classList.toggle('on', y === x));
        upd();
      })
  );
  if ($('#wTi', bg))
    $('#wTi', bg).onchange = (e) => {
      $('#wTiBox', bg).hidden = !e.target.checked;
      upd();
    };
  $$('input,select', bg).forEach((i) => i.addEventListener('input', upd));
  upd();
  async function finish(bg, reserve) {
    const body = {
      car_id: c.id,
      reserve,
      buyer_name: fv(bg, 'wN'),
      buyer_phone: fv(bg, 'wP'),
      buyer_id_no: fv(bg, 'wI'),
      buyer_kra: fv(bg, 'wK'),
      price: fv(bg, 'wPr'),
      agent_id: fv(bg, 'wA'),
      type,
      months: fv(bg, 'wMo'),
      rate: fv(bg, 'wRt'),
      bank: fv(bg, 'wBk'),
      finance_ref: fv(bg, 'wFr'),
      finance_amount: fv(bg, 'wFa'),
      enquiry_id: pre.enquiry_id || null,
      commission: fv(bg, 'wCm'),
      amount: fv(bg, 'wAm'),
      method: fv(bg, 'wM'),
      reference: fv(bg, 'wRef'),
      date: fv(bg, 'wD'),
    };
    if (fv(bg, 'wTi'))
      body.trade_in = {
        model: fv(bg, 'wTm'),
        plate: fv(bg, 'wTp'),
        value: fv(bg, 'wTv'),
        body: fv(bg, 'wTb'),
      };
    const res = await API.post('sales.create', body);
    await refresh(
      sentMsg(
        res,
        reserve
          ? `${esc(carName(c))} reserved for ${esc(body.buyer_name)}`
          : `Sold to ${esc(body.buyer_name)}`
      )
    );
    if (!reserve) setTimeout(() => agreementModal(sale(res.sale_id)), 300);
  }
}
function payModal(s) {
  const c = car(s.car_id),
    next = s.sched && s.sched.next;
  modal(
    `Record a payment · ${esc(s.buyer_name || '')}`,
    `<div class="muted">${esc(carName(c))} ${esc(c.plate || '')} · balance ${s.balance_known === false ? 'unconfirmed' : KES(s.balance)}${s.sched && s.sched.arrears ? ` · <span class="down">behind by ${KES(s.sched.arrears)}</span>` : ''}${next ? ` · next due ${fmtD(next)}` : ''}</div>
    <div class="form-grid"><label class="field">Amount (KES)<input type="number" id="pA" value="${s.credit_monthly && s.balance ? Math.min(s.credit_monthly, s.balance) : s.balance || ''}"></label><label class="field">Paid by<select id="pM">${methodOpts()}</select></label>
      <label class="field">M-Pesa code / reference<input id="pR"></label><label class="field">Date<input type="date" id="pD" value="${S().today}" max="${S().today}"></label></div>`,
    [
      { label: 'Cancel' },
      {
        label: 'Record payment',
        cls: 'mpesa',
        fn: async (bg) => {
          const r = await API.post('sales.pay', {
            sale_id: s.id,
            amount: fv(bg, 'pA'),
            method: fv(bg, 'pM'),
            reference: fv(bg, 'pR'),
            date: fv(bg, 'pD'),
          });
          await refresh(
            sentMsg(r, `Payment recorded${r.balance != null ? ` · balance ${KES(r.balance)}` : ''}`)
          );
        },
      },
    ]
  );
}
function payTable(list, kind) {
  return list.length
    ? `<table class="tbl pays"><thead><tr><th>Date</th><th>How</th><th>Reference</th><th>Note</th><th class="r">Amount</th>${isOwner() ? '<th></th>' : ''}</tr></thead><tbody>${list.map((p) => `<tr><td class="nw">${fmtD(p.date)}</td><td>${esc(METHOD()[p.method] || p.method)}</td><td class="muted">${esc(p.reference || '')}</td><td class="muted">${esc(p.note || '')}</td><td class="r num">${K(p.amount)} ${p.approval === 'pending' ? apprPill('pending') : ''}</td>${isOwner() ? `<td><button class="btn sm danger" data-vp="${p.id}" title="Cancel this payment">×</button></td>` : ''}</tr>`).join('')}</tbody></table>`
    : '<div class="muted">No payments yet.</div>';
}
function bindVoid(bg, after) {
  $$('[data-vp]', bg).forEach(
    (b) =>
      (b.onclick = () =>
        confirmBox(
          'Cancel this payment?',
          'The payment stays in the records as cancelled and is taken off the balance.',
          'Cancel payment',
          async (why) => {
            await API.post('payments.void', { id: +b.dataset.vp, reason: why });
            bg._close();
            await refresh('Payment cancelled');
            after();
          },
          true
        ))
  );
}
function saleModal(s) {
  const c = car(s.car_id),
    sc = s.sched,
    ag = user(s.agent_id);
  const body = `<div class="row" style="gap:14px;align-items:flex-start;flex-wrap:wrap"><div style="width:140px;border-radius:8px;overflow:hidden;background:#EEF3F8">${c.photos[0] ? `<img src="${esc(c.photos[0].thumb)}" style="width:100%;display:block" alt="">` : carSVG(c)}</div>
      <div style="flex:1;min-width:200px"><b style="font-size:15px">${esc(carName(c))}</b> ${plateHTML(c)}<div class="muted" style="font-size:13px">${s.reserved ? 'Reserved' : 'Sold'} ${s.date ? fmtD(s.date) : ''} · ${DEAL[s.type]}${ag ? ' · by ' + esc(ag.name) : ''}${s.legacy ? ' · from the old sheet' : ''}</div>
      <div style="margin-top:4px">${esc(s.buyer_name || 'Buyer not recorded')}${s.buyer_phone ? ` · <a href="tel:${esc(s.buyer_phone)}">${esc(s.buyer_phone)}</a>` : ''}${s.buyer_phone2 ? ` · ${esc(s.buyer_phone2)}` : ''}</div></div></div>
    <div class="kv"><div><span>Price</span><b class="num">${s.price != null ? K(s.price) : '—'}</b></div><div><span>${s.type === 'credit' ? 'Owed incl. interest' : 'To pay'}</span><b class="num">${s.payable != null ? K(s.payable) : '—'}</b></div><div><span>Paid</span><b class="num">${K(s.paid)}</b></div>
      <div><span>Balance</span>${s.balance_known === false ? unc : `<b class="num ${num(s.balance) > 0 ? 'down' : 'up'}">${s.balance != null ? K(s.balance) : '—'}</b>`}</div>
      ${sc ? `<div><span>Instalment</span><b class="num">${s.credit_monthly ? K(s.credit_monthly) + ' × ' + s.credit_months : '—'}</b></div><div><span>${sc.arrears ? 'Behind by' : 'Next due'}</span><b class="num ${sc.arrears ? 'down' : ''}">${sc.arrears ? K(sc.arrears) : sc.next ? fmtD(sc.next) : sc.done ? 'Paid up' : '—'}</b></div>` : ''}</div>
    ${s.type === 'bank' && !s.reserved ? `<div class="comm"><span class="muted">Financier:</span> <b>${esc(s.bank || '—')}</b>${s.finance_ref ? ` <span class="muted">· ref ${esc(s.finance_ref)}</span>` : ''} · expected <b>${s.finance_amount != null ? KES(s.finance_amount) : '—'}</b> · received <b>${KES(s.finance_received)}</b>${s.finance_due > 0 ? ` · <span class="down">still due ${KES(s.finance_due)}</span>` : ''}</div>` : ''}
    ${s.reserved && s.hold_until ? `<div class="hint ${s.hold_until < S().today ? 'warn' : ''}">Reserved until ${fmtD(s.hold_until)}${s.hold_until < S().today ? ' — the hold has expired' : ''}.</div>` : ''}
    ${s.balance_known === false ? '<div class="hint warn">The balance was blank on the old Loan Details sheet. Use <b>Edit</b> to set the balance the buyer owes today.</div>' : ''}
    ${s.approval === 'pending' ? `<div class="hint warn">This ${s.reserved ? 'reservation' : 'sale'} is waiting for the owner's approval. Its payments don't count yet, and the logbook can't be released.</div>` : ''}
    ${s.pending ? `<div class="hint warn">${KES(s.pending)} in payments is waiting for the owner's approval.</div>` : ''}
    <div><div class="card-h" style="margin-bottom:6px"><h3>Payments</h3></div>${payTable(s.payments)}</div>
    ${
      s.commission_status && s.commission_status !== 'hidden' && (s.commission_amount || isMgr())
        ? `<div class="comm"><span class="muted">Commission${ag ? ' · ' + esc(ag.name) : ''}:</span> <b>${s.commission_amount ? KES(s.commission_amount) : 'not set'}</b> ${commPill(s)}${s.commission_paid != null ? ` <span class="muted">· paid ${KES(s.commission_paid)} on ${fmtD(s.commission_paid_date)}</span>` : ''}
      ${isMgr() && s.commission_paid == null ? '<button class="btn sm" id="cmSet">Set commission</button>' : ''}${isMgr() && s.commission_status === 'payable' ? ' <button class="btn sm mpesa" id="cmPay">Pay commission</button>' : ''}</div>`
        : ''
    }
    <div class="row" style="flex-wrap:wrap;font-size:13px"><span class="muted">Logbook:</span> <b>${LB[s.logbook]}</b></div>
    ${s.notes ? `<div class="muted" style="font-size:12px">${esc(s.notes)}</div>` : ''}`;
  const acts = [{ label: 'Close' }];
  if (isOwner())
    acts.push({
      label: 'Cancel sale',
      cls: 'danger',
      fn: () =>
        confirmBox(
          'Cancel this sale?',
          `The car goes back to stock and all payments on this sale are marked cancelled.`,
          'Cancel sale',
          async (why) => {
            await API.post('sales.void', { id: s.id, reason: why });
            await refresh('Sale cancelled');
          },
          true
        ),
    });
  if (isMgr()) acts.push({ label: 'Edit', fn: () => saleEdit(s) });
  if (!s.reserved) acts.push({ label: `${IC.doc} Agreement`, fn: () => agreementModal(s) });
  if (s.reserved) acts.push({ label: 'Complete sale', cls: 'primary', fn: () => saleWizard(c, s) });
  else if (s.balance_known === false || num(s.balance) > 0 || s.payable == null)
    acts.push({ label: 'Record payment', cls: 'mpesa', fn: () => payModal(s) });
  const bg = modal(`Sale · ${esc(s.buyer_name || carName(c))}`, body, acts, true);
  if ($('#cmSet', bg)) $('#cmSet', bg).onclick = () => commissionSet(s, bg);
  if ($('#cmPay', bg)) $('#cmPay', bg).onclick = () => commissionPay(s, bg);
  bindVoid(bg, () => saleModal(sale(s.id)));
}
function saleEdit(s) {
  const cr = s.type === 'credit';
  modal(
    'Edit sale',
    `<div class="form-grid"><label class="field">Buyer's name<input id="eN" value="${esc(s.buyer_name)}"></label><label class="field">Phone<input id="eP" value="${esc(s.buyer_phone)}"></label>
      <label class="field">Second phone<input id="eP2" value="${esc(s.buyer_phone2)}"></label><label class="field">National ID no.<input id="eI" value="${esc(s.buyer_id_no)}"></label>
      <label class="field">KRA PIN<input id="eK" value="${esc(s.buyer_kra)}"></label><label class="field">Sale date<input type="date" id="eD" value="${esc(s.date)}"></label>
      <label class="field">Price (KES)<input type="number" id="ePr" value="${esc(s.price)}" placeholder="${s.legacy ? 'not on the old sheet' : ''}"></label><div></div>
      ${
        cr
          ? `<label class="field">Amount on credit (KES)<input type="number" id="eCa" value="${esc(s.credit_amount)}"></label><label class="field">Months<input type="number" id="eMo" value="${esc(s.credit_months)}"></label>
      <label class="field">Interest (% a month)<input type="number" step="0.1" id="eRt" value="${esc(s.credit_rate)}"></label><label class="field">Instalments counted from<input type="date" id="eSt" value="${esc(s.credit_start)}"></label>`
          : ''
      }
      ${s.legacy && cr ? `<label class="field" style="grid-column:1/-1">Balance the buyer owes today (KES)<input type="number" id="eBl" value="${s.balance_known ? esc(s.balance) : ''}" placeholder="from your records"></label>` : ''}</div>
    <label class="field">Notes<textarea id="eNo">${esc(s.notes)}</textarea></label>
    ${s.legacy && cr ? '<div class="muted" style="font-size:12px">For sales from the old sheet, setting the balance records the difference as "paid before the system". New payments are kept.</div>' : ''}`,
    [
      { label: 'Cancel' },
      {
        label: 'Save',
        cls: 'primary',
        fn: async (bg) => {
          await API.post('sales.edit', {
            id: s.id,
            buyer_name: fv(bg, 'eN'),
            buyer_phone: fv(bg, 'eP'),
            buyer_phone2: fv(bg, 'eP2'),
            buyer_id_no: fv(bg, 'eI'),
            buyer_kra: fv(bg, 'eK'),
            date: fv(bg, 'eD'),
            price: fv(bg, 'ePr'),
            credit_amount: fv(bg, 'eCa'),
            months: fv(bg, 'eMo'),
            rate: fv(bg, 'eRt'),
            credit_start: fv(bg, 'eSt'),
            balance: fv(bg, 'eBl'),
            notes: fv(bg, 'eNo'),
          });
          await refresh('Sale saved');
          saleModal(sale(s.id));
        },
      },
    ],
    true
  );
}
/* Sale agreement, laid out as the Driveline Motors Eldoret printed form (two A4 pages). */
const AGR_CONDITIONS = [
  "The aforesaid motor vehicle is sold on the basis 'AS IT IS' and the seller does not give any guarantee whatsoever to the buyer.",
  'The buyer has inspected the motor vehicle and purchased the same with full knowledge of its actual state and condition and shall take the said motor vehicle as it stands at the date of having been satisfied.',
  'A penalty of KSh 20,000 or 25% which is higher will be applicable for any deposit to be refunded, and an additional penalty of KSh 1,000 will be charged daily upon default of payment. The seller reserves the right to repossess the aforesaid motor vehicle.',
  'The transfer of ownership will be effective from the date of release of the said motor vehicle to the buyer.',
  "The log book will be registered as the purchaser's particulars before issuing a certificate of transfer.",
];
function agreementTerms(s) {
  if (s.type === 'cash') return 'Cash in full on signing this agreement.';
  if (s.type === 'bank')
    return `Deposit paid now; the balance of ${KES(s.balance)} is financed by ${s.bank || 'the bank'}${s.finance_amount ? ' (KSh ' + K(s.finance_amount) + ' from the financier)' : ''}.`;
  return `${s.credit_months} monthly instalments of ${KES(s.credit_monthly)}, the first due on ${s.sched && s.sched.dues.length ? fmtD(s.sched.dues[0]) : '__________'}. The logbook stays with the seller until the last instalment is paid.`;
}
function agreementModal(s) {
  // a sale made since 15 Dec 2026 keeps the agreement generated on New Sale: show that one
  if (s.agreement_gen && typeof agrModal === 'function') return agrModal(s.agreement_gen, { from: 'sale', sub: s.ref || '' });
  const c = car(s.car_id),
    st = S().settings,
    ins = c.inspection || {},
    third = c.ownership && c.ownership !== 'yard',
    price = s.price,
    paid = num(s.paid),
    bal = s.balance != null ? num(s.balance) : price != null ? Math.max(0, price - paid) : null,
    line = (v) => (v == null || v === '' ? '' : esc(v)),
    row = (label, v, cls = '') =>
      `<div class="sa-r ${cls}"><span>${label}</span><b>${v == null || v === '' ? '' : v}</b></div>`,
    sellerName = third ? c.owner_name || c.seller_name || '' : st.business_name,
    sellerTel = third ? c.seller_phone : st.phone,
    sellerId = third ? c.owner_id_no || '' : '',
    html = `<div class="doc sa">
    <div class="sa-head"><div class="sa-logo"><b>${esc(st.business_name || '')}</b>${st.location ? `<span>${esc(st.location)}</span>` : ''}</div>
      <div class="sa-title">SALES AGREEMENT</div>
      <div class="sa-meta"><span>TEL: ${esc(st.phone || '')}</span><span>Date: <b>${fmtD(s.date)}</b></span><span>No. ${s.id}</span></div></div>
    <div class="sa-two">
      <div class="sa-box"><h4>SELLER</h4>
        ${row('Name:', line(sellerName))}${row('P.O. Box:', '')}${row('Tel:', line(sellerTel))}${row('ID Card No.:', line(sellerId))}</div>
      <div class="sa-box"><h4>BUYER</h4>
        ${row('Name:', line(s.buyer_name))}${row('P.O. Box:', '')}${row('Tel:', line(s.buyer_phone))}${row('ID Card No.:', line(s.buyer_id_no))}</div>
    </div>
    <h4 class="sa-h">VEHICLE DETAILS</h4>
    <div class="sa-box">
      ${row('Make of vehicle:', line(carName(c)))}${row('Registration No.:', line(c.plate))}${row('Engine No.:', line(c.engine_no))}
      ${row('Chassis No.:', line(c.chassis))}${row('Log Book No.:', line(c.logbook_no))}${row('Colour:', line(c.color))}
      ${row('Spare tyres, jack, wheel spanner:', line(`Spare wheel: ${ins.spare_wheel || '—'} · Wheel spanner: ${ins.wheel_spanner || '—'} · Jack: __________`))}
    </div>
    <h4 class="sa-h">THIS AGREEMENT STATES AS FOLLOWS:</h4>
    <div class="sa-box">
      ${row('Agreed price (words):', price != null ? esc(amountWords(price)) : '', 'sm')}${row('Agreed price (KSh):', price != null ? K(price) : '')}
      ${row('Deposit (words):', paid ? esc(amountWords(paid)) : '', 'sm')}${row('Deposit (KSh):', paid ? K(paid) : '')}
      ${row('Balance (words):', bal ? esc(amountWords(bal)) : '', 'sm')}${row('Balance (KSh):', bal != null ? K(bal) : '')}
      ${row('To be paid as follows:', esc(agreementTerms(s)), 'sm')}
      ${row('Remarks:', line(s.remarks || (s.trade_in_car ? `Trade-in: ${carName(car(s.trade_in_car))} ${car(s.trade_in_car).plate || ''}, valued at KSh ${K(s.trade_in_value)}` : '')), 'sm')}
    </div>
    <div class="sa-p2"><h4 class="sa-h">SPECIAL CONDITIONS</h4>
    <ol class="sa-cond">${AGR_CONDITIONS.map((x) => `<li>${esc(x)}</li>`).join('')}</ol>
    <div class="sa-sig">
      <div><h4>BUYER</h4>${['Name:', 'Signature:', 'Date:', 'Witness name:', 'ID Card No.:', 'Tel:', 'Signature:'].map((l) => `<p><span>${l}</span></p>`).join('')}</div>
      <div><h4>SELLER</h4>${['Name:', 'Signature:', 'Date:', 'Witness name:', 'ID Card No.:', 'Tel:', 'Signature:'].map((l) => `<p><span>${l}</span></p>`).join('')}</div>
    </div>
    <div class="sa-stamp">Signature or fingerprint on stamp</div></div>
  </div>`;
  modal(
    `Sales agreement · no. ${s.id}`,
    html,
    [
      { label: 'Close' },
      {
        label: `${IC.print} Print`,
        cls: 'primary',
        fn: () => {
          printHTML(html);
          return false;
        },
      },
    ],
    true
  );
}

/* ================= VIEWS ================= */
function kpi(l, v, d, hero) {
  return `<div class="card kpi ${hero ? 'hero' : ''}"><span class="l">${l}</span><span class="v num">${v}</span><span class="d">${d || ''}</span></div>`;
}
const collectedIn = (m) =>
  [...S().sales.flatMap((s) => s.payments), ...(S().loans || []).flatMap((l) => l.payments)].filter(
    (p) =>
      p.approval !== 'pending' && !['before', 'tradein'].includes(p.method) && p.date.startsWith(m)
  );
('use strict');
