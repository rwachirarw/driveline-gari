/* ---------- start ---------- */
(async () => {
  if (window.Chart) {
    Chart.defaults.font.family = 'Inter, system-ui, sans-serif';
    Chart.defaults.font.size = 12;
    Chart.defaults.color = '#5E6A7D';
  }
  const reset = new URLSearchParams(location.search).get('reset');
  try {
    const m = await API.refresh();
    if (reset && !m.user) {
      ui.resetToken = reset;
      try {
        const c = await API.get('auth.reset_check', { token: reset });
        ui.authEmail = c.email;
        ui.authPurpose = c.purpose || 'reset';
        ui.authName = c.name || '';
        ui.auth = 'reset';
      } catch (x) {
        ui.authErr = x.message;
        ui.auth = 'bad';
      }
    }
    App.business = m.business;
    App.location = m.location || '';
    App.mail = !!m.mail;
    App.pwCode = m.pw_code || 'managers';
    App.pwCodeMe = !!m.pw_code_me;
    if (m.user) {
      await loadState();
    }
  } catch (e) {
    $('#app').innerHTML = `<div class="loading">${esc(e.message)} <a href="">Try again</a></div>`;
    return;
  }
  render();
})();
