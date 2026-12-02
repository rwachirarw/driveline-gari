'use strict';

/* ================= PAYMENTS (Figma, Dec 2026) =================
   Payment Records, Record Payment (a full page) and Payment Details. Every payment belongs to a
   sale; receipts are numbered RCP-0001 from the payment's own number. */

/** Every customer payment, newest first, with its sale. Trade-ins and "before the system"
    balances are not money received, so they are left out. */
function pyAll() {
  return slList()
    .flatMap((s) => s.payments.filter((p) => !['tradein', 'before'].includes(p.method)).map((p) => ({ ...p, s })))
    .sort((a, b) => String(b.created_at || b.date).localeCompare(String(a.created_at || a.date)) || b.id - a.id);
}
const pyFind = (id) => pyAll().find((p) => p.id === +id);
const PY_M = { mpesa: ['M-Pesa', 'g'], bank: ['Bank', 'p'], financier: ['Financer', 'p'], cash: ['Cash', 'o'], cheque: ['Cheque', 'gray'] };
const pyMethod = (m) => `<span class="pym-m ${(PY_M[m] || ['', 'gray'])[1]}"><i></i>${esc((PY_M[m] || [slMethod(m)])[0])}</span>`;
/** Balance before and after a payment, from the sale's payments in order. */
function pyEffect(p) {
  const s = p.s,
    list = s.payments.filter((x) => x.approval !== 'pending').sort((a, b) => String(a.date).localeCompare(String(b.date)) || a.id - b.id),
    before = sum(list.filter((x) => String(x.date) < String(p.date) || (x.date === p.date && x.id < p.id)).map((x) => x.amount)),
    payable = num(s.payable);
  return { payable, paidBefore: before, paidAfter: before + num(p.amount), balBefore: Math.max(0, payable - before), balAfter: Math.max(0, payable - before - num(p.amount)) };
}
function pyOpen(id) {
  ui.pyView = id;
  if (location.hash === '#/payment-view') render();
  else location.hash = '#/payment-view';
}

/* ---------- Payment Records ---------- */
const PY_PER_PAGE = 10;
function viewPayments() {
  const F = ui.pyF || {},
    all = pyAll().filter((p) => p.approval !== 'pending' || true),
    month = S().today.slice(0, 7),
    mon = all.filter((p) => String(p.date).startsWith(month)),
    today = all.filter((p) => p.date === S().today),
    week = new Date(D(S().today).getTime() + 7 * 864e5).toISOString().slice(0, 10),
    dueWeek = slList().filter((s) => num(s.balance) > 0 && s.next_due && s.next_due >= S().today && s.next_due <= week),
    late = slList().filter((s) => s.pay_status === 'overdue'),
    range = F.range || 'month',
    [from, to] = range === 'all' ? ['0000', '9999'] : invRange(range),
    q = (F.q || '').toLowerCase().replace(/\s/g, ''),
    inRange = all.filter((p) => String(p.date) >= from && String(p.date) <= to),
    byM = (m) => inRange.filter((p) => (m === 'bank' ? ['bank', 'financier', 'cheque'].includes(p.method) : p.method === m)),
    list = inRange.filter(
      (p) =>
        (!F.m || F.m === 'all' || (F.m === 'bank' ? ['bank', 'financier', 'cheque'].includes(p.method) : p.method === F.m)) &&
        (!F.type || p.s.type === F.type) &&
        (!q || [p.ref, p.s.ref, p.s.buyer_name, p.s.buyer_phone, p.reference, (car(p.s.car_id) || {}).plate].join(' ').toLowerCase().replace(/\s/g, '').includes(q))
    ),
    pages = Math.max(1, Math.ceil(list.length / PY_PER_PAGE)),
    page = Math.min(ui.pyPage || 1, pages),
    shown = list.slice((page - 1) * PY_PER_PAGE, page * PY_PER_PAGE),
    tileF = (cls, ic, l, v, sub) => `<div class="stile ${cls}"><span class="stile-ic">${ic}</span><div><span>${l}</span><b>${v}<small>${sub}</small></b></div></div>`,
    tab = (k, l, n) => `<button type="button" class="chip ${(F.m || 'all') === k ? 'on' : ''}" data-m="${k}">${l} <i>${n}</i></button>`;
  return {
    title: 'Payment Records',
    icon: IC.wallet,
    sub: 'Every shilling received from customers, how it was paid and who took it.',
    head: `<button type="button" class="btn" id="pyExp">${IC.dl} Export</button><a class="btn red" href="#/payment-new" id="pyNew">${IC.plus} Record Payment</a>`,
    html: `<div class="stiles t4">
        ${tileF('s-green', IC.check, 'Received This Month', 'KES ' + slShort(sum(mon.map((p) => p.amount))), pl(mon.length, 'payment').replace('payments', 'paid').replace('payment', 'paid'))}
        ${tileF('s-red', IC.wallet, 'Received Today', 'KES ' + slShort(sum(today.map((p) => p.amount))), pl(today.length, 'payment'))}
        ${tileF('s-blue', IC.clock, 'Due This Week', 'KES ' + slShort(sum(dueWeek.map((s) => (s.type === 'credit' ? Math.min(num(s.credit_monthly), num(s.balance)) : num(s.balance))))), `${dueWeek.length} due`)}
        ${tileF('s-amber', IC.warn, 'Overdue', 'KES ' + slShort(sum(late.map((s) => num(s.balance)))), `${late.length} late`)}
      </div>
      <form class="panel slfil" id="pyFl">
        <div class="chips">${tab('all', 'All', inRange.length)}${tab('mpesa', 'M-Pesa', byM('mpesa').length)}${tab('bank', 'Bank', byM('bank').length)}${tab('cash', 'Cash', byM('cash').length)}</div>
        <span class="grow"></span>
        <select id="pyType" aria-label="Payment type"><option value="">All payment types</option>${Object.entries(SL_TYPE).map(([k, l]) => `<option value="${k}" ${F.type === k ? 'selected' : ''}>${l} sales</option>`).join('')}</select>
        <label class="selic">${IC.cal}<select id="pyRange" aria-label="Period">${Object.entries(SL_RANGES).map(([k, l]) => `<option value="${k}" ${range === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
        <span class="qbox">${IC.search}<input type="search" id="pyQ" value="${esc(F.q || '')}" placeholder="Search receipt, sale no. or customer…"></span>
      </form>
      <div class="panel">${panelH(IC.wallet, 'Payments Received', '<span class="muted">Newest first</span>')}
        ${
          shown.length
            ? `<div class="tbl-wrap"><table class="tbl slt pyt"><thead><tr><th>Receipt</th><th>Customer</th><th>Sale</th><th>Payment For</th><th>Method</th><th class="r">Amount (KES)</th><th>Received By</th><th class="c">Actions</th></tr></thead><tbody>${shown
                .map((p) => {
                  const c = car(p.s.car_id) || {};
                  return `<tr><td class="nw"><a href="#" class="sref" data-view="${p.id}">${esc(p.ref)}</a><div class="muted">${srcWhen(p.created_at || p.date)}</div></td>
                    <td><span class="slcu">${slAvatar(p.s.buyer_name)}<span><b>${esc(p.s.buyer_name || '—')}</b><small class="muted">${esc(p.s.buyer_phone || '')}</small></span></span></td>
                    <td class="nw"><a href="#" class="sref" data-sale="${p.s.id}">${esc(p.s.ref)}</a><div><b>${esc(c.plate || '')}</b></div></td>
                    <td><b>${esc(slPayLabel(p.s, p))}</b><div class="muted">${p.late_fee ? `Incl. KES ${K(p.late_fee)} late fee` : `${SL_TYPE[p.s.type]} sale`}</div></td>
                    <td>${pyMethod(p.method)}<div class="muted">${esc(p.reference || '—')}</div></td>
                    <td class="r"><b class="g">${K(num(p.amount) + num(p.late_fee))}</b>${p.approval === 'pending' ? '<div class="pill warn sm">Awaiting approval</div>' : ''}</td>
                    <td>${esc(slUser(p.received_by || p.created_by))}<div class="muted">Yard office</div></td>
                    <td class="nw c"><span class="iacts"><button type="button" class="ib" data-view="${p.id}" title="View payment">${IC.eye}</button><button type="button" class="ib" data-rc="${p.id}" title="Receipt">${IC.doc}</button></span></td></tr>`;
                })
                .join('')}</tbody></table></div>`
            : `<div class="empty">${all.length ? 'No payments match these filters.' : 'No payments yet. They appear here when a sale is recorded.'}</div>`
        }
        ${list.length ? pyPager(list.length, page, pages) : ''}
      </div>`,
    bind: () => {
      const set = (k, v) => {
        ui.pyF = { ...(ui.pyF || {}), [k]: v };
        ui.pyPage = 1;
        render();
      };
      $('#pyNew').onclick = () => (ui.pyNew = null);
      $$('[data-m]').forEach((b) => (b.onclick = () => set('m', b.dataset.m)));
      $('#pyType').onchange = (e) => set('type', e.target.value);
      $('#pyRange').onchange = (e) => set('range', e.target.value);
      $('#pyFl').onsubmit = (e) => {
        e.preventDefault();
        set('q', $('#pyQ').value);
      };
      $('#pyQ').onsearch = () => set('q', $('#pyQ').value);
      $$('[data-pg]').forEach(
        (b) =>
          (b.onclick = () => {
            ui.pyPage = +b.dataset.pg;
            render();
          })
      );
      $$('[data-view]').forEach(
        (b) =>
          (b.onclick = (e) => {
            e.preventDefault();
            pyOpen(+b.dataset.view);
          })
      );
      $$('[data-sale]').forEach(
        (b) =>
          (b.onclick = (e) => {
            e.preventDefault();
            slOpen(+b.dataset.sale);
          })
      );
      $$('[data-rc]').forEach((b) => {
        const p = pyFind(b.dataset.rc);
        b.onclick = () => slReceiptModal(p.s, p.id);
      });
      $('#pyExp').onclick = () => {
        const rows = [['Receipt', 'Date', 'Customer', 'Phone', 'Sale', 'Reg. No.', 'Payment For', 'Method', 'Reference', 'Amount', 'Late Fee', 'Received By']].concat(
          list.map((p) => [p.ref, p.date, p.s.buyer_name, p.s.buyer_phone, p.s.ref, (car(p.s.car_id) || {}).plate, slPayLabel(p.s, p), slMethod(p.method), p.reference, p.amount, p.late_fee || '', slUser(p.received_by || p.created_by)])
        );
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([rows.map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\n')], { type: 'text/csv' }));
        a.download = `Payments_${S().today}.csv`;
        a.click();
      };
    },
  };
}
function pyPager(total, page, pages) {
  const nums = [];
  for (let p = 1; p <= pages; p++)
    if (p === 1 || p === pages || Math.abs(p - page) <= 2) nums.push(p);
    else if (nums[nums.length - 1] !== '…') nums.push('…');
  return `<div class="spager"><span>Showing <b>${(page - 1) * PY_PER_PAGE + 1} – ${Math.min(total, page * PY_PER_PAGE)}</b> of <b>${total}</b> payments</span>
    <span class="slkey">${IC.eye} View payment ${IC.doc} Receipt</span><div class="pg">
    <button type="button" data-pg="${page - 1}" ${page === 1 ? 'disabled' : ''} aria-label="Previous page">${IC.chevL}</button>${nums.map((p) => (p === '…' ? '<span>…</span>' : `<button type="button" data-pg="${p}" class="${p === page ? 'on' : ''}">${p}</button>`)).join('')}<button type="button" data-pg="${page + 1}" ${page === pages ? 'disabled' : ''} aria-label="Next page">${IC.chevR}</button></div></div>`;
}

/* ---------- Record Payment (full page) ---------- */
function viewPaymentNew() {
  const f = (ui.pyNew = ui.pyNew || { sale: null, d: { date: S().today, method: 'mpesa', received_by: App.me ? String(App.me.id) : '' } }),
    d = f.d,
    s = f.sale ? slSale(f.sale) : null,
    owing = slList().filter((x) => num(x.balance) > 0),
    c = s ? car(s.car_id) || {} : null,
    ins = s ? slInstallments(s) : [],
    next = ins.find((i) => !i.done),
    late = s && s.pay_status === 'overdue',
    rate = num(S().settings.loan_penalty_rate),
    nextRef = `RCP-${String(Math.max(0, ...pyAll().map((p) => p.id)) + 1).padStart(4, '0')}`,
    forOpts = s
      ? [
          ...ins.filter((i) => !i.done).slice(0, 3).map((i) => [`i${i.n}`, `Installment ${i.n} of ${ins.length} (due ${srcDate(i.due).slice(0, 6)})`, i.amt - i.paid]),
          ...(s.type === 'bank' && num(s.finance_due) > 0 ? [['fin', `${s.bank || 'Financer'} disbursement`, num(s.finance_due)]] : []),
          ['bal', s.type === 'credit' ? 'Clear full balance' : 'Balance payment', num(s.balance)],
          ['part', 'Part payment', ''],
        ]
      : [],
    cur = forOpts.find((o) => o[0] === d.for) || forOpts[0],
    feeSug = late && rate && next ? Math.round((((next.amt - next.paid) * rate) / 100) / 100) * 100 : 0,
    amt = num(slMoney(d.amount ?? (cur && cur[2] ? cur[2] : ''))),
    fee = num(slMoney(d.late_fee ?? feeSug)),
    apply = Math.max(0, amt - fee),
    paidAfter = s ? num(s.paid) + apply : 0,
    balAfter = s ? Math.max(0, num(s.balance) - apply) : 0,
    pctB = s ? slPct(s) : 0,
    pctA = s && s.payable ? Math.min(100, Math.round((paidAfter / s.payable) * 100)) : 0;
  let left = apply,
    nextAfter = null;
  for (const i of ins) {
    const owe = i.amt - i.paid;
    if (owe <= 0.5) continue;
    if (left + 0.5 < owe) {
      nextAfter = i;
      break;
    }
    left -= owe;
  }
  const status = s
    ? (() => {
        const st = s.pay_status === 'overdue' ? ['Overdue', 'orange', IC.warn] : s.type === 'credit' ? ['On Schedule', 'info', IC.clock] : ['Partially Paid', 'info', IC.clock];
        return `<div class="cst"><b>Payment Status</b><span class="pill ${st[1]} big">${st[2]}${st[0]}</span><small>${s.next_due ? `Next due ${srcDate(s.next_due)} · ${late ? pl(slDays(s.next_due, S().today), 'day') + ' late' : pl(slDays(S().today, s.next_due), 'day') + ' left'}` : ''}</small></div>`;
      })()
    : `<div class="cst"><b>Payment Status</b><span class="pill gray big">Not selected</span><small>Pick a sale with a balance</small></div>`;
  const opt = (x) => `${x.buyer_name} · ${x.ref} · ${(car(x.car_id) || {}).plate || ''}`;
  return {
    title: 'Record Payment',
    icon: IC.cash,
    crumbs: [['payments', 'Payment Records']],
    sub: 'Find the sale, enter what was received and give the customer a receipt.',
    head: `<div class="slno"><small>Receipt No.</small><b>${nextRef}</b></div>`,
    html: `<form id="pyF" class="slw" autocomplete="off" novalidate>
      <div class="ipick slpick ${s ? 'has' : 'none'}">
        <div class="pypick"><span class="sfh2"><b>Sale or Customer <i class="req">*</i></b>${s ? '<a href="#" id="pyChange">Change</a>' : ''}</span>
          ${s ? `<div class="pysel">${slAvatar(s.buyer_name)}<b>${esc(s.buyer_name)}</b> · <b class="r">${esc(s.ref)}</b></div><small class="muted">${IC.car} ${esc(c.plate || '')} · ${esc(invName(c))} · ${SL_TYPE[s.type]}${s.type === 'credit' ? ', ' + pl(s.credit_months, 'month') : ''}</small>` : `<span class="qbox">${IC.search}<input id="pySale" list="pySaleL" placeholder="Search customer, sale no. or reg. no…"></span><datalist id="pySaleL">${owing.map((x) => `<option value="${esc(opt(x))}" label="${esc('Balance ' + KES(x.balance))}">`).join('')}</datalist><small class="muted">${pl(owing.length, 'sale')} with a balance</small>`}</div>
        <div class="ipick-i sli"><div><span>Selling Price:</span>${s ? `<b class="tag gr">${esc(KES(s.price))}</b>` : '<b class="nil">—</b>'}</div><div><span>Paid So Far:</span>${s ? `<b class="tag ok">${esc(KES(s.paid))}</b>` : '<b class="nil">—</b>'}</div><div><span>Balance:</span>${s ? `<b class="ref">${esc(KES(s.balance))}</b>` : '<b class="nil">—</b>'}</div></div>
        <div class="ipick-s2">${status}</div></div>
      <div class="slg ${s ? '' : 'off'}">
        <div class="panel rh">${panelH(IC.wallet, 'Payment Details')}<div class="ipb">
          <div class="sg2"><label class="sf"><span>Payment Date <i class="req">*</i></span><input type="date" name="date" value="${esc(d.date)}" max="${S().today}" ${s ? '' : 'disabled'}></label><label class="sf"><span>Received By <i class="req">*</i></span><select name="received_by" ${s ? '' : 'disabled'}>${opts((S().users || []).filter((u) => u.active).map((u) => [String(u.id), u.name]), d.received_by)}</select></label></div>
          <label class="sf"><span>Payment For <i class="req">*</i></span><select name="for" ${s ? '' : 'disabled'}>${forOpts.map(([k, l]) => `<option value="${k}" ${cur && cur[0] === k ? 'selected' : ''}>${esc(l)}</option>`).join('') || '<option>Select a sale first</option>'}</select></label>
          <label class="sf"><span>Amount Received <i class="req">*</i></span><span class="kes"><b>KES</b><input name="amount" inputmode="decimal" value="${amt ? K(amt) : ''}" placeholder="0" ${s ? '' : 'disabled'}></span>${s && cur && cur[2] && Math.abs(apply - cur[2]) < 1 ? `<small class="g">✓ Matches the ${cur[0].startsWith('i') ? 'installment' : 'balance'}${next && next.due > d.date && cur[0].startsWith('i') ? ` · paid ${pl(slDays(d.date, next.due), 'day')} early` : ''}</small>` : ''}</label>
          <div class="sf"><span>Payment Method <i class="req">*</i></span><span class="pymeth">${[...SL_METHODS, ...(s && s.type === 'bank' ? [['financier', 'Financer']] : [])].map(([k, l]) => `<label class="${d.method === k ? 'on' : ''}"><input type="radio" name="method" value="${k}" ${d.method === k ? 'checked' : ''} ${s ? '' : 'disabled'}><i class="${(PY_M[k] || ['', 'gray'])[1]}"></i>${l.replace(' Transfer', '')}</label>`).join('')}</span></div>
          <label class="sf"><span>${d.method === 'mpesa' ? 'M-Pesa Transaction Code' : 'Reference No.'}${d.method === 'cash' ? '' : ' <i class="req">*</i>'}</span><input name="reference" value="${esc(d.reference || '')}" placeholder="${d.method === 'cash' ? 'Optional, e.g. cash book no.' : 'e.g. SL9P4Q7TXB'}" autocapitalize="characters" ${s ? '' : 'disabled'}></label>
          ${s && (s.type === 'credit' || late) ? `<label class="sf"><span>Late Fee (KES)</span><span class="kes"><input name="late_fee" inputmode="decimal" value="${fee ? K(fee) : ''}" placeholder="0"><a href="#" id="pyWaive">Waive</a></span></label>` : ''}
        </div></div>
        <div class="panel rh">${panelH(IC.list, s && s.type === 'credit' ? 'Installment Schedule' : 'Balance')}<div class="ipb">
          ${
            s && s.type === 'credit'
              ? `<div class="sfh2"><b>${s.credit_months} × ${esc(KES(s.credit_monthly))} monthly</b><small class="muted">${ins.filter((i) => i.done).length} of ${ins.length} paid</small></div>
                 <ol class="pysch">${ins.map((i) => `<li class="${i.done ? 'done' : i === next ? 'now' : ''} ${i.late ? 'late' : ''}"><em>${i.n}</em><span>${srcDate(i.due)}</span><b>${esc(KES(i.amt))}</b><small>${i.done ? 'Paid' : i === next ? (i.late ? 'Overdue' : 'Paying now') : i.n === ins.length ? 'Final' : 'Upcoming'}</small></li>`).join('')}</ol>
                 ${late ? `<div class="hint warn">${IC.info} Paying late: a late fee ${rate ? `of ${rate}% a month` : ''} can be added.</div>` : next && next.due >= d.date ? `<div class="hint info">${IC.info} Paying on time: no late fee applies.</div>` : ''}`
              : s
                ? `${slFigRows(s)}${s.next_due ? `<div class="hint ${late ? 'warn' : 'info'}">${IC.info} ${late ? 'The balance was due' : 'The balance is due'} ${srcDate(s.next_due)}.</div>` : ''}`
                : '<div class="empty sm">The schedule shows once a sale is picked.</div>'
          }
        </div></div>
        <div class="panel rh">${panelH(IC.doc, 'Proof & Receipt')}<div class="ipb">
          <div class="sf"><span>Proof of Payment <small class="muted">(Optional)</small></span>${f.file ? `<div class="cudoc on"><i class="ftag">${/\.pdf$/i.test(f.file.name) ? 'PDF' : 'IMG'}</i><div><b>${esc(f.file.name)}</b><small>${srcMB(f.file.size)}</small></div><span class="ok">${IC.check}</span><button type="button" class="ib sm" id="pyRm">${IC.x}</button></div>` : `<button type="button" class="cudoc up" id="pyUp" ${s ? '' : 'disabled'}>${IC.upload}<div><b>Upload M-Pesa message or slip</b><small>JPG, PNG or PDF · max 5 MB</small></div></button>`}<input type="file" id="pyFile" accept="application/pdf,image/jpeg,image/png" hidden></div>
          <label class="sf"><span>Notes <small class="muted">(Optional)</small></span><input name="note" value="${esc(d.note || '')}" placeholder="e.g. Paid early, before travelling" ${s ? '' : 'disabled'}></label>
          <div class="sf"><span>Send Receipt To</span>${s ? `<label class="pychk"><input type="checkbox" name="wa" ${d.wa ? 'checked' : ''}> WhatsApp <small class="muted">${esc(s.buyer_phone || '')}</small></label><label class="pychk"><input type="checkbox" name="sms" ${d.sms ? 'checked' : ''}> SMS <small class="muted">${esc(s.buyer_phone || '')}</small></label><small class="muted">Opens the app with the receipt message after saving.</small>` : '<small class="muted">—</small>'}</div>
          ${
            s
              ? `<div class="pyafter2"><b>After this payment</b><span class="pbar g"><i style="width:${pctA}%"></i></span><em>${pctB}% → ${pctA}% paid</em>
                  <div class="slr"><span>Total paid</span><b class="g">${esc(KES(paidAfter))}</b></div><div class="slr"><span>Balance</span><b>${esc(KES(balAfter))}</b></div>${nextAfter ? `<div class="slr"><span>Next due</span><b>${esc(KES(nextAfter.amt - Math.max(0, nextAfter.paid + Math.max(0, left))))} on ${srcDate(nextAfter.due)}</b></div>` : balAfter <= 0 ? '<div class="slr"><span>Status</span><b class="g">Fully Paid</b></div>' : ''}${fee ? `<div class="slr"><span>Late fee (income)</span><b class="o">${esc(KES(fee))}</b></div>` : ''}</div>`
              : ''
          }
        </div></div>
      </div>
      <div class="err" id="pyErr"></div>
      <div class="src-acts plain"><button type="button" class="btn big" id="pyCancel">${IC.back} Cancel</button><span class="muted req-n"><i class="req">*</i> Required fields</span><span class="grow"></span>
        <button type="button" class="btn big" id="pyPrint" ${s ? '' : 'disabled'}>${IC.print} Save &amp; Print Receipt</button><button type="button" class="btn red big" id="pySave" ${s ? '' : 'disabled'}>${IC.check} Save Payment</button></div></form>`,
    bind: () => {
      const root = $('#pyF'),
        err = (m) => ($('#pyErr').innerHTML = m || ''),
        collect = () =>
          $$('#pyF [name]').forEach((el) => {
            if (el.type === 'radio') {
              if (el.checked) d[el.name] = el.value;
            } else if (el.type === 'checkbox') d[el.name] = el.checked;
            else d[el.name] = el.name === 'reference' ? el.value.trim().toUpperCase() : el.value.trim();
          }),
        again = () => {
          collect();
          const y = window.scrollY;
          render();
          window.scrollTo(0, y);
        };
      root.onsubmit = (e) => e.preventDefault();
      if ($('#pySale'))
        $('#pySale').onchange = (e) => {
          const v = e.target.value.trim().toLowerCase(),
            hit = owing.find((x) => opt(x).toLowerCase() === v || x.ref.toLowerCase() === v || (x.buyer_phone || '').replace(/\s/g, '') === v.replace(/\s/g, ''));
          if (!hit) return;
          f.sale = hit.id;
          delete d.amount;
          delete d.late_fee;
          delete d.for;
          d.method = hit.type === 'bank' && num(hit.finance_due) > 0 ? 'financier' : 'mpesa';
          render();
        };
      if ($('#pyChange'))
        $('#pyChange').onclick = (e) => {
          e.preventDefault();
          ui.pyNew = null;
          render();
        };
      $$('[name="for"]').forEach(
        (el) =>
          (el.onchange = () => {
            collect();
            delete d.amount;
            render();
          })
      );
      $$('[name="method"], [name="date"]').forEach((el) => (el.onchange = again));
      $$('[name="amount"], [name="late_fee"]').forEach((el) => {
        el.onfocus = () => (el.value = slMoney(el.value));
        el.onchange = again;
      });
      if ($('#pyWaive'))
        $('#pyWaive').onclick = (e) => {
          e.preventDefault();
          collect();
          const fee0 = num(slMoney(d.late_fee));
          d.late_fee = '0';
          d.amount = String(Math.max(0, num(slMoney(d.amount)) - fee0));
          render();
        };
      if ($('#pyUp')) $('#pyUp').onclick = () => $('#pyFile').click();
      $('#pyFile').onchange = (e) => {
        const file = e.target.files[0];
        if (!file) return;
        if (file.size > 5 * 1048576) return err('The file is over 5 MB.');
        collect();
        f.file = file;
        render();
      };
      if ($('#pyRm'))
        $('#pyRm').onclick = () => {
          collect();
          f.file = null;
          render();
        };
      $('#pyCancel').onclick = () => {
        ui.pyNew = null;
        location.hash = '#/payments';
      };
      const save = async (btn, print) => {
        collect();
        const a = num(slMoney(d.amount ?? (cur && cur[2]))),
          fe = num(slMoney(d.late_fee ?? feeSug));
        if (!a) return err('Enter the amount received.');
        if (a - fe > num(s.balance) + 0.5) return err(`That is more than the balance of ${esc(KES(s.balance))}.`);
        if (d.method !== 'cash' && !d.reference) return err(d.method === 'mpesa' ? 'Enter the M-Pesa transaction code.' : 'Enter the reference number.');
        btn.disabled = true;
        try {
          const forTxt = (forOpts.find((o) => o[0] === (d.for || (cur && cur[0]))) || ['', 'Payment'])[1].replace(/ \(due .*\)$/, '');
          const r = await API.post('sales.pay', { sale_id: s.id, amount: a - fe, late_fee: fe || '', date: d.date, method: d.method, reference: d.reference, received_by: d.received_by, note: d.note ? `${forTxt} · ${d.note}`.slice(0, 200) : forTxt });
          if (f.file) {
            const fd = new FormData();
            fd.append('id', r.id);
            fd.append('file', f.file);
            try {
              await API.upload('payments.proof', fd);
            } catch (x) {
              toast('Payment saved; the proof did not upload: ' + x.message, true);
            }
          }
          const msg = `${App.business}: receipt ${r.ref}. Received ${KES(a)} from ${s.buyer_name} for ${c.plate} (${s.ref}). Balance ${KES(r.balance)}.${r.next_due ? ' Next due ' + srcDate(r.next_due) + '.' : ''} Thank you.`,
            phone = (s.buyer_phone || '').replace(/\s/g, ''),
            wa = d.wa,
            sms = d.sms;
          ui.pyNew = null;
          await loadState();
          location.hash = '#/payments';
          render();
          const s2 = slSale(s.id);
          if (print) slReceiptModal(s2, r.id);
          else slPaidModal(s2, r, a, fe, late);
          if (wa) window.open(`https://wa.me/${phone.replace(/^0/, '254').replace(/^\+/, '')}?text=${encodeURIComponent(msg)}`, '_blank', 'noopener');
          else if (sms) location.href = `sms:${phone}?body=${encodeURIComponent(msg)}`;
        } catch (x) {
          err(esc(x.message));
          btn.disabled = false;
        }
      };
      if ($('#pySave')) $('#pySave').onclick = (e) => save(e.currentTarget, false);
      if ($('#pyPrint')) $('#pyPrint').onclick = (e) => save(e.currentTarget, true);
    },
  };
}
/** Price, paid and balance rows for a cash or financer sale. */
function slFigRows(s) {
  const row = (a, b, cls = '') => `<div class="slr ${cls}"><span>${a}</span><b>${b}</b></div>`;
  return `${row('Selling price', esc(KES(s.price)))}${row('Paid so far', `<span class="g">${esc(KES(s.paid))}</span>`)}${s.type === 'bank' ? row(`From ${esc(s.bank || 'financer')}`, esc(KES(s.finance_due || 0))) : ''}${row('Balance', `<span class="r">${esc(KES(s.balance))}</span>`, 'big')}`;
}

/* ---------- Payment Details ---------- */
function viewPaymentView() {
  const p = pyFind(ui.pyView);
  if (!p) {
    setTimeout(() => (location.hash = '#/payments'), 0);
    return { title: 'Payment Details', html: '' };
  }
  const s = p.s,
    c = car(s.car_id) || {},
    cu = s.customer_id ? slCust(s.customer_id) : null,
    e = pyEffect(p),
    ins = slInstallments(s),
    fee = num(p.late_fee),
    tot = num(p.amount) + fee,
    pct = (x) => (e.payable ? Math.min(100, Math.round((x / e.payable) * 100)) : 0),
    row = (a, b, cls = '') => `<div class="slr ${cls}"><span>${a}</span><b>${b}</b></div>`,
    kv = (a, b) => (b ? `<div class="slkv"><small>${a}</small><b>${esc(b)}</b></div>` : ''),
    ok = p.approval !== 'pending',
    ph = invPhoto(c, 'front');
  return {
    title: 'Payment Details',
    badge: ` <span class="href">${esc(p.ref)}</span>`,
    icon: IC.wallet,
    crumbs: [['payments', 'Payment Records']],
    crumb: esc(p.ref),
    sub: 'Read-only record of this payment and what it was applied to.',
    head: `<button type="button" class="btn red" id="pvRc">${IC.print} Print Receipt</button>`,
    html: `<div class="ipick has slpick pvh">
        <div class="pvamt"><span>${IC.cash}</span><div><small>Amount Received</small><b>${esc(KES(tot))}</b><em>${srcWhen(p.created_at || p.date)}</em></div></div>
        <div class="ipick-i sli"><div><span>Method:</span><b class="tag ok">${esc(slMethod(p.method))}</b></div><div><span>Reference:</span><b class="tag gr">${esc(p.reference || '—')}</b></div><div><span>Received By:</span><b class="tag gr">${esc(slUser(p.received_by || p.created_by))}</b></div></div>
        <div class="ipick-s2"><div class="cst"><b>Payment Status</b>${ok ? `<span class="pill good big">${IC.check}Confirmed</span><small>Counted in the sale balance</small>` : `<span class="pill warn big">${IC.clock}Awaiting approval</span><small>The owner approves it before it counts</small>`}</div></div>
      </div>
      <div class="slg">
        <div class="panel rh">${panelH(IC.user, 'Paid By')}<div class="ipb">
          <div class="slwho">${slAvatar(s.buyer_name)}<div><b>${esc(s.buyer_name || '—')}</b>${cu ? `<small><a href="#" id="pvCu" class="r">${esc(cu.ref)} · View profile</a></small>` : ''}</div></div>
          ${kv('Phone Number', s.buyer_phone)}${kv('National ID', s.buyer_id_no)}${kv('Paid With', `${slMethod(p.method)}${p.reference ? ' · ' + p.reference : ''}`)}${kv('Physical Address', s.buyer_address || (cu && [cu.address, cu.town].filter(Boolean).join(', ')))}
          <b>Account after this payment</b><div class="cukin">${row('Total paid', `<span class="g">${esc(KES(e.paidAfter))}</span>`)}${row('Balance', `<span class="r">${esc(KES(e.balAfter))}</span>`)}${row('Status', e.balAfter <= 0 ? '<span class="g">Fully Paid</span>' : '<span class="b">Partially Paid</span>')}</div>
        </div></div>
        <div class="panel rh">${panelH(IC.tag, 'Payment Breakdown')}<div class="ipb">
          ${row('Applied to', esc(slPayLabel(s, p)))}${row('Amount applied', esc(KES(p.amount)))}${fee ? row('Late fee', `<span class="o">${esc(KES(fee))}</span>`) : ''}
          <div class="pvtot"><span>Total received</span><b>${esc(KES(tot))}</b></div>
          <b>Effect on the sale balance</b>${row('Balance before', esc(KES(e.balBefore)))}${row('Applied to balance', `<span class="g">− ${esc(KES(p.amount))}</span>`)}${row('Balance after', `<span class="r">${esc(KES(e.balAfter))}</span>`)}
          <span class="pbar two pvbar"><i style="width:${pct(e.paidBefore)}%"></i><i class="g" style="width:${pct(e.paidAfter) - pct(e.paidBefore)}%"></i></span>
          <small class="g"><b>${pct(e.paidBefore)}% → ${pct(e.paidAfter)}% paid</b></small>${fee ? '<small class="muted">Late fee is kept as income, not taken off the price</small>' : ''}
          ${ins.length ? `<b>Installment Schedule</b><ol class="pysch sm">${ins.slice(0, 4).map((i) => `<li class="${i.done ? 'done' : ''}"><em>#${i.n}</em><span>${srcDate(i.due)}</span><b>${esc(KES(i.amt))}</b><small>${i.done ? 'Paid' : ins.find((z) => !z.done) === i ? 'Next' : 'Upcoming'}</small></li>`).join('')}</ol>` : ''}
        </div></div>
        <div class="panel rh">${panelH(IC.wallet, 'Sale & Proof')}<div class="ipb">
          <a href="#" class="cucar" id="pvSale"><span class="cucar-i">${ph ? `<img src="${ph.thumb}" alt="">` : IC.car}</span><span><b>${esc(c.plate || '—')}</b><em>${esc(invName(c))}${c.year ? ' · ' + c.year : ''}</em><u>${esc(s.ref)}</u></span><i class="pill ${s.type === 'cash' ? 'good' : s.type === 'bank' ? 'purple' : 'info'}">${SL_TYPE[s.type]}</i></a>
          <b>Proof of Payment</b>${p.has_proof ? `<div class="dfile"><i class="ftag">${/\.pdf$/i.test(p.proof_name || '') ? 'PDF' : 'IMG'}</i><div><b>${esc(p.proof_name || 'Proof of payment')}</b><span>M-Pesa message or slip</span></div><a class="ib" href="api/?r=payments.file&id=${p.id}" target="_blank" rel="noopener" title="View">${IC.eye}</a><a class="ib" href="api/?r=payments.file&id=${p.id}&download=1" title="Download">${IC.dl}</a></div>` : `<div class="dfile none"><span>No proof uploaded.</span><button type="button" class="btn sm red-o" id="pvUp">${IC.upload} Upload</button><input type="file" id="pvF" accept="application/pdf,image/jpeg,image/png" hidden></div>`}
          <b>Receipt</b><ul class="slsteps"><li class="ok"><i>${IC.check}</i>Receipt ${esc(p.ref)} issued · ${srcWhen(p.created_at || p.date)}</li></ul>
          ${isOwner() ? `<div class="pvrev"><span>Wrong amount or customer?</span><a href="#" id="pvRev">Reverse payment</a></div>` : `<div class="pvrev"><span>Wrong amount or customer?</span><small>Ask the owner to reverse it.</small></div>`}
        </div></div>
      </div>
      <div class="src-acts plain"><button type="button" class="btn big" id="pvBack">${IC.back} Back to Payments</button><span class="grow"></span><small class="muted">Recorded by <b>${esc(slUser(p.created_by))}</b> · ${srcWhen(p.created_at || p.date)}</small></div>`,
    bind: () => {
      $('#pvBack').onclick = () => (location.hash = '#/payments');
      $('#pvRc').onclick = () => slReceiptModal(s, p.id);
      $('#pvSale').onclick = (ev) => {
        ev.preventDefault();
        slOpen(s.id);
      };
      if ($('#pvCu'))
        $('#pvCu').onclick = (ev) => {
          ev.preventDefault();
          custOpen(cu.id);
        };
      if ($('#pvUp')) {
        $('#pvUp').onclick = () => $('#pvF').click();
        $('#pvF').onchange = async (ev) => {
          const fd = new FormData();
          fd.append('id', p.id);
          fd.append('file', ev.target.files[0]);
          try {
            await API.upload('payments.proof', fd);
            await refresh('Proof uploaded');
          } catch (x) {
            toast(x.message, true);
          }
        };
      }
      if ($('#pvRev'))
        $('#pvRev').onclick = (ev) => {
          ev.preventDefault();
          confirmBox(
            'Reverse this payment?',
            `${esc(p.ref)} · ${esc(KES(tot))} from ${esc(s.buyer_name)}. The amount goes back onto the balance of ${esc(s.ref)}. Give the reason.`,
            'Reverse Payment',
            async (why) => {
              await API.post('payments.void', { id: p.id, reason: why });
              await refresh('Payment reversed');
              location.hash = '#/payments';
            },
            true
          );
        };
    },
  };
}
