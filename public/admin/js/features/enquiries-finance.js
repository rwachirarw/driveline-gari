'use strict';

/* ================= ENQUIRIES (BP-003) ================= */
const ENQ_CLS = {
  new: 'info',
  contacted: 'gray',
  test_drive: 'purple',
  negotiating: 'warn',
  won: 'good',
  lost: 'bad',
};

const enqPill = (e) =>
  `<span class="pill ${ENQ_CLS[e.status] || 'gray'}">${esc((S().enq_status || {})[e.status] || e.status)}</span>`;

function enquiryForm(e, pre) {
  e = e || {
    date: S().today,
    status: 'new',
    source: 'whatsapp',
    agent_id: App.me.role === 'sales' ? App.me.id : null,
    ...(pre || {}),
  };
  const cars = S().cars.filter((c) => c.status !== 'sold' || c.id === e.car_id);
  modal(
    e.id ? `Enquiry · ${esc(e.name)}` : 'New enquiry',
    `<div class="form-grid"><label class="field">Customer's name<input id="qN" value="${esc(e.name || '')}"></label><label class="field">Phone<input id="qP" value="${esc(e.phone || '')}" placeholder="07XX XXX XXX"></label>
      <label class="field">Where did they find us?<select id="qS">${opts(Object.entries(S().enq_sources || {}), e.source)}</select></label><label class="field">Date<input type="date" id="qD" value="${esc(e.date)}" max="${S().today}"></label>
      <label class="field" style="grid-column:1/-1">Car they asked about<select id="qC"><option value="">— Not a specific car —</option>${cars.map((c) => `<option value="${c.id}" ${c.id === e.car_id ? 'selected' : ''}>${esc((c.stock_no ? c.stock_no + ' · ' : '') + carName(c) + (c.plate ? ' · ' + c.plate : '') + (c.ask ? ' · ' + short(c.ask) : ''))}</option>`).join('')}</select></label>
      <label class="field">Looking for (if no specific car)<input id="qI" value="${esc(e.interest || '')}" placeholder="e.g. Fielder under 900K"></label><label class="field">Budget (KES)<input type="number" id="qB" value="${esc(e.budget ?? '')}"></label>
      <label class="field">Agent<select id="qA" ${isMgr() ? '' : 'disabled'}><option value="">— Not assigned —</option>${S()
        .users.filter((u) => u.active)
        .map(
          (u) =>
            `<option value="${u.id}" ${u.id === e.agent_id ? 'selected' : ''}>${esc(u.name)}</option>`
        )
        .join('')}</select></label>
      <label class="field">Status<select id="qT">${opts(
        Object.entries(S().enq_status || {}).filter(([k]) => k !== 'won' || e.status === 'won'),
        e.status
      )}</select></label>
      <label class="field">Next follow-up<input type="date" id="qF" value="${esc(e.follow_up || '')}"></label><label class="field" id="qLw" ${e.status === 'lost' ? '' : 'hidden'}>Why lost<input id="qL" value="${esc(e.lost_reason || '')}" placeholder="e.g. bought elsewhere, price"></label></div>
    <label class="field">Notes<textarea id="qO">${esc(e.notes || '')}</textarea></label>`,
    [
      { label: 'Cancel' },
      ...(e.id && isMgr()
        ? [
            {
              label: 'Delete',
              cls: 'danger',
              fn: () =>
                confirmBox(
                  'Delete this enquiry?',
                  'It will be removed from the list.',
                  'Delete',
                  async () => {
                    await API.post('enquiries.delete', { id: e.id });
                    await refresh('Enquiry deleted');
                  }
                ),
            },
          ]
        : []),
      {
        label: 'Save',
        cls: 'primary',
        fn: async (bg) => {
          await API.post('enquiries.save', {
            id: e.id || null,
            name: fv(bg, 'qN'),
            phone: fv(bg, 'qP'),
            source: fv(bg, 'qS'),
            date: fv(bg, 'qD'),
            car_id: fv(bg, 'qC'),
            interest: fv(bg, 'qI'),
            budget: fv(bg, 'qB'),
            agent_id: fv(bg, 'qA'),
            status: fv(bg, 'qT'),
            follow_up: fv(bg, 'qF'),
            lost_reason: fv(bg, 'qL'),
            notes: fv(bg, 'qO'),
          });
          await refresh(e.id ? 'Enquiry saved' : 'Enquiry added');
        },
      },
    ],
    true
  );
  const bg = document.body.lastElementChild;
  $('#qT', bg).onchange = (ev) => {
    $('#qLw', bg).hidden = ev.target.value !== 'lost';
  };
}

function viewEnquiries() {
  if (!ui.enqSt) ui.enqSt = 'open';
  const all = S().enquiries || [],
    T = S().today,
    src = S().enq_sources || {},
    open = (e) => !['won', 'lost'].includes(e.status);
  let list = all.filter((e) =>
    ui.enqSt === 'open'
      ? open(e)
      : ui.enqSt === 'due'
        ? open(e) && e.follow_up && e.follow_up <= T
        : ui.enqSt === 'all' || !ui.enqSt
          ? true
          : e.status === ui.enqSt
  );
  if (ui.enqSrc && ui.enqSrc !== 'all') list = list.filter((e) => e.source === ui.enqSrc);
  if (ui.enqQ) {
    const q = ui.enqQ.toLowerCase().replace(/\s/g, '');
    list = list.filter((e) => {
      const c = e.car_id ? car(e.car_id) : null;
      return (
        e.name +
        (e.phone || '') +
        (e.interest || '') +
        (c ? carName(c) + (c.plate || '') : '')
      )
        .toLowerCase()
        .replace(/\s/g, '')
        .includes(q);
    });
  }
  const since = (() => {
      const d = D(T);
      d.setDate(d.getDate() - 90);
      return isoOf(d);
    })(),
    recent = all.filter((e) => e.date >= since);
  const bySrc = Object.keys(src)
    .map((k) => ({
      k,
      n: recent.filter((e) => e.source === k).length,
      w: recent.filter((e) => e.source === k && e.status === 'won').length,
    }))
    .filter((x) => x.n)
    .sort((a, b) => b.n - a.n);
  const m = T.slice(0, 7),
    won = all.filter((e) => e.status === 'won' && (e.date || '').startsWith(m)).length;
  return {
    title: 'Enquiries',
    sub: 'Buyers who asked about a car, where they came from, and what happened',
    html: `<div class="tiles t4">${tile('t-blue', IC.chat, 'Open enquiries', all.filter(open).length)}${tile('t-amber', IC.clock, 'Follow up today', all.filter((e) => open(e) && e.follow_up && e.follow_up <= T).length)}${tile('t-green', IC.check, 'Bought this month', won)}${tile('t-purple', IC.chart, 'Bought (last 90 days)', recent.length ? Math.round((recent.filter((e) => e.status === 'won').length / recent.length) * 100) + '%' : '—', `${recent.length} enquiries`)}</div>
    <div class="lb-grid"><div class="panel">${panelH(IC.chat, 'Enquiries', `<button class="btn red-w" id="eqAdd">${IC.plus} New enquiry</button>`)}
      <div class="filters fl-inv" style="grid-template-columns:minmax(200px,1.6fr) minmax(140px,1fr) minmax(140px,1fr)"><label class="search">${IC.search}<input type="search" id="eqQ" value="${esc(ui.enqQ || '')}" placeholder="Search name, phone or car"></label>
        <select id="eqS">${opts([['open', 'Open'], ['due', 'Follow up today'], ...Object.entries(S().enq_status || {}), ['all', 'All']], ui.enqSt)}</select>
        <select id="eqR">${opts([['all', 'All sources'], ...Object.entries(src)], ui.enqSrc || 'all')}</select></div>
      <div class="tbl-wrap"><table class="tbl inv"><thead><tr><th>Date</th><th>Customer</th><th>Car / looking for</th><th>Source</th><th>Agent</th><th>Status</th><th>Follow-up</th><th></th></tr></thead><tbody>
      ${
        list
          .map((e) => {
            const c = e.car_id ? car(e.car_id) : null,
              a = e.agent_id ? user(e.agent_id) : null;
            return `<tr class="click" data-enq="${e.id}"><td class="nw muted">${fmtDs(e.date)}</td><td><b>${esc(e.name)}</b><div class="muted" style="font-size:12px">${e.phone ? `<a href="tel:${esc(e.phone)}" onclick="event.stopPropagation()">${esc(e.phone)}</a>` : ''}</div></td>
        <td>${c ? `${esc(carName(c))} <span class="muted">${esc(c.plate || '')}</span>` : esc(e.interest || '—')}${e.budget ? `<div class="muted" style="font-size:12px">budget ${short(e.budget)}</div>` : ''}</td><td><span class="pill gray">${esc(src[e.source] || e.source)}</span></td><td>${esc(a ? a.name : '—')}</td><td>${enqPill(e)}</td>
        <td class="nw ${open(e) && e.follow_up && e.follow_up <= T ? 'down' : ''}">${open(e) && e.follow_up ? fmtDs(e.follow_up) : '—'}</td>
        <td class="r">${open(e) && c && ['available', 'prep', 'reserved'].includes(c.status) ? `<button class="btn sm red" data-esell="${e.id}">Sell</button>` : ''}</td></tr>`;
          })
          .join('') || '<tr><td colspan="8" class="empty">No enquiries here.</td></tr>'
      }</tbody></table></div></div>
    <div class="panel">${panelH(IC.chart, 'Where buyers come from')}<div class="muted" style="font-size:12px">Last 90 days</div>
      ${bySrc.length ? `<table class="tbl"><thead><tr><th>Source</th><th class="r">Enquiries</th><th class="r">Bought</th><th class="r">Rate</th></tr></thead><tbody>${bySrc.map((x) => `<tr><td><b>${esc(src[x.k])}</b><div class="bar-s"><i style="width:${(x.n / bySrc[0].n) * 100}%"></i></div></td><td class="r num">${x.n}</td><td class="r num">${x.w}</td><td class="r num">${Math.round((x.w / x.n) * 100)}%</td></tr>`).join('')}</tbody></table>` : '<div class="muted">No enquiries recorded yet.</div>'}</div></div>`,
    bind() {
      $('#eqAdd').onclick = () => enquiryForm();
      $('#eqS').onchange = (ev) => {
        ui.enqSt = ev.target.value;
        render();
      };
      $('#eqR').onchange = (ev) => {
        ui.enqSrc = ev.target.value;
        render();
      };
      let tm;
      $('#eqQ').oninput = (ev) => {
        clearTimeout(tm);
        tm = setTimeout(() => {
          ui.enqQ = ev.target.value;
          render();
          const q = $('#eqQ');
          q.focus();
          q.setSelectionRange(q.value.length, q.value.length);
        }, 250);
      };
      $$('[data-enq]').forEach(
        (r) => (r.onclick = () => enquiryForm(all.find((e) => e.id === +r.dataset.enq)))
      );
      $$('[data-esell]').forEach(
        (b) =>
          (b.onclick = (ev) => {
            ev.stopPropagation();
            const e = all.find((x) => x.id === +b.dataset.esell),
              c = car(e.car_id);
            saleWizard(c, c.status === 'reserved' ? saleOf(c.id) : null, {
              name: e.name,
              phone: e.phone,
              enquiry_id: e.id,
            });
          })
      );
    },
  };
}

/* ================= FINANCIERS (CF-05) ================= */
function financeModal(s) {
  modal(
    `Payment from ${esc(s.bank || 'financier')}`,
    `<div class="muted">${esc(carName(car(s.car_id)))} · ${esc(s.buyer_name || '')} · still due ${KES(s.finance_due)}</div>
    <div class="form-grid"><label class="field">Amount received (KES)<input type="number" id="fA" value="${s.finance_due || ''}"></label><label class="field">Date<input type="date" id="fD" value="${S().today}" max="${S().today}"></label>
      <label class="field" style="grid-column:1/-1">Bank reference<input id="fR" placeholder="e.g. RTGS / EFT reference"></label></div>`,
    [
      { label: 'Cancel' },
      {
        label: 'Record payment',
        cls: 'mpesa',
        fn: async (bg) => {
          const r = await API.post('finance.receive', {
            sale_id: s.id,
            amount: fv(bg, 'fA'),
            date: fv(bg, 'fD'),
            reference: fv(bg, 'fR'),
          });
          await refresh(sentMsg(r, 'Financier payment recorded'));
        },
      },
    ]
  );
}

function financeEdit(s) {
  modal(
    'Financier details',
    `<div class="form-grid"><label class="field">Financier<input id="feB" value="${esc(s.bank || '')}"></label><label class="field">Reference no.<input id="feR" value="${esc(s.finance_ref || '')}"></label>
    <label class="field">Amount the financier will pay (KES)<input type="number" id="feA" value="${esc(s.finance_amount ?? '')}"></label></div>`,
    [
      { label: 'Cancel' },
      {
        label: 'Save',
        cls: 'primary',
        fn: async (bg) => {
          await API.post('finance.edit', {
            sale_id: s.id,
            bank: fv(bg, 'feB'),
            finance_ref: fv(bg, 'feR'),
            finance_amount: fv(bg, 'feA'),
          });
          await refresh('Saved');
        },
      },
    ]
  );
}

function viewFinance() {
  const list = S().sales.filter((s) => s.type === 'bank' && !s.reserved),
    due = list.filter((s) => s.finance_due > 0 || (s.finance_due === null && num(s.balance) > 0));
  const shown = ui.finAll ? list : due;
  return {
    title: 'Financiers',
    sub: 'Bank-financed sales: money the yard is waiting for from banks and financiers',
    html: `<div class="tiles t4">${tile('t-amber', IC.clock, 'Expected from financiers', short(sum(due.map((s) => s.finance_due))))}${tile('t-blue', IC.office, 'Sales waiting', due.length)}${tile('t-green', IC.check, 'Received (all time)', short(sum(list.map((s) => s.finance_received))))}${tile('t-purple', IC.car, 'Bank-financed sales', list.length)}</div>
    <div class="panel">${panelH(IC.office, 'Financier payments', `<label class="lg-ck" style="color:#fff;font-size:13px"><input type="checkbox" id="fnAll" ${ui.finAll ? 'checked' : ''}> Show fully paid too</label>`)}
      <div class="tbl-wrap"><table class="tbl inv"><thead><tr><th>Sold</th><th>Car</th><th>Buyer</th><th>Financier</th><th class="r">Expected</th><th class="r">Received</th><th class="r">Still due</th><th>Waiting</th><th></th></tr></thead><tbody>
      ${
        shown
          .map((s) => {
            const c = car(s.car_id),
              days = s.date ? daysBetween(s.date, S().today) : 0;
            return `<tr class="click" data-sale="${s.id}"><td class="nw">${fmtD(s.date)}</td><td>${esc(carName(c))} <span class="muted">${esc(c.plate || '')}</span></td><td>${esc(s.buyer_name || '—')}</td>
        <td><b>${esc(s.bank || '—')}</b>${s.finance_ref ? `<div class="muted" style="font-size:12px">${esc(s.finance_ref)}</div>` : ''}</td><td class="r num">${s.finance_amount != null ? K(s.finance_amount) : '—'}</td><td class="r num">${K(s.finance_received)}</td>
        <td class="r num"><b class="${s.finance_due > 0 ? 'down' : ''}">${s.finance_due != null ? K(s.finance_due) : '—'}</b></td><td class="nw ${s.finance_due > 0 && days > 30 ? 'down' : ''}">${s.finance_due > 0 ? pl(days, 'day') : '—'}</td>
        <td class="r nw">${isMgr() ? `<button class="btn sm" data-fedit="${s.id}">Edit</button>` : ''} ${s.finance_due > 0 ? `<button class="btn sm mpesa" data-frec="${s.id}">Record payment</button>` : ''}</td></tr>`;
          })
          .join('') ||
        '<tr><td colspan="9" class="empty">Nothing is waiting from financiers.</td></tr>'
      }</tbody></table></div></div>`,
    bind() {
      $('#fnAll').onchange = (e) => {
        ui.finAll = e.target.checked;
        render();
      };
      $$('[data-frec]').forEach(
        (b) =>
          (b.onclick = (e) => {
            e.stopPropagation();
            financeModal(sale(b.dataset.frec));
          })
      );
      $$('[data-fedit]').forEach(
        (b) =>
          (b.onclick = (e) => {
            e.stopPropagation();
            financeEdit(sale(b.dataset.fedit));
          })
      );
    },
  };
}
('use strict');
