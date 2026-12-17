/* ---------- navigation & layout ---------- */
function navFor() {
  const S_ = S();
  /* The side menu exactly as in the Figma file. Only Dashboard and Vehicle Sourcing have pages for
     now; Inventory, Sales, Customers, Payments, Reports and Settings open to empty pages until
     they are built. */
  const n = [];
  if (isMgr()) n.push(['dashboard', 'Dashboard', IC.home]);
  if (isMgr())
    n.push(
      [
        'sourcing',
        'Vehicle Sourcing',
        IC.car,
        isOwner() ? (S_.sourcings || []).filter((r) => r.status === 'pending').length : 0,
        'group',
      ],
      ['sourcing', 'Sourcing Dashboard', IC.dash, 0, 'sub'],
      ['sourcing-add', 'Add Sourced Vehicle', IC.plus, 0, 'sub'],
      [
        'sourcing-records',
        'Sourcing Records',
        IC.list,
        (S_.sourcings || []).filter((r) =>
          isOwner() ? r.status === 'pending' : r.status === 'rejected'
        ).length,
        'sub',
      ]
    );
  if (isMgr())
    n.push(
      ['inventory', 'Inventory', IC.car, 0, 'group'],
      ['inventory', 'Inventory Dashboard', IC.dash, 0, 'sub'],
      ['inventory-records', 'Inventory Records', IC.list, 0, 'sub'],
      ['inventory-inspect', 'Add Inspection', IC.clipCheck, 0, 'sub'],
      ['inventory-status', 'Update Status', IC.refresh, 0, 'sub'],
      ['logbooks', 'Logbook Tracking', IC.book, 0, 'sub']
    );
  else n.push(['inventory-records', 'Inventory', IC.car]);
  n.push(
    ['sales', 'Sales', IC.tag, 0, 'group'],
    ['sales', 'Sales Dashboard', IC.dash, 0, 'sub'],
    ['sales-new', 'New Sale', IC.plus, 0, 'sub'],
    ['sales-records', 'Sales Records', IC.list, 0, 'sub'],
    ['customers', 'Customers', IC.people, 0, 'group'],
    ['customers', 'Customer Records', IC.list, 0, 'sub'],
    ['customer-add', 'Add Customer', IC.plus, 0, 'sub'],
    ['payments', 'Payments', IC.wallet, 0, 'group'],
    ['payments', 'Payment Records', IC.list, 0, 'sub'],
    ['payment-new', 'Record Payment', IC.plus, 0, 'sub']
  );
  if (isMgr())
    n.push(
      ['reports', 'Reports', IC.chart, 0, 'group'],
      ['reports', 'Sales Report', IC.tag, 0, 'sub'],
      ['report-collection', 'Collection Report', IC.wallet, 0, 'sub'],
      ['report-stock', 'Stock Report', IC.car, 0, 'sub'],
      ['report-profit', 'Profit Report', IC.chart, 0, 'sub'],
      ['settings', 'Settings', IC.cog, 0, 'group'],
      ['settings', 'Business Profile', IC.cog, 0, 'sub'],
      ['settings-users', 'Users & Roles', IC.people, 0, 'sub'],
      ['settings-rules', 'Sales Rules', IC.shield, 0, 'sub'],
      ['settings-notify', 'Notifications', IC.bell, 0, 'sub'],
      ['settings-lists', 'Lists & Options', IC.list, 0, 'sub']
    );
  return n;
}
/* Pages in the menu that are still to be built. */
const SOON = {};
function viewSoon(view) {
  return {
    title: SOON[view],
    sub: '',
    html: '<div class="soon"></div>',
  };
}
/* pages that are not in the menu: each opens under a menu item, which stays highlighted */
const SUBPAGES = { 'logbook-edit': 'logbooks', 'logbook-view': 'logbooks', 'payment-view': 'payments', 'customer-view': 'customers', 'sales-view': 'sales-records', 'sourcing-edit': 'sourcing-records', 'inventory-vehicle': 'inventory-records', 'inventory-inspection': 'inventory-inspect' };
function currentView() {
  const v = location.hash.replace(/^#\/?/, '');
  // a password the owner set must be changed first
  if (App.me && App.me.must_change) return 'password';
  if (v === 'password') return v;
  const nav = navFor().map((n) => n[0]);
  if (SUBPAGES[v] && nav.includes(SUBPAGES[v])) return v;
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
  const list = S().sourcings || [],
    a = [];
  const pend = list.filter((r) => r.status === 'pending').length,
    back = list.filter((r) => r.status === 'rejected').length;
  if (isOwner() && pend)
    a.push(['sourcing-records', `${pl(pend, 'sourced vehicle')} waiting for your approval`]);
  if (isMgr() && back)
    a.push(['sourcing-records', `${pl(back, 'sourcing record')} not approved, to correct`]);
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
    V = SOON[view] ? viewSoon(view) : VIEWS[view](),
    nav = navFor(),
    navKey = SUBPAGES[view] || view,
    cur = nav.find((n) => n[0] === navKey),
    al = alertsList();
  const grp = navGroupOf(nav, navKey),
    roleName = { owner: 'Owner', manager: 'Yard Manager', sales: 'Sales' }[App.me.role] || '';
  app.innerHTML = `<div class="shell">
    <aside class="side" id="side" aria-label="Main menu"><button type="button" class="side-x" id="sideX" aria-label="Close menu">${IC.x}</button><a href="#/${nav[0][0]}" class="side-brand">${brandHTML()}</a><nav class="nav">${navHTML(nav, navKey)}</nav>${POWERED}</aside>
    <div class="side-dim" id="sideDim" hidden></div>
    <main class="main">
      <header class="topbar"><button type="button" class="burger" id="burger" aria-label="Open menu" aria-controls="side" aria-expanded="false"><i></i><i></i><i></i></button><div class="userbox"><div class="dd"><button class="bell" id="bell" aria-label="Alerts">${IC.bell}${al.length ? `<i>${al.length}</i>` : ''}</button>
          <div class="dd-menu" id="bellM" hidden>${al.length ? al.map(([k, t]) => `<a href="#/${k}">${t}</a>`).join('') : '<span class="muted">Nothing needs attention.</span>'}</div></div>
        <div class="dd"><button class="me" id="meB"><span class="avatar">${initials(App.me.name)}</span><span class="me-n"><b>${esc(App.me.name.split(' ')[0])}</b><small>${roleName}</small></span>${IC.chevD}</button>
          <div class="dd-menu" id="meM" hidden><div class="me-h"><b>${esc(App.me.name)}</b><span>${{ owner: 'Owner', manager: 'Manager', sales: 'Sales' }[App.me.role]}</span></div><a href="#" id="meHelp">Help &amp; support</a><a href="#" id="chpw">Change password</a><a href="#" id="logout">Log out</a></div></div></div></header>
      <div class="page">
        <nav class="crumbs" aria-label="Breadcrumb"><a href="#/${nav[0][0]}">${IC.home}Home</a>${grp ? `<span>›</span><a href="#/${grp[0]}">${esc(grp[1])}</a>` : ''}${(V.crumbs || []).map(([k, l]) => `<span>›</span><a href="#/${k}">${esc(l)}</a>`).join('')}<span>›</span><b>${V.crumb || V.title}</b></nav>
        <div class="page-h"><span class="page-ic">${V.icon || (cur && cur[2]) || IC.car}</span><div class="page-t"><h1>${V.title}${V.badge || ''}</h1><p>${V.sub || ''}</p></div>${V.head ? `<div class="page-tools">${V.head}</div>` : ''}</div>
        <div class="content">${V.tools ? `<div class="toolbar">${V.tools}</div>` : ''}${V.html}</div>
      </div>
    </main></div>`;
  // phones: the side menu is a drawer opened from the ☰ button
  const drawer = (open) => {
    document.body.classList.toggle('nav-on', open);
    $('#sideDim').hidden = !open;
    $('#burger').setAttribute('aria-expanded', open);
    if (open) $('#sideX').focus();
  };
  $('#burger').onclick = () => drawer(true);
  $('#sideX').onclick = $('#sideDim').onclick = () => drawer(false);
  $$('#side a').forEach((a) => a.addEventListener('click', () => drawer(false)));
  document.body.classList.remove('nav-on');
  if (!window.__navEsc) {
    window.__navEsc = true;
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && document.body.classList.contains('nav-on')) {
        document.body.classList.remove('nav-on');
        const d = $('#sideDim');
        if (d) d.hidden = true;
      }
    });
  }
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
  $('#meHelp').onclick = (e) => {
    e.preventDefault();
    $('#meM').hidden = true;
    helpModal();
  };
  $('#chpw').onclick = (e) => {
    e.preventDefault();
    ui.pw = null;
    location.hash = '#/password';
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

/* ---------- phones: record tables become cards ----------
   Each cell gets its column name (data-label) so CSS can show it above the value when the
   table is stacked as cards (see "Record tables as cards" in layout/app-shell.css). A watcher
   relabels rows that are redrawn by searches and filters. */
function tblLabels(root = document) {
  root.querySelectorAll('.tbl-wrap > table.tbl, table.tbl.sut').forEach((t) => {
    const heads = [];
    t.querySelectorAll('thead tr:first-child > th').forEach((th) => {
      const n = +th.getAttribute('colspan') || 1,
        l = th.textContent.replace(/\s+/g, ' ').trim();
      for (let i = 0; i < n; i++) heads.push(l);
    });
    if (!heads.length) return;
    t.classList.add('mcard');
    t.querySelectorAll('tbody tr, tfoot tr').forEach((tr) => {
      let i = 0;
      [...tr.children].forEach((td) => {
        if (td.dataset.label === undefined) td.dataset.label = +td.getAttribute('colspan') > 1 ? '' : heads[i] || '';
        i += +td.getAttribute('colspan') || 1;
      });
    });
  });
}
(() => {
  let queued = false;
  const run = () => {
    queued = false;
    tblLabels();
  };
  const start = () => {
    const app = document.getElementById('app');
    if (!app) return;
    new MutationObserver(() => {
      if (!queued) {
        queued = true;
        requestAnimationFrame(run);
      }
    }).observe(app, { childList: true, subtree: true });
    run();
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();

/* ---------- Help & support: who to contact at Shilingi Labs (as on the salon system, 17 Dec 2026) ---------- */
const SUPPORT = { name: 'Felister', company: 'Shilingi Labs', phone: '0723 910 612', intl: '254723910612', email: 'info@shilingilabs.co.ke', hours: '8:00 AM – 5:00 PM' };
function helpModal() {
  const roles = { owner: 'Owner', manager: 'Manager', sales: 'Sales' },
    who = App.me ? `${App.me.name} (${roles[App.me.role] || App.me.role})` : '',
    page = App.me ? (($('.page-t h1') || {}).textContent || '').trim() : 'Login',
    msg = `Hello ${SUPPORT.name}, I need help with the ${App.business} system.${who ? `\nI am ${who}.` : ''}${page ? `\nPage: ${page}` : ''}\nProblem: `,
    wa = `https://wa.me/${SUPPORT.intl}?text=${encodeURIComponent(msg)}`,
    mail = `mailto:${SUPPORT.email}?subject=${encodeURIComponent(`${App.business}: help needed`)}&body=${encodeURIComponent(msg)}`;
  modal(
    `<span class="hp-t">${IC.help}<span><b>Help &amp; support</b><small>${SUPPORT.company} · developers of this system</small></span></span>`,
    `<p class="hp-lead">Stuck, or something not working? Reach out to <b>${SUPPORT.name}</b> at ${SUPPORT.company}.</p>
    <div class="hp-list">
      <a class="hp-c" href="tel:+${SUPPORT.intl}"><span class="hp-ic blue">${IC.phone}</span><span><small>Call</small><b>${SUPPORT.phone}</b></span>${IC.chevR}</a>
      <a class="hp-c" href="${wa}" target="_blank" rel="noopener"><span class="hp-ic green">${IC.chat}</span><span><small>WhatsApp</small><b>${SUPPORT.phone}</b></span>${IC.chevR}</a>
      <a class="hp-c" href="${mail}"><span class="hp-ic amber">${IC.mail}</span><span><small>Email</small><b>${SUPPORT.email}</b></span>${IC.chevR}</a>
      <div class="hp-c hp-h"><span class="hp-ic grey">${IC.clock}</span><span><small>Support hours</small><b>${SUPPORT.hours}</b></span></div>
    </div>
    <div class="hp-note">${IC.info}<span>To help us fix it fast, say which page you were on and what you were doing. A screenshot helps. Never share your password: we will never ask for it.</span></div>`,
    [{ label: 'Close', cls: 'ghost' }]
  );
}
