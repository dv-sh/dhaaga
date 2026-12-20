// Fixed Delhi opening hours for fictional centres. Overnight shifts close the next day.
const featured = {
  saket: ['08:00', '16:30'],
  malviya: ['09:30', '20:00'],
  green: ['07:00', '22:00'],
  lajpat: ['09:00', '19:00'],
  kalkaji: ['08:00', '23:30'],
};
const shifts = [
  [
    ['08:00', '20:00'],
    ['06:30', '22:00'],
  ],
  [
    ['09:30', '21:30'],
    ['10:00', '23:00'],
  ],
  [
    ['17:00', '02:00'],
    ['17:30', '03:00'],
  ],
  [
    ['07:00', '18:30'],
    ['07:30', '21:00'],
  ],
  [
    ['06:00', '16:30'],
    ['08:00', '17:00'],
  ],
  [
    ['10:00', '19:30'],
    ['09:00', '20:30'],
  ],
  [
    ['20:00', '08:00'],
    ['19:00', '09:00'],
  ],
  [
    ['08:30', '17:30'],
    ['07:00', '18:30'],
  ],
];
function demoHours(id) {
  const match = /^winter-(\d+)$/.exec(id);
  const n = match && Number(match[1]);
  const pair = match
    ? shifts[Math.floor(n / 2) % shifts.length][n % 2]
    : Object.hasOwn(featured, id) && featured[id];
  if (!pair) return;
  return { opens: pair[0], closes: pair[1], allDay: false };
}
// Upgrade only the previous sample defaults. Leave customised hours and real accounts alone.
function upgradeDemoHours(state) {
  if (state.demoHoursVersion === 1) return false;
  const old = [
    ['08:00', '20:00'],
    ['09:30', '21:30'],
    ['17:00', '02:00'],
    ['07:00', '18:30'],
  ];
  for (const site of state.users) {
    if (!site.demo || site.role === 'volunteer') continue;
    const hours = demoHours(site.id);
    if (!hours) continue;
    if (Object.hasOwn(featured, site.id)) {
      if (site.opens || site.closes || !site.allDay) continue;
    } else {
      const i = Math.floor(Number(site.id.slice(7)) / 2);
      const [open, close] = old[i % old.length];
      if (site.opens !== open || site.closes !== close || site.allDay !== (i < 6 || i % 3 === 0)) continue;
    }
    Object.assign(site, hours);
  }
  state.demoHoursVersion = 1;
  return true;
}
module.exports = { demoHours, upgradeDemoHours };
