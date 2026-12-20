// Only a centre's authenticated board can supply alert details.
const bookingAlerts = (() => {
  const panel = $('#bookingAlert');
  const sound = $('#bookingSound');
  const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel('dhaaga-board') : null;
  let currentContent,
    audio,
    snapshot,
    queue = [],
    reading = false,
    pending = false;
  let muted = localStorage.getItem('dhaaga-muted') === 'yes';
  const isCentre = () => data?.user && data.user.role !== 'volunteer';
  const key = () => 'dhaaga-bookings:' + tokenKey + ':' + data.user.id;
  const title = document.title;

  function enableAudio() {
    if (muted || !window.AudioContext || data?.user.role === 'volunteer') return;
    try {
      audio ??= new AudioContext();
      if (audio.state === 'suspended') audio.resume().catch(() => {});
    } catch {
      /* Visual alerts work without browser audio. */
    }
  }
  function chime() {
    if (muted || audio?.state !== 'running') return;
    for (const [delay, hz] of [
      [0, 659],
      [0.14, 880],
    ]) {
      const wave = audio.createOscillator(),
        gain = audio.createGain(),
        start = audio.currentTime + delay;
      wave.frequency.value = hz;
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(0.075, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.6);
      wave.connect(gain).connect(audio.destination);
      wave.start(start);
      wave.stop(start + 0.62);
    }
  }
  function paintSound() {
    sound.hidden = !isCentre();
    sound.title = muted ? 'Turn on booking sounds' : 'Mute booking sounds';
    sound.setAttribute('aria-label', sound.title);
    sound.innerHTML = icon(muted ? 'quiet' : 'bell');
  }
  sound.onclick = () => {
    muted = !muted;
    localStorage.setItem('dhaaga-muted', muted ? 'yes' : 'no');
    paintSound();
    enableAudio();
    chime();
  };
  document.addEventListener('click', enableAudio);
  document.addEventListener('keydown', enableAudio);

  function save() {
    sessionStorage.setItem(key(), JSON.stringify({ ids: snapshot, queue }));
  }
  function paint() {
    const job = queue.length && data.jobs.find((j) => j.id === queue[0]);
    document.title = job ? '(' + queue.length + ') New booking | Dhaaga' : title;
    if (!job) {
      currentContent = undefined;
      panel.replaceChildren();
      return;
    }
    const arrival = job.stop.arrival
      ? 'Arriving around ' + localTime(job.stop.arrival)
      : 'Call to check the time';
    const html = `<div class="pingHead">${icon('bell')} ${supply() ? 'Pickup booked' : 'New delivery'}
      ${queue.length > 1 ? '<small>' + (queue.length - 1) + ' more</small>' : ''}
      <button type="button" aria-label="Dismiss booking" data-dismiss>×</button></div>
      <div class="pingBody"><div><strong>${esc(job.volunteer)}</strong>
      <span>${icon('clock')}${arrival}</span></div>
      <button type="button" data-view>View ${itemCount(job.lines)}</button></div>`;
    if (currentContent !== html || !panel.childElementCount) {
      currentContent = html;
      panel.innerHTML = html;
    }
  }
  function dismiss(id) {
    if (!queue.includes(id)) return;
    queue = queue.filter((value) => value !== id);
    save();
    paint();
  }
  panel.onclick = (e) => {
    const button = e.target.closest('button');
    if (!button || busy || !queue.length) return;
    if (button.hasAttribute('data-view')) showItems(queue[0]);
    else dismiss(queue[0]);
  };
  function clear() {
    snapshot = undefined;
    queue = [];
    currentContent = undefined;
    paint();
    paintSound();
  }
  function update(action) {
    if (['claim', 'detour', 'release', 'skip', 'advance', 'replace'].includes(action))
      channel?.postMessage('changed');
    if (!isCentre()) {
      if (action === 'claim') {
        const job = data.jobs.find((j) => j.status === 'claimed');
        if (job) sessionStorage.setItem('dhaaga-last-booking', job.id);
      }
      return;
    }
    if (!snapshot) {
      const previous = JSON.parse(sessionStorage.getItem(key()) || 'null');
      snapshot = previous?.ids;
      queue = previous?.queue || [];
    }
    const active = data.jobs.filter((j) => j.status === 'claimed' && !j.collected).map((j) => j.id);
    const fresh = active.filter((id) =>
      snapshot ? !snapshot.includes(id) : id === sessionStorage.getItem('dhaaga-last-booking'),
    );
    snapshot = active;
    queue = queue.filter((id) => active.includes(id)).concat(fresh);
    save();
    paintSound();
    paint();
    if (fresh.length) chime();
  }

  async function check() {
    if (!isCentre() || busy) return;
    if (reading) {
      pending = true;
      return;
    }
    reading = true;
    const before = data;
    try {
      const result = await api('board');
      if (busy || before !== data || result.user.id !== before.user.id) return;
      if (JSON.stringify(before) === JSON.stringify(result)) return;
      const focus = board.contains(document.activeElement) && document.activeElement.dataset;
      data = result;
      centreBoard();
      if (focus?.do)
        [...board.querySelectorAll('[data-do]')]
          .find((b) => b.dataset.do === focus.do && b.dataset.id === focus.id)
          ?.focus({ preventScroll: true });
      update('board');
    } catch {
      /* Retry on the next check. */
    } finally {
      reading = false;
      if (pending) {
        pending = false;
        check();
      }
    }
  }
  if (channel) channel.onmessage = check;
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) check();
  });
  setInterval(check, 5000);
  return { update, clear, dismiss };
})();
