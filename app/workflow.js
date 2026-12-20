const { createHash, randomUUID } = require("node:crypto");
const { itemKey, sizeOf, getSites, optimize, outstanding, MAX_POINTS, HANDLING_MINUTES } = require("./scheduler");
const { locations: delhi, startingAreas } = require("./delhi-demo");

const MAX_LABEL_LENGTH = 100;
const MAX_QUANTITY = 100_000;
const EASY_CARRY_GRAMS = 5_000;
const delhiDate = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata",
  year: "numeric", month: "2-digit", day: "2-digit" });

function todayInDelhi() {
  const parts = Object.fromEntries(delhiDate.formatToParts().map(({ type, value }) => [type, value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

class WorkflowError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function requiredText(body, field) {
  const value = body[field];
  if (typeof value !== "string" || !value.trim()) {
    throw new WorkflowError(400, `Please provide ${field.replaceAll("_", " ")}.`);
  }
  const label = value.trim().replace(/\s+/g, " ");
  if (label.length > MAX_LABEL_LENGTH) {
    throw new WorkflowError(400, `Please keep ${field.replaceAll("_", " ")} within ${MAX_LABEL_LENGTH} characters.`);
  }
  return label;
}

function positiveInteger(body, field) {
  const value = body[field];
  if (!Number.isInteger(value) || value < 1 || value > MAX_QUANTITY) {
    throw new WorkflowError(400, `Please enter a whole number from 1 to ${MAX_QUANTITY} for ${field}.`);
  }
  return value;
}

function findRecord(records, id, name) {
  const record = records.find((entry) => entry.id === id);
  if (!record) {
    throw new WorkflowError(404, `${name} was not found.`);
  }
  return record;
}

const clothingSizes = ["Children", "Adult"];

function requestedSize({ size }) {
  if (size === undefined || size === "") return {};
  const group = clothingSizes.find(value => typeof size === "string" && value.toLowerCase() === size.trim().toLowerCase());
  if (!group) {
    throw new WorkflowError(400, "Choose a listed clothing size or leave it blank.");
  }
  return { size: group };
}

function addStock(state, body) {
  const total = positiveInteger(body, "total");
  const weight = Object.hasOwn(body, "unit_weight_grams") ? positiveInteger(body, "unit_weight_grams") : null;
  state.stock.push({
    id: randomUUID(),
    location: requiredText(body, "location"),
    item: requiredText(body, "item"),
    ...requestedSize(body),
    total,
    available: total,
    ...(weight === null ? {} : { unit_weight_grams: weight }),
  });
}

function addRequest(state, body) {
  const shelter = requiredText(body, "shelter");
  const dueDate = body.due_date;
  if (dueDate !== undefined) {
    const date = typeof dueDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(dueDate) ? new Date(dueDate) : null;
    if (!date || Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== dueDate) {
      throw new WorkflowError(400, "Enter a valid shelter deadline.");
    }
  }
  const items = Object.hasOwn(body, "items") ? body.items : [body];
  if (!Array.isArray(items) || !items.length || items.length > 20) {
    throw new WorkflowError(400, "Enter between 1 and 20 item lines.");
  }
  for (const line of items) {
    if (!line || typeof line !== "object" || Array.isArray(line)) {
      throw new WorkflowError(400, "Each request line needs an item and quantity.");
    }
    addRequestLine(state, shelter, line, dueDate);
  }
}

function addRequestLine(state, shelter, body, dueDate) {
  state.requests.push({
    id: randomUUID(),
    shelter,
    item: requiredText(body, "item"),
    ...requestedSize(body),
    needed: positiveInteger(body, "needed"),
    priority: body.priority === true,
    reserved: 0,
    delivered: 0,
    ...(dueDate === undefined ? {} : { due_date: dueDate }),
  });
}

function previewPlan(state, body) {
  const shelter = requiredText(body, "shelter");
  const requests = state.requests.filter((request) => request.shelter === shelter && outstanding(request) > 0);
  if (!requests.length) throw new WorkflowError(409, "This shelter has no unallocated demand.");
  requests.sort((a,b) => Number(!!b.priority)-Number(!!a.priority));
  const eligible = getSites(state.stock, requests);
  if (eligible.size > MAX_POINTS) {
    throw new WorkflowError(400, `Automatic scheduling supports at most ${MAX_POINTS} matching collection points.`);
  }
  if (!Array.isArray(body.times)) throw new WorkflowError(400, "Enter travel times for the collection points.");
  const times = new Map(body.times.map((entry) => [entry?.location, entry?.minutes]));
  const sites = Array.from(eligible, ([location, stock]) => {
    const travel = times.get(location);
    if (!Number.isInteger(travel) || travel < 1 || travel > 1440) {
      throw new WorkflowError(400, `Enter a travel time from 1 to 1440 minutes for ${location}.`);
    }
    return { location, stock, travel };
  });
  const plan = { shelter, ...optimize(requests, sites) };
  return { ...plan, token: createHash("sha256").update(JSON.stringify(plan)).digest("hex") };
}

function confirmPlan(state, body) {
  const plan = previewPlan(state, body);
  if (body.token !== plan.token) {
    throw new WorkflowError(409, "Stock or demand changed. Preview the plan again before scheduling.");
  }
  if (!plan.trips.length) throw new WorkflowError(409, "There is no matching stock to schedule.");
  for (const trip of plan.trips) {
    for (const line of trip.lines) {
      const stock = findRecord(state.stock, line.stock_id, "Stock entry");
      const request = findRecord(state.requests, line.request_id, "Shelter request");
      reserve(stock, request, line.quantity);
    }
    state.pickups.push({
      id: randomUUID(),
      location: trip.location,
      shelter: plan.shelter,
      status: "open",
      volunteer: null,
      items: trip.lines,
      minutes: trip.minutes,
      routeTimes: [...new Map(body.times.filter((entry) =>
        typeof entry?.location === "string" && Number.isInteger(entry.minutes) &&
        entry.minutes >= 1 && entry.minutes <= 1440 &&
        state.stock.some((stock) => stock.location === entry.location))
        .map(({ location, minutes }) => [location, minutes]))]
        .map(([location, minutes]) => ({ location, minutes })),
    });
  }
}

function loadSchedulerDemo(state) {
  if (state.schedulerDemo) throw new WorkflowError(409, "The scheduler demo is already loaded.");
  const shelter = "Nizamuddin Winter Shelter";
  const items = [{ item: "Jackets", needed: 5, unit_weight_grams: 600 },
    { item: "Pairs of socks", needed: 7, unit_weight_grams: 60 },
    { item: "Caps", needed: 4, unit_weight_grams: 90 }];
  addRequest(state, { shelter, items, due_date: todayInDelhi() });
  const locations = [{ location: delhi.west, minutes: 5 }, { location: delhi.sports, minutes: 6 },
    { location: delhi.depot, minutes: 12 }, { location: delhi.saket, minutes: 16 },
    { location: delhi.crPark, minutes: 17 }];
  for (const [index, item] of items.entries()) {
    addStock(state, { ...item, location: locations[index === 0 ? 0 : 1].location, total: item.needed });
    for (const { location } of locations.slice(2)) {
      addStock(state, { ...item, location, total: item.needed });
    }
  }
  state.schedulerDemo = { shelter, times: [...locations, { location: delhi.library, minutes: 30 },
    { location: "Library Drop-off", minutes: 30 }] };
}

function reserve(stock, request, difference, needed = request.needed) {
  if (difference > stock.available) {
    throw new WorkflowError(409, `Only ${stock.available} available at this collection point.`);
  }
  const remaining = needed - request.reserved - request.delivered;
  if (difference > remaining) {
    if (needed !== request.needed) {
      throw new WorkflowError(409, "Shelter need must cover delivered items and all planned pickups.");
    }
    throw new WorkflowError(409, `This shelter request has room for only ${remaining} more.`);
  }
  stock.available -= difference;
  request.reserved += difference;
}

function createPickup(state, body) {
  const quantity = positiveInteger(body, "quantity");
  const travel = body.travel_minutes;
  if (travel !== undefined && (!Number.isInteger(travel) || travel < 1 || travel > 1440)) {
    throw new WorkflowError(400, "Enter a travel time from 1 to 1440 minutes.");
  }
  const stock = findRecord(state.stock, requiredText(body, "stock_id"), "Stock entry");
  const request = findRecord(state.requests, requiredText(body, "request_id"), "Shelter request");
  if (itemKey(stock) !== itemKey(request)) {
    throw new WorkflowError(400, "The item and size must match the shelter request.");
  }
  reserve(stock, request, quantity);
  state.pickups.push({
    id: randomUUID(),
    stock_id: stock.id,
    request_id: request.id,
    quantity,
    status: "open",
    volunteer: null,
    location: stock.location,
    shelter: request.shelter,
    item: stock.item, ...sizeOf(stock),
    ...(travel === undefined ? {} : { minutes: travel + HANDLING_MINUTES }),
  });
}

function alternativeLines(state, pickup, location) {
  const available = new Map(state.stock.filter((stock) => stock.location === location && stock.available > 0)
    .map((stock) => [stock.id, stock.available]));
  const lines = [];
  for (const line of pickup.items) {
    let remaining = line.quantity;
    for (const stock of state.stock) {
      if (!available.has(stock.id) || itemKey(stock) !== itemKey(line)) continue;
      const quantity = Math.min(remaining, available.get(stock.id));
      if (quantity <= 0) continue;
      lines.push({ ...line, stock_id: stock.id, quantity });
      available.set(stock.id, available.get(stock.id) - quantity);
      remaining -= quantity;
      if (!remaining) break;
    }
    if (remaining) return null;
  }
  return lines;
}

function routeOptions(state, pickup) {
  if (pickup.status !== "open" || !pickup.items || !pickup.routeTimes) return [];
  const options = [];
  for (const { location, minutes } of pickup.routeTimes) {
    if (location === pickup.location) continue;
    const lines = alternativeLines(state, pickup, location);
    if (lines) options.push({ location, minutes: minutes + HANDLING_MINUTES, ...carryInfo(state, lines) });
  }
  return options;
}

function carryInfo(state, lines) {
  let grams = 0;
  for (const line of lines) {
    const weight = state.stock.find(({ id }) => id === line.stock_id)?.unit_weight_grams;
    if (!Number.isInteger(weight)) return { weight_grams: null, easy_to_carry: false };
    grams += weight * line.quantity;
  }
  return { weight_grams: grams, easy_to_carry: grams <= EASY_CARRY_GRAMS };
}

function requestInfo(state, pickup, today) {
  if (pickup.status !== "open" && pickup.status !== "claimed") return {};
  const quantities = new Map();
  for (const line of pickupLines(pickup)) {
    quantities.set(line.request_id, (quantities.get(line.request_id) || 0) + line.quantity);
  }
  const requests = state.requests.filter((request) => request.shelter === pickup.shelter && request.needed > request.delivered);
  return {
    priority: requests.some(r => quantities.has(r.id) && r.priority),
    needed_today: requests.some((request) => quantities.has(request.id) && request.due_date === today),
    completes_request: requests.length > 0 && requests.every((request) =>
      (quantities.get(request.id) || 0) >= request.needed - request.delivered),
  };
}

function presentState(state) {
  const today = todayInDelhi();
  return { ...state, clothingSizes, startingAreas, pickups: state.pickups.map((pickup) => ({
    ...pickup, ...requestInfo(state, pickup, today), ...carryInfo(state, pickupLines(pickup)),
    routeOptions: routeOptions(state, pickup),
  })) };
}

function claim(state, pickup, body) {
  const volunteer = requiredText(body, "volunteer");
  if (pickup.status === "claimed") {
    throw new WorkflowError(409, "This pickup has already been claimed.");
  }
  if (pickup.status !== "open") {
    throw new WorkflowError(409, "This pickup is no longer open.");
  }
  if (Object.hasOwn(body, "location") && body.location !== pickup.location) {
    const location = requiredText(body, "location");
    const route = pickup.routeTimes?.find((entry) => entry.location === location);
    const lines = route && alternativeLines(state, pickup, location);
    if (!lines) throw new WorkflowError(409, "This route can no longer cover the bundle. Refresh for current options.");
    for (const line of pickup.items) state.stock.find(({ id }) => id === line.stock_id).available += line.quantity;
    for (const line of lines) state.stock.find(({ id }) => id === line.stock_id).available -= line.quantity;
    pickup.items = lines;
    pickup.location = location;
    pickup.minutes = route.minutes + HANDLING_MINUTES;
  }
  pickup.status = "claimed";
  pickup.volunteer = volunteer;
}

function requireActivePickup(pickup) {
  if (pickup.status !== "open" && pickup.status !== "claimed") {
    throw new WorkflowError(409, "This pickup is no longer open or claimed.");
  }
}

function revise(pickup, stock, request, body) {
  requireActivePickup(pickup);
  const quantity = positiveInteger(body, "quantity");
  const needed = Object.hasOwn(body, "needed") ? positiveInteger(body, "needed") : request.needed;
  reserve(stock, request, quantity - pickup.quantity, needed);
  request.needed = needed;
  pickup.quantity = quantity;
}

function pickupLines(pickup) {
  return pickup.items || [pickup];
}

function cancel(state, pickup) {
  requireActivePickup(pickup);
  for (const line of pickupLines(pickup)) {
    const stock = findRecord(state.stock, line.stock_id, "Stock entry");
    const request = findRecord(state.requests, line.request_id, "Shelter request");
    reserve(stock, request, -line.quantity);
  }
  pickup.status = "cancelled";
}

function requireAssignedVolunteer(pickup, body) {
  const volunteer = requiredText(body, "volunteer");
  if (pickup.status !== "claimed") {
    throw new WorkflowError(409, "This action requires a claimed pickup.");
  }
  if (pickup.volunteer !== volunteer) {
    throw new WorkflowError(403, "Only the assigned volunteer can perform this action.");
  }
}

function addToPickup(state, pickup, body) {
  requireAssignedVolunteer(pickup, body);
  const quantity = positiveInteger(body, "quantity");
  const stock = findRecord(state.stock, requiredText(body, "stock_id"), "Stock entry");
  const request = findRecord(state.requests, requiredText(body, "request_id"), "Shelter request");
  if (stock.location !== pickup.location || request.shelter !== pickup.shelter ||
      itemKey(stock) !== itemKey(request)) {
    throw new WorkflowError(400, "An extra item must match this pickup’s collection point and shelter.");
  }
  reserve(stock, request, quantity);
  const items = pickup.items || [{
    stock_id: pickup.stock_id, request_id: pickup.request_id, item: pickup.item, ...sizeOf(pickup), quantity: pickup.quantity,
  }];
  const existing = items.find((line) => line.stock_id === stock.id && line.request_id === request.id);
  if (existing) existing.quantity += quantity;
  else items.push({ stock_id: stock.id, request_id: request.id, item: request.item, ...sizeOf(request), quantity });
  pickup.items = items;
}

function deliver(state, pickup, body) {
  requireAssignedVolunteer(pickup, body);
  for (const line of pickupLines(pickup)) {
    const request = findRecord(state.requests, line.request_id, "Shelter request");
    request.reserved -= line.quantity;
    request.delivered += line.quantity;
  }
  pickup.status = "delivered";
}

const createActions = new Map([
  ["/api/stock", addStock],
  ["/api/requests", addRequest],
  ["/api/pickups", createPickup],
  ["/api/plans/confirm", confirmPlan],
  ["/api/demo/scheduler", loadSchedulerDemo],
]);

// Storage applies the action to an isolated copy and commits it atomically.
function applyAction(state, path, body) {
  if (body === null || typeof body !== "object" || Array.isArray(body)) {
    throw new WorkflowError(400, "Expected a JSON object.");
  }
  const create = createActions.get(path);
  if (create) {
    create(state, body);
    return;
  }

  const route = /^\/api\/pickups\/([^/]+)\/(claim|revise|cancel|deliver|add-item)$/.exec(path);
  if (!route) {
    throw new WorkflowError(404, "This action was not found.");
  }
  const [, pickupId, action] = route;
  const pickup = findRecord(state.pickups, pickupId, "Pickup");
  if (action === "claim") {
    claim(state, pickup, body);
    return;
  }

  if (action === "deliver") {
    deliver(state, pickup, body);
    return;
  }
  if (action === "add-item") {
    addToPickup(state, pickup, body);
    return;
  }
  if (action === "cancel") {
    cancel(state, pickup);
    return;
  }

  if (pickup.items) throw new WorkflowError(409, "Cancel this bundle and generate a new plan to revise it.");
  const request = findRecord(state.requests, pickup.request_id, "Shelter request");
  const stock = findRecord(state.stock, pickup.stock_id, "Stock entry");
  revise(pickup, stock, request, body);
}

function seedState() {
  const state = {
    stock: [
      {
        id: "campus-blankets",
        location: delhi.campus,
        item: "Blankets",
        total: 30,
        available: 30,
        unit_weight_grams: 950,
      },
      {
        id: "library-jackets",
        location: delhi.library,
        item: "Jackets",
        total: 18,
        available: 18,
      },
    ],
    requests: [
      {
        id: "north-blankets",
        shelter: "Lodhi Colony Night Shelter",
        item: "Blankets",
        needed: 20,
        reserved: 0,
        delivered: 0,
      },
      {
        id: "community-jackets",
        shelter: "Kalkaji Night Shelter",
        item: "Jackets",
        needed: 12,
        reserved: 0,
        delivered: 0,
      },
    ],
    pickups: [],
  };
  createPickup(state, { stock_id: "campus-blankets", request_id: "north-blankets", quantity: 20, travel_minutes: 14 });
  state.pickups[0].id = "blanket-pickup";
  return state;
}

module.exports = { WorkflowError, seedState, applyAction, previewPlan, presentState };
