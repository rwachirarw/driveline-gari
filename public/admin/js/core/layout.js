/* ---------- navigation & layout ---------- */
function navFor() {
  const S_ = S(),
    arrears = S_.sales.filter((s) => s.sched && s.sched.arrears > 0).length;
  const lbPending = S_.sales.filter(
    (s) => !s.reserved && s.logbook !== 'transferred' && s.logbook !== 'held' && !s.legacy
  ).length;
  /* Menu order from the Figma file: Dashboard, Vehicle Sourcing and Inventory (both open to show
     their pages), Sales, then the yard's other pages, Reports and Settings. */
  const n = [];
  if (isMgr()) n.push(['dashboard', 'Dashboard', IC.home]);
  if (isOwner()) n.push(['approvals', 'Approvals', IC.check, S_.approvals || 0]);
  if (isMgr())
    n.push(
      ['sourcing', 'Vehicle Sourcing', IC.car, 0, 'group'],
      ['sourcing', 'Sourcing Dashboard', IC.dash, 0, 'sub'],
      ['sourcing-add', 'Add Sourced Vehicle', IC.plus, 0, 'sub'],
      [
        'sourcing-records',
        'Sourcing Records',
        IC.list,
        (S_.sourcings || []).filter((r) => r.status === 'rejected').length,
        'sub',
      ]
    );
  if (isMgr())
    n.push(
      ['stock', 'Inventory', IC.garage, 0, 'group'],
      ['stock', 'Cars / Inventory', IC.car, 0, 'sub'],
      ['create', 'Create Car', IC.plusSq, 0, 'sub'],
      [
        'logbookmgmt',
        'Logbook Management',
        IC.book,
        stockCars().filter((c) => c.logbook_status === 'not_received').length,
        'sub',
      ],
      ['stocktake', 'Stock Take', IC.clip, 0, 'sub']
    );
  else n.push(['stock', 'Inventory', IC.garage]);
  n.push(['sales', 'Sales', IC.tag]);
  n.push([
    'enquiries',
    'Enquiries',
    IC.chat,
    (S_.enquiries || []).filter(
      (e) => !['won', 'lost'].includes(e.status) && e.follow_up && e.follow_up <= S_.today
    ).length,
  ]);
  n.push([
    'commissions',
    isMgr() ? 'Commissions' : 'My Commissions',
    IC.cash,
    isMgr() ? S_.sales.filter((s) => s.commission_status === 'payable').length : 0,
  ]);
  n.push(['credit', 'Instalments', IC.wallet, arrears]);
  if (isMgr())
    n.push(['finance', 'Financiers', IC.office, S_.sales.filter((s) => s.finance_due > 0).length]);
  if (isMgr())
    n.push(['loans', 'Logbook Loans', IC.key, (S_.loans || []).filter((l) => l.overdue).length]);
  n.push(['logbooks', 'Logbook Transfers', IC.doc, lbPending]);
  if (isMgr()) n.push(['reports', 'Reports', IC.chart]);
  if (isOwner())
    n.push(
      ['staff', 'Staff', IC.people],
      ['settings', 'Settings', IC.cog],
      ['activity', 'Activity', IC.list]
    );
  return n;
}
function currentView() {
  const v = location.hash.replace(/^#\/?/, '');
  const nav = navFor().map((n) => n[0]);
  return nav.includes(v) ? v : nav[0];
}
/* the client's word mark: first word white, the rest red, the town underneath */
function brandHTML() {
  const loc = (S() && S().settings.location) || App.location || '',
    name = App.business || 'Car yard';
  let main = name;
  if (loc && name.toLowerCase().endsWith(' ' + loc.toLowerCase()))
    main = name.slice(0, -loc.length - 1);
  const w = main.split(/\s+/);
  return `<div class="brand"><span class="brand-arc"></span><span class="brand-name"><b>${esc(w[0])}</b>${w.length > 1 ? `<em>${esc(w.slice(1).join(' '))}</em>` : ''}</span>${loc ? `<span class="brand-loc">${esc(loc)}</span>` : ''}</div>`;
}
const POWERED = `<a class="powered" href="https://shilingilabs.co.ke" target="_blank" rel="noopener"><span>Powered &amp; Developed by</span><span class="sl"><img src="shared/assets/logo-icon.png" alt=""><span><b>SHILINGI<i>LABS</i></b><small>TECH SOLUTIONS</small></span></span></a>`;
function alertsList() {
  const S_ = S(),
    a = [],
    late = S_.sales.filter((s) => s.sched && s.sched.arrears > 0),
    lo = (S_.loans || []).filter((l) => l.overdue);
  const lbMissing = stockCars().filter((c) => c.logbook_status === 'not_received'),
    exp = S_.sales.filter((s) => s.reserved && s.hold_until && s.hold_until < S_.today);
  if (isOwner() && S_.approvals)
    a.push(['approvals', `${pl(S_.approvals, 'item')} waiting for your approval`]);
  const fu = (S_.enquiries || []).filter(
    (e) => !['won', 'lost'].includes(e.status) && e.follow_up && e.follow_up <= S_.today
  );
  if (fu.length) a.push(['enquiries', `${pl(fu.length, 'enquiry')} to follow up today`]);
  if (late.length) a.push(['credit', `${pl(late.length, 'buyer')} behind on instalments`]);
  if (lo.length) a.push(['loans', `${pl(lo.length, 'logbook loan')} past due`]);
  if (exp.length) a.push(['sales', `${pl(exp.length, 'reservation')} past the hold date`]);
  if (isMgr() && lbMissing.length)
    a.push(['logbookmgmt', `${pl(lbMissing.length, 'car')} in the yard without the logbook`]);
  return a;
}
/** The menu group a view belongs to: [first view of the group, group label], or null. */
function navGroupOf(nav, view) {
  let g = null;
  for (const it of nav) {
    if (it[4] === 'group') g = it;
    else if (it[4] !== 'sub') g = null;
    else if (g && it[0] === view) return [g[0], g[1]];
  }
  return null;
}
/** Menu items; a group (e.g. Vehicle Sourcing) opens to show its pages. */
function navHTML(nav, view) {
  const out = [];
  let i = 0;
  const link = ([k, l, ic, cnt, sub], on) =>
    `<a href="#/${k}" class="${on ? 'on' : ''}${sub ? ' nav-sub' : ''}">${sub ? '<i class="dot"></i>' : ic}<span>${l}</span>${cnt ? `<span class="cnt">${cnt}</span>` : ''}</a>`;
  while (i < nav.length) {
    let it = nav[i];
    if (it[4] === 'group') {
      const subs = [];
      i++;
      while (i < nav.length && nav[i][4] === 'sub') subs.push(nav[i++]);
      const active = subs.some((x) => x[0] === view),
        open = (ui.navOpen || {})[it[1]] ?? active,
        total = subs.reduce((t, x) => t + (+x[3] || 0), 0);
      it = [...it];
      it[3] = open ? 0 : total;
      out.push(
        `<div class="nav-grp${active ? ' active' : ''}${open ? ' open' : ''}"><button type="button" class="nav-gh" data-navgrp="${esc(it[1])}" aria-expanded="${open}">${it[2]}<span>${it[1]}</span>${it[3] ? `<span class="cnt">${it[3]}</span>` : ''}${IC.chevD}</button><div class="nav-subs">${subs.map((x) => link(x, x[0] === view)).join('')}</div></div>`
      );
    } else {
      out.push(link(it, it[0] === view));
      i++;
    }
  }
  return out.join('');
}
function render() {
  charts.forEach((c) => c.destroy());
  charts = [];
  document.title = App.business;
  const app = $('#app');
  if (!App.me) {
    app.innerHTML = viewLogin();
    bindLogin();
    return;
  }
  const view = currentView(),
    V = VIEWS[view](),
    nav = navFor(),
    cur = nav.find((n) => n[0] === view),
    al = alertsList();
  const grp = navGroupOf(nav, view),
    roleName = { owner: 'Owner', manager: 'Yard Manager', sales: 'Sales' }[App.me.role] || '';
  app.innerHTML = `<div class="shell">
    <aside class="side"><a href="#/${nav[0][0]}" class="side-brand">${brandHTML()}</a><nav class="nav">${navHTML(nav, view)}</nav>${POWERED}</aside>
    <main class="main">
      <header class="topbar"><div class="userbox"><div class="dd"><button class="bell" id="bell" aria-label="Alerts">${IC.bell}${al.length ? `<i>${al.length}</i>` : ''}</button>
          <div class="dd-menu" id="bellM" hidden>${al.length ? al.map(([k, t]) => `<a href="#/${k}">${t}</a>`).join('') : '<span class="muted">Nothing needs attention.</span>'}</div></div>
        <div class="dd"><button class="me" id="meB"><span class="avatar">${initials(App.me.name)}</span><span class="me-n"><b>${esc(App.me.name.split(' ')[0])}</b><small>${roleName}</small></span>${IC.chevD}</button>
          <div class="dd-menu" id="meM" hidden><div class="me-h"><b>${esc(App.me.name)}</b><span>${{ owner: 'Owner', manager: 'Manager', sales: 'Sales' }[App.me.role]}</span></div><a href="#" id="chpw">Change password</a><a href="#" id="logout">Sign out</a></div></div></div></header>
      <div class="page">
        <nav class="crumbs" aria-label="Breadcrumb"><a href="#/${nav[0][0]}">${IC.home}Home</a>${grp ? `<span>›</span><a href="#/${grp[0]}">${esc(grp[1])}</a>` : ''}<span>›</span><b>${V.crumb || V.title}</b></nav>
        <div class="page-h"><span class="page-ic">${V.icon || (cur && cur[2]) || IC.car}</span><div class="page-t"><h1>${V.title}${V.badge || ''}</h1><p>${V.sub || ''}</p></div>${V.head ? `<div class="page-tools">${V.head}</div>` : ''}</div>
        <div class="content">${V.tools ? `<div class="toolbar">${V.tools}</div>` : ''}${V.html}</div>
      </div>
    </main></div>`;
  $$('[data-navgrp]').forEach(
    (b) =>
      (b.onclick = () => {
        ui.navOpen = { ...(ui.navOpen || {}), [b.dataset.navgrp]: b.getAttribute('aria-expanded') !== 'true' };
        b.setAttribute('aria-expanded', ui.navOpen[b.dataset.navgrp]);
        b.parentElement.classList.toggle('open', ui.navOpen[b.dataset.navgrp]);
      })
  );
  const dd = (b, m) => {
    $(b).onclick = (e) => {
      e.stopPropagation();
      const h = $(m).hidden;
      $$('.dd-menu').forEach((x) => (x.hidden = true));
      $(m).hidden = !h;
    };
  };
  dd('#bell', '#bellM');
  dd('#meB', '#meM');
  document.onclick = () => $$('.dd-menu').forEach((x) => (x.hidden = true));
  $('#logout').onclick = async (e) => {
    e.preventDefault();
    try {
      const r = await API.post('auth.logout');
      API.csrf = r.csrf;
    } catch (err) {}
    App.me = null;
    App.S = null;
    history.replaceState(null, '', location.pathname);
    render();
  };
  $('#chpw').onclick = (e) => {
    e.preventDefault();
    passwordModal();
  };
  $$('[data-car]').forEach(
    (b) =>
      (b.onclick = (e) => {
        e.stopPropagation();
        carModal(car(b.dataset.car));
      })
  );
  $$('[data-sale]').forEach(
    (b) =>
      (b.onclick = (e) => {
        e.stopPropagation();
        saleModal(sale(b.dataset.sale));
      })
  );
  $$('[data-loan]').forEach(
    (b) =>
      (b.onclick = (e) => {
        e.stopPropagation();
        loanModal(loan(b.dataset.loan));
      })
  );
  if (V.bind) V.bind();
}
/* The page sets <base href="../">, so a bare "#/view" link would resolve against the site root
   and reload the app. Keep in-app links on this page by setting the hash ourselves. */
document.addEventListener('click', (e) => {
  const a = e.target.closest ? e.target.closest('a[href^="#/"]') : null;
  if (!a || e.defaultPrevented) return;
  e.preventDefault();
  if (location.hash !== a.getAttribute('href')) location.hash = a.getAttribute('href');
});
window.addEventListener('hashchange', () => {
  if (App.me) {
    render();
    window.scrollTo(0, 0);
  }
});

('use strict');
