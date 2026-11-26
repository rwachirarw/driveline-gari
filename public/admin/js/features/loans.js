/* ---------- logbook loans ---------- */
function viewLoans() {
  const L = S().loans || [],
    tabs = {
      active: L.filter((l) => l.status === 'active'),
      cleared: L.filter((l) => l.status === 'cleared'),
      written_off: L.filter((l) => l.status === 'written_off'),
    };
  const list = tabs[ui.loanTab].slice().sort((a, b) => b.overdue_days - a.overdue_days),
    known = tabs.active.filter((l) => l.balance_known);
  return {
    title: 'Logbook loans',
    sub: `${pl(tabs.active.length, 'active loan')} · ${KES(sum(known.map((l) => l.balance)))} owed${tabs.active.length - known.length ? ` + ${tabs.active.length - known.length} unconfirmed` : ''}`,
    tools: `<div class="seg">${[
      ['active', 'Active'],
      ['cleared', 'Cleared'],
      ['written_off', 'Written off'],
    ]
      .map(
        ([k, l]) =>
          `<button data-lt="${k}" class="${ui.loanTab === k ? 'on' : ''}">${l} (${tabs[k].length})</button>`
      )
      .join('')}</div><button class="btn primary" id="addLoan">${IC.plus} New loan</button>`,
    html: `<div class="card"><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Date</th><th>Borrower</th><th>Security</th><th class="r">Lent</th><th class="r">Interest</th><th class="r">Paid</th><th class="r">Balance</th><th>Due</th></tr></thead><tbody>
      ${
        list
          .map(
            (
              l
            ) => `<tr class="click" data-loan="${l.id}"><td class="nw muted">${fmtD(l.date)}</td><td><b>${esc(l.borrower)}</b> ${apprPill(l.approval)}<div class="muted" style="font-size:12px">${esc(l.phone || '')}</div></td><td>${esc(l.vehicle || '')} ${l.plate ? `<span class="plate">${esc(l.plate)}</span>` : ''}<div class="muted" style="font-size:11.5px">${l.security === 'vehicle' ? 'Vehicle held' : 'Logbook held'}</div></td>
        <td class="r num">${K(l.amount)}</td><td class="r num">${l.interest ? K(l.interest) : '—'}</td><td class="r num">${K(l.paid)}</td><td class="r">${balTxt(l.balance, l.balance_known)}</td>
        <td class="nw">${l.overdue ? `<span class="pill bad">${l.sched ? 'behind ' + K(l.sched.arrears) : fmtDs(l.due_date)} · ${l.overdue_days}d late</span>` : l.sched && l.sched.next ? `next ${fmtDs(l.sched.next)} · ${K(l.sched.monthly)}` : l.due_date ? fmtDs(l.due_date) : '<span class="muted">not set</span>'}${l.status === 'cleared' ? (l.released_at ? ' <span class="pill gray">Released</span>' : l.logbook_held ? ' <span class="pill warn">To release</span>' : '') : ''}</td></tr>`
          )
          .join('') || '<tr><td colspan="8" class="empty">No loans here.</td></tr>'
      }</tbody></table></div></div>`,
    bind() {
      $$('[data-lt]').forEach(
        (b) =>
          (b.onclick = () => {
            ui.loanTab = b.dataset.lt;
            render();
          })
      );
      $('#addLoan').onclick = () => loanForm();
    },
  };
}
function loanModal(l) {
  const body = `<div><b style="font-size:15px">${esc(l.borrower)}</b>${l.phone ? ` · <a href="tel:${esc(l.phone)}">${esc(l.phone)}</a>` : ''}${l.phone2 ? ` · ${esc(l.phone2)}` : ''}<div class="muted" style="font-size:13px">${l.security === 'vehicle' ? 'Vehicle held' : 'Logbook'} of ${esc(l.vehicle || '—')} ${esc(l.plate || '')} · lent ${fmtD(l.date)}${l.months ? ` for ${pl(l.months, 'month')}` : ''} · ${l.repay === 'monthly' ? 'monthly repayments' : 'repaid in one go'}${l.released_at ? ` · released to ${esc(l.released_to || '')} on ${fmtD(l.released_at)}` : l.logbook_held ? ` · ${l.security === 'vehicle' ? 'vehicle' : 'logbook'} with us` : ''}</div></div>
    <div class="kv"><div><span>Lent</span><b class="num">${K(l.amount)}</b></div><div><span>Interest</span><b class="num">${K(l.interest)}${l.rate ? ` <small class="muted">(${l.rate}%/month)</small>` : ''}</b></div><div><span>To repay</span><b class="num">${K(l.payable)}</b></div>
      <div><span>Paid</span><b class="num">${K(l.paid)}</b></div><div><span>Balance</span>${l.balance_known ? `<b class="num ${l.balance > 0 ? 'down' : 'up'}">${K(l.balance)}</b>` : unc}</div><div><span>${l.sched ? (l.overdue ? 'Behind by' : 'Next due') : 'Due'}</span><b class="${l.overdue ? 'down' : ''}">${l.sched ? (l.overdue ? K(l.sched.arrears) + ` · ${l.overdue_days}d` : l.sched.next ? fmtD(l.sched.next) + ' · ' + K(l.sched.monthly) : 'Paid up') : l.due_date ? fmtD(l.due_date) + (l.overdue ? ` · ${l.overdue_days}d late` : '') : 'not set'}</b></div></div>
    ${(l.charges || []).length ? `<div><div class="card-h" style="margin-bottom:6px"><h3>Penalties &amp; charges</h3></div><table class="tbl pays"><tbody>${l.charges.map((x) => `<tr><td class="nw">${fmtD(x.date)}</td><td>${x.kind === 'penalty' ? 'Late penalty' : 'Charge'}</td><td class="muted">${esc(x.note || '')}</td><td class="r num">${K(x.amount)} ${apprPill(x.approval)}</td></tr>`).join('')}</tbody></table></div>` : ''}
    ${l.penalty_suggested > 0 && l.status === 'active' ? `<div class="hint warn">Late by ${l.overdue_days} days. At ${S().settings.loan_penalty_rate}% a month (after ${S().settings.loan_grace_days} grace days), the penalty would be <b>${KES(l.penalty_suggested)}</b>. <a href="#" id="lnPen">Charge it</a></div>` : ''}
    ${l.approval === 'pending' ? `<div class="hint warn">This loan is waiting for the owner's approval. Repayments can be recorded after it is approved.</div>` : ''}${l.pending ? `<div class="hint warn">${KES(l.pending)} in repayments is waiting for the owner's approval.</div>` : ''}
    ${!l.balance_known ? '<div class="hint warn">The balance was blank on the old Loan Details sheet. Use <b>Edit</b> to set what is owed today, and the interest agreed.</div>' : ''}
    <div><div class="card-h" style="margin-bottom:6px"><h3>Repayments</h3></div>${payTable(l.payments)}</div>${l.notes ? `<div class="muted" style="font-size:12px">${esc(l.notes)}</div>` : ''}`;
  const acts = [{ label: 'Close' }, { label: 'Edit', fn: () => loanForm(l) }];
  if (isOwner())
    acts.push(
      l.status === 'active'
        ? {
            label: 'Write off',
            cls: 'danger',
            fn: () =>
              confirmBox(
                'Write off this loan?',
                'It moves to Written off. You can reopen it later.',
                'Write off',
                async (why) => {
                  await API.post('loans.close', { id: l.id, to: 'written_off', reason: why });
                  await refresh('Loan written off');
                },
                true
              ),
          }
        : {
            label: 'Reopen',
            fn: async () => {
              await API.post('loans.close', { id: l.id, to: 'active' });
              await refresh('Loan reopened');
            },
          }
    );
  if (isOwner() && l.status === 'active' && l.balance_known && l.balance <= 0)
    acts.push({
      label: 'Mark cleared',
      cls: 'good',
      fn: async () => {
        await API.post('loans.close', { id: l.id, to: 'cleared' });
        await refresh('Loan cleared');
      },
    });
  if (l.status === 'active' && l.approval !== 'pending')
    acts.push({
      label: 'Record repayment',
      cls: 'mpesa',
      fn: () =>
        modal(
          `Repayment · ${esc(l.borrower)}`,
          `<div class="form-grid"><label class="field">Amount (KES)<input type="number" id="rA" value="${l.balance_known ? l.balance : ''}"></label><label class="field">Paid by<select id="rM">${methodOpts()}</select></label><label class="field">M-Pesa code / reference<input id="rR"></label><label class="field">Date<input type="date" id="rD" value="${S().today}" max="${S().today}"></label></div>`,
          [
            { label: 'Cancel' },
            {
              label: 'Record',
              cls: 'mpesa',
              fn: async (bg) => {
                const r = await API.post('loans.pay', {
                  loan_id: l.id,
                  amount: fv(bg, 'rA'),
                  method: fv(bg, 'rM'),
                  reference: fv(bg, 'rR'),
                  date: fv(bg, 'rD'),
                });
                await refresh(sentMsg(r, 'Repayment recorded'));
              },
            },
          ]
        ),
    });
  if (l.status === 'active' && l.approval !== 'pending')
    acts.splice(2, 0, { label: 'Add charge', fn: () => chargeModal(l, 'fee') });
  if (l.status === 'cleared' && !l.released_at)
    acts.push({
      label: `Release ${l.security === 'vehicle' ? 'vehicle' : 'logbook'}`,
      cls: 'good',
      fn: () =>
        modal(
          `Release · ${esc(l.borrower)}`,
          `<p style="margin:0">The loan is fully paid. Record who collected the ${l.security === 'vehicle' ? 'vehicle' : 'logbook'}.</p><label class="field">Released to<input id="rlT" value="${esc(l.borrower)}"></label>`,
          [
            { label: 'Cancel' },
            {
              label: 'Record release',
              cls: 'good',
              fn: async (bg) => {
                await API.post('loans.release', { id: l.id, released_to: fv(bg, 'rlT') });
                await refresh('Release recorded');
              },
            },
          ]
        ),
    });
  const bg = modal(`Logbook loan · ${esc(l.borrower)}`, body, acts, true);
  bindVoid(bg, () => loanModal(loan(l.id)));
  if ($('#lnPen', bg))
    $('#lnPen', bg).onclick = (e) => {
      e.preventDefault();
      chargeModal(l, 'penalty', l.penalty_suggested, bg);
    };
}

function chargeModal(l, kind, amount, parent) {
  modal(
    kind === 'penalty' ? `Late penalty · ${esc(l.borrower)}` : `Add a charge · ${esc(l.borrower)}`,
    `<div class="form-grid"><label class="field">Type<select id="cgK">${opts(
      [
        ['penalty', 'Late penalty'],
        ['fee', 'Other charge (e.g. storage, tracking)'],
      ],
      kind
    )}</select></label><label class="field">Amount (KES)<input type="number" id="cgA" value="${amount || ''}"></label>
    <label class="field">Date<input type="date" id="cgD" value="${S().today}" max="${S().today}"></label><label class="field">Note<input id="cgN" placeholder="Optional"></label></div><div class="muted" style="font-size:12px">The charge is added to what the borrower owes.</div>`,
    [
      { label: 'Cancel' },
      {
        label: 'Add charge',
        cls: 'primary',
        fn: async (bg) => {
          const r = await API.post('loans.charge', {
            loan_id: l.id,
            kind: fv(bg, 'cgK'),
            amount: fv(bg, 'cgA'),
            date: fv(bg, 'cgD'),
            note: fv(bg, 'cgN'),
          });
          if (parent) parent._close();
          $$('.modal-bg').forEach((x) => x._close && x._close());
          await refresh(sentMsg(r, 'Charge added'));
          loanModal(loan(l.id));
        },
      },
    ]
  );
}
function loanForm(l) {
  const e = l || { date: S().today, logbook_held: true };
  modal(
    l ? 'Edit loan' : 'New logbook loan',
    `<div class="form-grid"><label class="field">Borrower's name<input id="lB" value="${esc(e.borrower)}"></label><label class="field">Phone<input id="lP" value="${esc(e.phone)}"></label>
      <label class="field">Second phone<input id="lP2" value="${esc(e.phone2)}"></label><label class="field">National ID no.<input id="lI" value="${esc(e.id_no)}"></label>
      <label class="field">Security<select id="lSe">${opts(
        [
          ['logbook', 'Logbook held by the yard'],
          ['vehicle', 'Vehicle held in the yard'],
        ],
        e.security || 'logbook'
      )}</select></label><label class="field">Repayment<select id="lRp">${opts(
        [
          ['once', 'In one go by the due date'],
          ['monthly', 'Equal monthly instalments'],
        ],
        e.repay || 'once'
      )}</select></label>
      <label class="field">Vehicle<input id="lV" value="${esc(e.vehicle)}" placeholder="Toyota Premio"></label><label class="field">Plate<input id="lPl" value="${esc(e.plate)}"></label>
      <label class="field">Amount lent (KES)<input type="number" id="lA" value="${esc(e.amount)}"></label><label class="field">Date lent<input type="date" id="lD" value="${esc(e.date)}"></label>
      <label class="field">Months<input type="number" id="lM" value="${esc(e.months)}"></label><label class="field">Interest (% a month, flat)<input type="number" step="0.1" id="lR" value="${esc(e.rate)}"></label>
      <label class="field">Interest amount (KES) <span class="muted" style="font-size:11px">· blank = worked out</span><input type="number" id="lIn" value="${l ? esc(e.interest) : ''}"></label><label class="field">Due date <span class="muted" style="font-size:11px">· blank = date + months</span><input type="date" id="lDu" value="${esc(e.due_date)}"></label>
      ${l && l.legacy ? `<label class="field" style="grid-column:1/-1">Balance owed today (KES)<input type="number" id="lBl" value="${l.balance_known ? esc(l.balance) : ''}" placeholder="from your records"></label>` : ''}</div>
    <label class="switch"><input type="checkbox" id="lH" ${e.logbook_held ? 'checked' : ''}> We are holding the security (logbook or vehicle)</label><label class="field">Notes<textarea id="lN">${esc(e.notes)}</textarea></label>`,
    [
      { label: 'Cancel' },
      {
        label: 'Save',
        cls: 'primary',
        fn: async (bg) => {
          const r = await API.post('loans.save', {
            id: l ? l.id : null,
            borrower: fv(bg, 'lB'),
            phone: fv(bg, 'lP'),
            phone2: fv(bg, 'lP2'),
            id_no: fv(bg, 'lI'),
            vehicle: fv(bg, 'lV'),
            plate: fv(bg, 'lPl'),
            amount: fv(bg, 'lA'),
            date: fv(bg, 'lD'),
            months: fv(bg, 'lM'),
            rate: fv(bg, 'lR'),
            interest: fv(bg, 'lIn'),
            due_date: fv(bg, 'lDu'),
            balance: fv(bg, 'lBl'),
            logbook_held: fv(bg, 'lH'),
            notes: fv(bg, 'lN'),
            security: fv(bg, 'lSe'),
            repay: fv(bg, 'lRp'),
          });
          await refresh('Loan saved');
          loanModal(loan(r.id));
        },
      },
    ],
    true
  );
}

('use strict');
