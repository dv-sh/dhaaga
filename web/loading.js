// Presentation only. Never delay a response or replace a background refresh.
const loadingUI = (() => {
  const stitch = (w, h = 14) =>
    `<span class="stitch" style="width:${w};height:${h}px"></span>`;
  const pair = (width) => `<div class="skein">${stitch(width, 19)}${stitch('44%')}</div>`;
  const row = (i) => `<div class="loomRow">${pair(i % 2 ? '65%' : '82%')}${stitch('70%')}${stitch('100%', 38)}</div>`;
  const rows = (n) => Array.from({length:n}, (_,i) => row(i)).join('');
  function shape(view) {
    if (view === 'preview')
      return `<div class="nearby">${stitch('126px', 20)}
        ${[58,74,48].map(w => `<div class="sampleRoute">${stitch(w+'%', 17)}${stitch('60%')}${stitch('80%')}</div>`).join('')}
        <div class="joinTrips">${stitch('154px',44)}${stitch('90px',44)}</div></div>`;
    if (view === 'directory') return rows(5);
    if (view === 'history')
      return `${stitch('55%',44)}<div class="loomDay">${stitch('190px',20)}${rows(2)}</div>
        <div class="loomDay">${stitch('138px',20)}${rows(1)}</div>`;
    if (view === 'trip')
      return `<div class="loomTrip"><div class="loomPath">${pair('85%')}${pair('68%')}</div>
        <div>${stitch('45%',24)}${rows(2)}${stitch('170px',44)}</div></div>`;
    return `<div class="loomHead">${stitch('208px',26)}${stitch(view === 'centre' ? '120px':'310px',44)}</div>
      ${view === 'centre' ? rows(5) : stitch('214px',44) + rows(4)}`;
  }
  function wait(target, view, label) {
    const root = document.createElement('div');
    root.className = 'loom';
    root.dataset.view = view;
    root.setAttribute('aria-hidden', 'true');
    const timer = setTimeout(() => {
      if (!target.isConnected) return;
      target.setAttribute('aria-busy','true');
      root.innerHTML = shape(view);
      target.append(root);
      $('#statusUpdate').textContent = label;
      if (target === board) {
        $('h1').innerHTML = stitch('min(48vw,440px)',42);
        $('#hero p').innerHTML = stitch('210px',17);
        if (!data) $('#tabs').innerHTML = stitch('228px',38);
      }
    }, 200);
    return () => {
      clearTimeout(timer);
      if (!root.childElementCount) return;
      if (!root.isConnected && target.isConnected && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        target.animate([{ opacity: 0.68 }, { opacity: 1 }], { duration: 150, easing: 'ease-out' });
      }
      root.remove();
      target.removeAttribute('aria-busy');
      if ($('#statusUpdate').textContent === label) $('#statusUpdate').textContent = '';
    };
  }
  const labels = {
    demo:'Opening…', login:'Signing in…', register:'Creating…', claim:'Booking…', advance:'Saving…',
    inventory:'Saving…', profile:'Saving…', receive:'Confirming…', detour:'Adding…',
    replace:'Updating…', release:'Cancelling…', skip:'Skipping…', preview:'Finding…',
  };
  function feedback(btn, action) {
    if (!btn) return () => {};
    btn.setAttribute('aria-busy','true');
    const label = action === 'demo' && btn.closest('#directory') ? null : labels[action];
    const timer = setTimeout(() => {
      if (!label || !btn.isConnected) return;
      btn.style.width = btn.offsetWidth + 'px';
      btn.style.height = btn.offsetHeight + 'px';
      btn.dataset.working = btn.offsetWidth < 95 ? '…' : label;
    }, 200);
    return () => {
      clearTimeout(timer);
      btn.removeAttribute('aria-busy');
      if (btn.dataset.working) {
        btn.style.removeProperty('width');
        btn.style.removeProperty('height');
        delete btn.dataset.working;
      }
    };
  }
  return { wait, feedback };
})();
