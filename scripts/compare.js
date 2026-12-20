// Repeat the same deterministic benchmark as the site's Compare routes dialog.
const { simulate } = require('../app/simulation');

let dhaaga = 0, nearest = 0, ties = 0;
const totals = ['Nearest first', 'Dhaaga', 'Group plan'].map(method => ({
  method, urgentOnTime: 0, allItems: 0, trips: 0, extraMinutes: 0,
}));
for (let seed = 1; seed <= 100; seed++) {
  const { rows } = simulate(seed, 40);
  const difference = rows[1].urgent - rows[0].urgent;
  if (difference > 0) dhaaga++;
  else if (difference < 0) nearest++;
  else ties++;
  rows.forEach((row, i) => {
    totals[i].urgentOnTime += row.urgent;
    totals[i].allItems += row.units;
    totals[i].trips += row.trips;
    totals[i].extraMinutes += row.extra;
  });
}
console.log('100 simulations, test numbers 1–100, 200 volunteers each');
console.log('Runs with more urgent items on time');
console.log(`Dhaaga ${dhaaga} | Nearest first ${nearest} | Ties ${ties}`);
console.table(totals);
