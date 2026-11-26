'use strict';

/* ---------- approvals, commissions and stock-take ---------- */
/* ---------- shared bits ---------- */
const sentMsg = (r, ok) => (r && r.pending ? `${ok} · sent to the owner for approval` : ok);

const apprPill = (a) =>
  a === 'pending'
    ? '<span class="pill warn">Pending approval</span>'
    : a === 'rejected'
      ? '<span class="pill bad">Not approved</span>'
      : '';

const COMM = {
  agreed: ['Agreed · due when fully paid', 'gray'],
  payable: ['Payable', 'warn'],
  paid_pending: ['Paid · pending approval', 'info'],
  paid: ['Paid', 'good'],
};

const commPill = (s) =>
  COMM[s.commission_status]
    ? `<span class="pill ${COMM[s.commission_status][1]}">${COMM[s.commission_status][0]}</span>`
    : '';

('use strict');

/* ================= APPROVALS (owner) ================= */
const APPR_T = {
  sale: ['Sale', IC.car],
  payment: ['Payment', IC.cash],
  loan: ['Logbook loan', IC.key],
  expense: ['Expense', IC.wallet],
  charge: ['Loan charge', IC.key],
  payout: ['Seller payment', IC.people],
  commission: ['Commission', IC.tag],
  sourcing: ['Sourced vehicle', IC.swap],
};

function viewApprovals() {
  return {
    title: 'Approvals',
    sub: 'Transactions recorded by staff, waiting for your decision',
    html: `<div class="panel">${panelH(IC.check, 'Waiting for approval', '<button class="btn red-w" id="apAll">Approve all</button>')}<div id="apList"><div class="muted">Loading…</div></div></div>
      <div class="hint">Until you approve them, payments don't count in balances or reports, sales can't release logbooks, and loans can't take repayments. Your own entries are approved automatically.</div>`,
    async bind() {
      let items = [];
      const draw = () => {
        $('#apAll').hidden = !items.length;
        $('#apList').innerHTML = items.length
          ? `<div class="tbl-wrap"><table class="tbl inv"><thead><tr><th>Type</th><th>What</th><th>Date</th><th>By</th><th class="r">Amount (KES)</th><th></th></tr></thead><tbody>${items
              .map(
                (x, i) => `<tr>
          <td class="nw"><span class="ap-t">${APPR_T[x.type][1]}${APPR_T[x.type][0]}</span></td><td><b>${esc(x.title)}</b><div class="muted" style="font-size:12px">${esc(x.detail || '')}</div></td>
          <td class="nw">${fmtD(x.date)}</td><td>${esc(x.by || '—')}</td><td class="r num"><b>${x.amount != null ? K(x.amount) : '—'}</b></td>
          <td class="nw r"><button class="btn sm good" data-ok="${i}">Approve</button> <button class="btn sm danger" data-no="${i}">Reject</button></td></tr>`
              )
              .join('')}</tbody></table></div>`
          : '<div class="empty">Nothing is waiting for approval.</div>';
        $$('[data-ok]').forEach(
          (b) =>
            (b.onclick = async () => {
              b.disabled = true;
              try {
                const x = items[+b.dataset.ok];
                await API.post('approvals.decide', { type: x.type, id: x.id, approve: true });
                await refresh('Approved');
              } catch (e) {
                toast(e.message, 1);
                b.disabled = false;
              }
            })
        );
        $$('[data-no]').forEach(
          (b) =>
            (b.onclick = () => {
              const x = items[+b.dataset.no];
              confirmBox(
                'Reject this?',
                `<b>${esc(x.title)}</b><br>${x.type === 'sale' ? 'The sale is cancelled and the car goes back to stock.' : x.type === 'loan' ? 'The loan is closed as not approved.' : 'It is cancelled and kept in the records.'}`,
                'Reject',
                async (why) => {
                  await API.post('approvals.decide', {
                    type: x.type,
                    id: x.id,
                    approve: false,
                    reason: why,
                  });
                  await refresh('Rejected');
                },
                true
              );
            })
        );
      };
      $('#apAll').onclick = () =>
        confirmBox(
          'Approve everything?',
          `Approve all ${items.length} items listed?`,
          'Approve all',
          async () => {
            for (const x of items)
              await API.post('approvals.decide', { type: x.type, id: x.id, approve: true });
            await refresh(`${pl(items.length, 'item')} approved`);
          }
        );
      try {
        items = await API.get('approvals.list');
        draw();
      } catch (e) {
        $('#apList').innerHTML = `<div class="err">${esc(e.message)}</div>`;
      }
    },
  };
}

/* ================= COMMISSIONS ================= */
function commissionSet(s, parent) {
  modal(
    'Set commission',
    `<div class="form-grid"><label class="field">Agent<select id="kA">${S()
      .users.filter((u) => u.active)
      .map(
        (u) =>
          `<option value="${u.id}" ${u.id === s.agent_id ? 'selected' : ''}>${esc(u.name)}</option>`
      )
      .join('')}</select></label>
    <label class="field">Commission agreed (KES)<input type="number" id="kM" min="0" value="${s.commission_amount || ''}"></label></div><div class="muted" style="font-size:12px">It becomes payable when the sale is approved and fully paid.</div>`,
    [
      { label: 'Cancel' },
      {
        label: 'Save',
        cls: 'primary',
        fn: async (bg) => {
          await API.post('commissions.set', {
            sale_id: s.id,
            agent_id: fv(bg, 'kA'),
            amount: fv(bg, 'kM'),
          });
          if (parent) parent._close();
          await refresh('Commission saved');
        },
      },
    ]
  );
}

function commissionPay(s, parent) {
  const ag = user(s.agent_id);
  modal(
    `Pay commission · ${esc(ag ? ag.name : '')}`,
    `<div class="form-grid"><label class="field">Amount (KES)<input type="number" id="qA" value="${s.commission_amount || ''}"></label><label class="field">Paid by<select id="qM">${methodOpts()}</select></label>
    <label class="field">M-Pesa code / reference<input id="qR"></label><label class="field">Date<input type="date" id="qD" value="${S().today}" max="${S().today}"></label></div>`,
    [
      { label: 'Cancel' },
      {
        label: 'Record payout',
        cls: 'mpesa',
        fn: async (bg) => {
          const r = await API.post('commissions.pay', {
            sale_id: s.id,
            amount: fv(bg, 'qA'),
            method: fv(bg, 'qM'),
            reference: fv(bg, 'qR'),
            date: fv(bg, 'qD'),
          });
          if (parent) parent._close();
          await refresh(sentMsg(r, 'Commission payout recorded'));
        },
      },
    ]
  );
}

function viewCommissions() {
  const m = S().today.slice(0, 7),
    list = S().sales.filter(
      (s) =>
        s.commission_amount &&
        s.commission_status !== 'hidden' &&
        (isMgr() || s.agent_id === App.me.id)
    );
  const f = ui.commSt || 'all',
    shown = list.filter(
      (s) =>
        f === 'all' ||
        s.commission_status === f ||
        (f === 'paid' && s.commission_status === 'paid_pending')
    );
  const tot = (st) =>
    sum(
      list
        .filter((s) => st.includes(s.commission_status))
        .map((s) => (st.includes('paid') ? s.commission_paid : s.commission_amount))
    );
  return {
    title: isMgr() ? 'Commissions' : 'My Commissions',
    sub: 'Agreed per sale; payable once the sale is approved and fully paid',
    html: `<div class="tiles t4">${tile('t-blue', IC.tag, 'Agreed (not yet due)', short(tot(['agreed'])))}${tile('t-amber', IC.clock, 'Payable now', short(tot(['payable'])))}${tile('t-green', IC.check, 'Paid', short(tot(['paid', 'paid_pending'])))}${tile('t-purple', IC.cal, 'Paid this month', short(sum(list.filter((s) => s.commission_paid != null && (s.commission_paid_date || '').startsWith(m)).map((s) => s.commission_paid))))}</div>
    <div class="panel">${panelH(
      IC.tag,
      isMgr() ? 'Commissions' : 'My Commissions',
      `<select id="kS" class="hdr-sel">${opts(
        [
          ['all', 'All'],
          ['agreed', 'Agreed'],
          ['payable', 'Payable'],
          ['paid', 'Paid'],
        ],
        f
      )}</select>`
    )}
      <div class="tbl-wrap"><table class="tbl inv"><thead><tr><th>Sold</th><th>Car</th><th>Buyer</th><th>Agent</th><th class="r">Commission</th><th>Status</th><th></th></tr></thead><tbody>
      ${
        shown
          .map((s) => {
            const c = car(s.car_id),
              a = user(s.agent_id);
            return `<tr class="click" data-sale="${s.id}"><td class="nw">${fmtD(s.date)}</td><td>${esc(carName(c))} <span class="muted">${esc(c.plate || '')}</span></td><td>${esc(s.buyer_name || '—')}</td><td>${esc(a ? a.name : '—')}</td>
        <td class="r num"><b>${K(s.commission_amount)}</b>${s.commission_paid != null && s.commission_paid !== s.commission_amount ? `<div class="muted" style="font-size:12px">paid ${K(s.commission_paid)}</div>` : ''}</td><td>${commPill(s)}</td>
        <td class="r">${isMgr() && s.commission_status === 'payable' ? `<button class="btn sm mpesa" data-cpay="${s.id}">Pay</button>` : ''}</td></tr>`;
          })
          .join('') ||
        '<tr><td colspan="7" class="empty">No commissions yet. Set one when recording a sale, or from the sale.</td></tr>'
      }</tbody></table></div></div>`,
    bind() {
      $('#kS').onchange = (e) => {
        ui.commSt = e.target.value;
        render();
      };
      $$('[data-cpay]').forEach(
        (b) =>
          (b.onclick = (e) => {
            e.stopPropagation();
            commissionPay(sale(b.dataset.cpay));
          })
      );
    },
  };
}

/* ================= STOCK TAKE ================= */
function viewStocktake() {
  const exp = S()
    .cars.filter((c) => c.status !== 'sold' && c.location !== 'offsite')
    .sort((a, b) => (a.stock_no || '').localeCompare(b.stock_no || ''));
  ui.stPresent = ui.stPresent || {};
  const n = exp.filter((c) => ui.stPresent[c.id]).length;
  return {
    title: 'Stock Take',
    sub: 'Tick every car you can see in the yard, then save',
    html: `<div class="tiles t4">${tile('t-blue', IC.car, 'Should be in the yard', exp.length)}${tile('t-green', IC.check, 'Seen', `<span id="stSeen">${n}</span>`)}${tile('t-amber', IC.clock, 'Not yet seen', `<span id="stLeft">${exp.length - n}</span>`)}${tile('t-purple', IC.plus, 'Car here but not listed?', '<a href="#/create" style="font-size:15px">Add it</a>')}</div>
    <div class="lb-grid"><div class="panel">${panelH(IC.clip, 'Cars expected in the yard', '<button class="btn red-w" id="stAll">Tick all</button>')}
      <label class="search">${IC.search}<input type="search" id="stQ" placeholder="Search by stock no., plate or model"></label>
      <div class="tbl-wrap"><table class="tbl inv"><thead><tr><th>Seen</th><th>Stock No.</th><th>Photo</th><th>Plate</th><th>Make &amp; Model</th><th>Colour</th><th>Status</th></tr></thead><tbody id="stBody">
      ${exp
        .map(
          (
            c
          ) => `<tr data-q="${esc(((c.stock_no || '') + (c.plate || '') + carName(c)).toLowerCase().replace(/\s/g, ''))}"><td><input type="checkbox" class="st-ck" data-id="${c.id}" ${ui.stPresent[c.id] ? 'checked' : ''}></td><td><b class="stk">${esc(c.stock_no || '—')}</b></td>
        <td><span class="thumb">${c.photos[0] ? `<img src="${esc(c.photos[0].thumb)}" alt="">` : carSVG(c)}</span></td><td><b>${esc(c.plate || '—')}</b></td><td>${esc([c.make, c.model].filter(Boolean).join(' '))}</td><td class="nw">${swatch(c)}</td><td>${statusPill(c)}</td></tr>`
        )
        .join('')}</tbody></table></div>
      <label class="field">Notes<textarea id="stN" placeholder="Optional, e.g. KBY 912E at the garage for repairs"></textarea></label>
      <div class="row" style="justify-content:flex-end"><button class="btn red big" id="stSave">${IC.save} Save stock-take</button></div></div>
    <div class="panel">${panelH(IC.clock, 'Past stock-takes')}<div id="stHist"><div class="muted">Loading…</div></div></div></div>`,
    async bind() {
      const upd = () => {
        const k = $$('.st-ck').filter((x) => x.checked).length;
        $('#stSeen').textContent = k;
        $('#stLeft').textContent = $$('.st-ck').length - k;
      };
      $$('.st-ck').forEach(
        (x) =>
          (x.onchange = () => {
            ui.stPresent[x.dataset.id] = x.checked;
            upd();
          })
      );
      $('#stAll').onclick = () => {
        $$('.st-ck').forEach((x) => {
          x.checked = true;
          ui.stPresent[x.dataset.id] = true;
        });
        upd();
      };
      $('#stQ').oninput = (e) => {
        const q = e.target.value.toLowerCase().replace(/\s/g, '');
        $$('#stBody tr').forEach((r) => (r.hidden = q && !r.dataset.q.includes(q)));
      };
      $('#stSave').onclick = () => {
        const ids = $$('.st-ck')
            .filter((x) => x.checked)
            .map((x) => +x.dataset.id),
          miss = $$('.st-ck').length - ids.length;
        confirmBox(
          'Save this stock-take?',
          miss
            ? `<b>${pl(miss, 'car')}</b> not ticked will be listed as not seen in the yard.`
            : 'Every expected car was seen.',
          'Save',
          async () => {
            const r = await API.post('stocktake.save', {
              present: ids,
              notes: fv(document, 'stN'),
            });
            ui.stPresent = {};
            await refresh(
              r.missing.length
                ? `Saved · ${pl(r.missing.length, 'car')} not seen`
                : 'Saved · every car was seen'
            );
          }
        );
      };
      try {
        const h = await API.get('stocktake.list');
        $('#stHist').innerHTML = h.length
          ? h
              .map(
                (
                  x
                ) => `<div class="st-h"><div class="row"><b>${fmtD(x.date)}</b><span class="muted">${esc(x.name || '')}</span><span class="spacer"></span><span class="pill ${x.missing.length ? 'warn' : 'good'}">${x.present} of ${x.expected} seen</span></div>
          ${x.missing.length ? `<div class="muted" style="font-size:12px">Not seen: ${x.missing.map((m) => esc([m.stock_no, m.plate, m.car].filter(Boolean).join(' '))).join('; ')}</div>` : ''}${x.notes ? `<div style="font-size:12px">${esc(x.notes)}</div>` : ''}</div>`
              )
              .join('')
          : '<div class="muted">No stock-takes yet.</div>';
      } catch (e) {
        $('#stHist').innerHTML = `<div class="err">${esc(e.message)}</div>`;
      }
    },
  };
}
