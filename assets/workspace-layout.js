// Layout-only preferences. No room teardown or backend writes.
(() => {
  const app = document.querySelector('#app');
  const membersButton = document.querySelector('#mbtn');
  const desktop = matchMedia('(min-width:1400px)');
  const key = 'roda-workspace-layout-v1';
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(key)) || {}; } catch {}
  const clamp = (value, min, max, fallback) => Number.isFinite(Number(value)) ? Math.min(max, Math.max(min, Number(value))) : fallback;
  const state = { side: clamp(saved.side, 280, 420, 328), members: clamp(saved.members, 200, 360, 260), collapsed: saved.collapsed === true };
  const persist = () => { try { localStorage.setItem(key, JSON.stringify(state)); } catch {} };
  const apply = () => {
    app.style.setProperty('--workspace-side', state.side + 'px');
    document.body.style.setProperty('--workspace-side', state.side + 'px');
    app.style.setProperty('--workspace-members', state.members + 'px');
    app.classList.toggle('members-collapsed', desktop.matches && state.collapsed);
    const expanded = desktop.matches ? !state.collapsed : document.querySelector('#mem').classList.contains('open');
    membersButton.setAttribute('aria-expanded', String(expanded));
    membersButton.setAttribute('aria-controls', 'mem');
    membersButton.title = expanded ? 'Ocultar membros' : 'Mostrar membros';
    membersButton.setAttribute('aria-label', membersButton.title);
  };
  const originalToggle = membersButton.onclick;
  membersButton.onclick = () => {
    if (desktop.matches) { state.collapsed = !state.collapsed; persist(); }
    else originalToggle();
    apply();
  };
  new MutationObserver(apply).observe(document.querySelector('#mem'), { attributes: true, attributeFilter: ['class'] });
  desktop.addEventListener('change', apply);
  for (const [name, id, min, max, label] of [
    ['side', 'side', 280, 420, 'Largura dos canais'],
    ['members', 'mem', 200, 360, 'Largura dos membros']
  ]) {
    const handle = document.createElement('div');
    handle.className = 'panel-resizer panel-resizer-' + name;
    handle.tabIndex = 0;
    handle.setAttribute('role', 'separator');
    handle.setAttribute('aria-orientation', 'vertical');
    handle.setAttribute('aria-label', label);
    handle.setAttribute('aria-controls', id);
    handle.setAttribute('aria-valuemin', min);
    handle.setAttribute('aria-valuemax', max);
    handle.title = label + ' — arraste ou use as setas; duplo clique para restaurar';
    const update = value => {
      state[name] = clamp(value, min, max, name === 'side' ? 328 : 260);
      handle.setAttribute('aria-valuenow', state[name]); apply();
    };
    let drag = null, frame = 0, pending;
    const flush = () => { frame = 0; if (pending !== undefined) { update(pending); pending = undefined; } };
    handle.onpointerdown = event => {
      if (event.button !== 0) return;
      drag = { x: event.clientX, width: state[name] };
      handle.setPointerCapture(event.pointerId);
      document.body.classList.add('resizing-panel'); event.preventDefault();
    };
    handle.onpointermove = event => {
      if (!drag) return;
      pending = drag.width + (event.clientX - drag.x) * (name === 'side' ? 1 : -1);
      if (!frame) frame = requestAnimationFrame(flush);
    };
    const finish = () => {
      if (!drag) return;
      cancelAnimationFrame(frame); flush(); drag = null;
      document.body.classList.remove('resizing-panel'); persist();
    };
    handle.onpointerup = handle.onpointercancel = handle.onlostpointercapture = finish;
    handle.onkeydown = event => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      update(event.key === 'Home' ? min : event.key === 'End' ? max : state[name] + (event.key === 'ArrowRight' ? 16 : -16) * (name === 'side' ? 1 : -1)); persist();
    };
    handle.ondblclick = () => { update(name === 'side' ? 328 : 260); persist(); };
    app.append(handle); update(state[name]);
  }
  apply();
})();
