const HANDLING_MINUTES = 8;
const MAX_POINTS = 12;

const outstanding = (request) => request.needed - request.delivered - request.reserved;
// Unsized stock is a separate variant, never a wildcard.
const itemKey = ({ item, size }) => JSON.stringify([item.toLowerCase(), size || ""]);
const sizeOf = ({ size }) => size ? { size } : {};

function getSites(stock, requests) {
  const items = new Set(requests.filter((request) => outstanding(request) > 0)
    .map((request) => itemKey(request)));
  const sites = new Map();
  for (const entry of stock) {
    if (entry.available <= 0 || !items.has(itemKey(entry))) continue;
    if (!sites.has(entry.location)) sites.set(entry.location, []);
    sites.get(entry.location).push(entry);
  }
  return sites;
}

function allocate(requests, sites) {
  const remaining = new Map(requests.map((request) => [request.id, outstanding(request)]));
  const trips = [];
  let covered = 0;
  let minutes = 0;
  for (const site of sites) {
    const lines = [];
    for (const stock of site.stock) {
      let available = stock.available;
      for (const request of requests) {
        if (!available) break;
        if (itemKey(stock) !== itemKey(request)) continue;
        const quantity = Math.min(available, remaining.get(request.id));
        if (!quantity) continue;
        lines.push({ stock_id: stock.id, request_id: request.id, quantity, item: request.item, ...sizeOf(request) });
        available -= quantity;
        covered += quantity;
        remaining.set(request.id, remaining.get(request.id) - quantity);
      }
    }
    if (lines.length) {
      const duration = site.travel + HANDLING_MINUTES;
      trips.push({ location: site.location, minutes: duration, lines });
      minutes += duration;
    }
  }
  const shortages = requests.filter((request) => remaining.get(request.id) > 0)
    .map((request) => ({ item: request.item, ...sizeOf(request), quantity: remaining.get(request.id) }));
  return { trips, covered, minutes, shortages };
}

function optimize(requests, sites) {
  const orderedSites = [...sites].sort((a, b) => a.travel - b.travel || a.location.localeCompare(b.location));
  const nearest = allocate(requests, orderedSites);
  let best = nearest;
  for (let mask = 1; mask < 2 ** orderedSites.length; mask += 1) {
    const chosen = orderedSites.filter((_, index) => mask & (1 << index));
    const candidate = allocate(requests, chosen);
    if (candidate.covered > best.covered ||
        (candidate.covered === best.covered && candidate.minutes < best.minutes) ||
        (candidate.covered === best.covered && candidate.minutes === best.minutes &&
          candidate.trips.length < best.trips.length)) {
      best = candidate;
    }
  }
  return { ...best, nearest: { minutes: nearest.minutes, trips: nearest.trips.length } };
}

module.exports = { itemKey, sizeOf, getSites, optimize, outstanding, MAX_POINTS, HANDLING_MINUTES };
