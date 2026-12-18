const { randomUUID } = require("node:crypto");

const MAX_LABEL_LENGTH = 100;
const MAX_QUANTITY = 100_000;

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

function addStock(state, body) {
  const total = positiveInteger(body, "total");
  state.stock.push({
    id: randomUUID(),
    location: requiredText(body, "location"),
    item: requiredText(body, "item"),
    total,
    available: total,
  });
}

function addRequest(state, body) {
  state.requests.push({
    id: randomUUID(),
    shelter: requiredText(body, "shelter"),
    item: requiredText(body, "item"),
    needed: positiveInteger(body, "needed"),
    reserved: 0,
    delivered: 0,
  });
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
  const stock = findRecord(state.stock, requiredText(body, "stock_id"), "Stock entry");
  const request = findRecord(state.requests, requiredText(body, "request_id"), "Shelter request");
  if (stock.item.toLowerCase() !== request.item.toLowerCase()) {
    throw new WorkflowError(400, "The stock item must match the shelter's requested item.");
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
    item: stock.item,
  });
}

function claim(pickup, body) {
  const volunteer = requiredText(body, "volunteer");
  if (pickup.status === "claimed") {
    throw new WorkflowError(409, "This pickup has already been claimed.");
  }
  if (pickup.status !== "open") {
    throw new WorkflowError(409, "This pickup is no longer open.");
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

function cancel(pickup, stock, request) {
  requireActivePickup(pickup);
  reserve(stock, request, -pickup.quantity);
  pickup.status = "cancelled";
}

function deliver(pickup, request, body) {
  const volunteer = requiredText(body, "volunteer");
  if (pickup.status !== "claimed") {
    throw new WorkflowError(409, "Only claimed pickups can be marked delivered.");
  }
  if (pickup.volunteer !== volunteer) {
    throw new WorkflowError(403, "Only the volunteer who claimed this pickup can mark it delivered.");
  }
  request.reserved -= pickup.quantity;
  request.delivered += pickup.quantity;
  pickup.status = "delivered";
}

const createActions = new Map([
  ["/api/stock", addStock],
  ["/api/requests", addRequest],
  ["/api/pickups", createPickup],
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

  const route = /^\/api\/pickups\/([^/]+)\/(claim|revise|cancel|deliver)$/.exec(path);
  if (!route) {
    throw new WorkflowError(404, "This action was not found.");
  }
  const [, pickupId, action] = route;
  const pickup = findRecord(state.pickups, pickupId, "Pickup");
  if (action === "claim") {
    claim(pickup, body);
    return;
  }

  const request = findRecord(state.requests, pickup.request_id, "Shelter request");
  if (action === "deliver") {
    deliver(pickup, request, body);
    return;
  }

  const stock = findRecord(state.stock, pickup.stock_id, "Stock entry");
  if (action === "revise") {
    revise(pickup, stock, request, body);
  } else {
    cancel(pickup, stock, request);
  }
}

function seedState() {
  const state = {
    stock: [
      {
        id: "campus-blankets",
        location: "Campus Collection Desk",
        item: "Blankets",
        total: 30,
        available: 30,
      },
      {
        id: "library-jackets",
        location: "Library Drop-off",
        item: "Jackets",
        total: 18,
        available: 18,
      },
    ],
    requests: [
      {
        id: "north-blankets",
        shelter: "North Gate Shelter",
        item: "Blankets",
        needed: 20,
        reserved: 0,
        delivered: 0,
      },
      {
        id: "community-jackets",
        shelter: "Community Night Shelter",
        item: "Jackets",
        needed: 12,
        reserved: 0,
        delivered: 0,
      },
    ],
    pickups: [],
  };
  createPickup(state, { stock_id: "campus-blankets", request_id: "north-blankets", quantity: 20 });
  state.pickups[0].id = "blanket-pickup";
  return state;
}

module.exports = { WorkflowError, seedState, applyAction };
