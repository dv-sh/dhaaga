"use strict";

const dashboard = document.querySelector("#dashboard");
const feedback = document.querySelector("#feedback");
const loadError = document.querySelector("#load-error");
const editor = document.querySelector("#editor");
const editorForm = document.querySelector("#editor-form");
const fields = document.querySelector("#editor-fields");
const editorError = document.querySelector("#editor-error");
const submitEditor = document.querySelector("#submit-editor");
const apiBase = (window.BLANKET_RUN_API_BASE || "").replace(/\/$/, "");
const volunteers = ["Asha", "Kabir"];
const kilograms = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 3 });
let view = "coordinator";
let volunteer = volunteers[0];
let startingArea = "Saket";
let state;
let pending = false;
let saveEditor;

const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (character) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
})[character]);

function showFeedback(message = "", error = false) {
  feedback.textContent = message;
  feedback.classList.toggle("error", error);
  feedback.hidden = !message;
}

async function api(path, body) {
  const options = body === undefined ? {} : {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  };
  const response = await fetch(apiBase + "/api" + path, options);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `The request failed (${response.status}).`);
  if (path !== "/plans/preview" &&
      (!Array.isArray(data.pickups) || !Array.isArray(data.stock) || !Array.isArray(data.requests))) {
    throw new Error("The server returned an unexpected response.");
  }
  return data;
}

async function load() {
  loadError.hidden = true;
  dashboard.setAttribute("aria-busy", "true");
  try {
    state = await api("/state");
    showFeedback();
    render();
  } catch (error) {
    showFeedback(`Could not load the drive. ${error.message}`, true);
    loadError.hidden = false;
    if (!state) dashboard.innerHTML = "";
  } finally {
    dashboard.setAttribute("aria-busy", "false");
  }
}

const statusNames = { open: "Open", claimed: "Claimed", delivered: "Delivered", cancelled: "Cancelled" };

function render() {
  for (const button of document.querySelectorAll("[data-view]")) {
    button.setAttribute("aria-pressed", String(button.dataset.view === view));
  }
  const coordinator = view === "coordinator";
  document.querySelector("#page-title").textContent = coordinator ? "Coordinator dashboard" : "Volunteer pickups";
  document.querySelector("#page-description").textContent = coordinator
    ? "Track donations, shelter requests and volunteer pickups."
    : "Find a pickup, claim it, and confirm when it reaches the shelter.";
  if (!state) return;
  dashboard.innerHTML = coordinator ? renderCoordinator() : renderVolunteer();
}

function renderCoordinator() {
  const available = state.stock.reduce((sum, stock) => sum + stock.available, 0);
  const unmet = state.requests.reduce((sum, request) => sum + request.needed - request.delivered, 0);
  const active = state.pickups.filter(({ status }) => status === "open" || status === "claimed").length;
  return `
    <section class="stats" aria-label="Drive totals">
      ${stat("Items available", available)}
      ${stat("Items still needed", unmet)}
      ${stat("Active pickups", active)}
    </section>
    <section class="panel">
      <header class="panel-head">
        <div><h2>Pickup board</h2><p>Assignments from collection points to shelters</p></div>
        <div class="actions">
          <button class="secondary" data-action="schedule">Schedule manually</button>
          <button class="primary" data-action="planner">Optimize pickups</button>
        </div>
      </header>
      <div class="entry"><div><strong>Scheduler demo</strong><span class="entry-note">Compare nearby desks with one depot that has the full request.</span></div>
        <button class="secondary" data-action="scheduler-demo">Try sample plan</button>
      </div>
      ${renderPickups(state.pickups)}
    </section>
    <div class="grid">
      <section class="panel">
        <header class="panel-head"><h2>Collection stock</h2><button class="secondary" data-action="stock">Add stock</button></header>
        ${state.stock.map((stock) => `
          <div class="entry">
            <div><strong>${escapeHtml(stock.location)}</strong><span class="entry-note">${escapeHtml(stock.item)}</span></div>
            <div class="number"><strong>${stock.available} of ${stock.total}</strong><span class="metric-label">available</span></div>
          </div>`).join("") || '<p class="empty">No collection stock yet.</p>'}
      </section>
      <section class="panel">
        <header class="panel-head"><h2>Shelter requests</h2><button class="secondary" data-action="request">Add request</button></header>
        ${state.requests.map((request) => `
          <div class="entry">
            <div><strong>${escapeHtml(request.shelter)}</strong><span class="entry-note">${escapeHtml(request.item)} · ${request.reserved} reserved</span>
              ${request.due_date ? `<span class="entry-note">Due ${escapeHtml(request.due_date)}</span>` : ""}</div>
            <div class="number"><strong>${request.delivered} of ${request.needed}</strong><span class="metric-label">delivered</span></div>
          </div>`).join("") || '<p class="empty">No open shelter requests yet.</p>'}
      </section>
    </div>`;
}

function stat(label, value) {
  return `<div class="stat"><span>${label}</span><strong>${value}</strong></div>`;
}

function renderVolunteer() {
  const pickups = state.pickups.filter((pickup) => pickup.status === "open" ||
    pickup.volunteer === volunteer && (pickup.status === "claimed" || pickup.status === "delivered"));
  return `
    <div class="volunteer-bar">
      <label for="volunteer">Demo volunteer</label>
      <select id="volunteer">${volunteers.map((name) => `<option ${name === volunteer ? "selected" : ""}>${name}</option>`).join("")}</select>
      <label for="starting-area">Starting area</label>
      <select id="starting-area">${(state.startingAreas || []).map(({ name }) => `<option ${name === startingArea ? "selected" : ""}>${escapeHtml(name)}</option>`).join("")}</select>
      <small>Delhi demo · sample travel times</small>
    </div>
    <section class="panel">
      <header class="panel-head"><div><h2>Available and assigned pickups</h2><p>Compare routes from your starting area. Routes for the same bundle share one claim.</p></div><button class="secondary" data-action="refresh">Refresh</button></header>
      ${renderPickups(pickups)}
    </section>`;
}

function volunteerRoutes(pickup) {
  const area = (state.startingAreas || []).find(({ name }) => name === startingArea);
  const routes = [{ location: pickup.location, minutes: pickup.minutes,
    weight_grams: pickup.weight_grams, easy_to_carry: pickup.easy_to_carry },
    ...(pickup.routeOptions || []).map((route) => ({ ...route }))];
  for (const route of routes) {
    const approach = area?.times[route.location];
    if (Number.isInteger(approach) && route.minutes) {
      route.approach = approach;
      route.total = route.minutes + approach;
    }
  }
  return routes.sort((a, b) => (a.total ?? Infinity) - (b.total ?? Infinity) ||
    (a.minutes ?? Infinity) - (b.minutes ?? Infinity)).slice(0, 3);
}

function renderPickups(pickups) {
  if (!pickups.length) return '<p class="empty">No pickups to show.</p>';
  const showEstimate = view === "volunteer";
  const unitCount = (pickup) => (pickup.items || [pickup]).reduce((sum, line) => sum + line.quantity, 0);
  const open = pickups.filter(({ status }) => status === "open");
  const largest = open.reduce((max, pickup) => Math.max(max, unitCount(pickup)), 0);
  return `<div class="table-wrap"><table>
    <thead><tr><th scope="col">Route</th><th scope="col">Bundle</th>${showEstimate ? '<th scope="col">Estimated time</th>' : ""}
      <th scope="col">Status</th><th scope="col">Volunteer</th><th scope="col">Actions</th></tr></thead>
    ${pickups.map((pickup) => {
      const routes = showEstimate ? volunteerRoutes(pickup) : [pickup];
      const known = routes.filter((route) => Number.isInteger(route.approach));
      const closest = known.length > 1 ? Math.min(...known.map(({ approach }) => approach)) : null;
      return `<tbody>${routes.map((route, index) => `
      <tr>
        <td class="route"><strong>${escapeHtml(route.location)}</strong><small>To ${escapeHtml(pickup.shelter)}</small>
          ${routes.length > 1 ? `<span class="entry-note">Option ${index + 1} of ${routes.length} for this bundle</span>` : ""}</td>
        <td>${(pickup.items || [pickup]).map(bundleLine).join("<br>")}
          ${showEstimate ? `<div class="pickup-tags">
            ${pickup.needed_today ? '<span class="badge claimed">Needed today</span>' : ""}
            ${pickup.completes_request ? '<span class="badge open">Completes the request</span>' : ""}
            ${route.easy_to_carry ? '<span class="badge open" title="Estimated bundle weight is 5 kg or less">Easy to carry</span>' : ""}
          </div>` : ""}
          ${showEstimate && route.weight_grams ? `<span class="entry-note">About ${kilograms.format(route.weight_grams / 1000)} kg</span>` : ""}
          ${showEstimate && index === 0 && open.length > 1 && pickup.status === "open" && unitCount(pickup) === largest
            ? '<br><span class="badge claimed">Most items</span>' : ""}
          ${!showEstimate && pickup.minutes ? `<span class="entry-note">${pickup.minutes} min estimated</span>` : ""}</td>
        ${showEstimate ? `<td>${renderRouteTime(route, index === 0 && known.length > 1, route.approach === closest)}</td>` : ""}
        <td><span class="badge ${escapeHtml(pickup.status)}">${escapeHtml(statusNames[pickup.status])}</span></td>
        <td>${pickup.volunteer ? escapeHtml(pickup.volunteer) : "Unassigned"}</td>
        <td><div class="actions">${pickupActions(pickup, route.location)}</div></td>
      </tr>`).join("")}</tbody>`;
    }).join("")}
  </table></div>`;
}

function renderRouteTime(route, fastest, closest) {
  if (route.total) {
    return `<strong>${route.total} min total</strong><span class="entry-note">${route.approach} min to pickup · ${route.minutes} min onward + handling</span>
      <div class="pickup-tags">${fastest ? '<span class="badge open">Fastest for you</span>' : ""}
        ${closest ? '<span class="badge open">Closest pickup</span>' : ""}</div>`;
  }
  return route.minutes ? `<strong>${route.minutes} min</strong><span class="entry-note">From collection point, incl. handling</span>`
    : '<span class="entry-note">Not estimated</span>';
}

function bundleLine({ item, quantity }) {
  return `${quantity} × ${escapeHtml(item)}`;
}

function availableExtras(pickup) {
  return state.requests.filter((request) => request.shelter === pickup.shelter &&
    request.needed > request.reserved + request.delivered).flatMap((request) =>
    state.stock.filter((stock) => stock.location === pickup.location && stock.available > 0 &&
      stock.item.toLowerCase() === request.item.toLowerCase()).map((stock) => ({
      stock_id: stock.id,
      request_id: request.id,
      item: request.item,
      quantity: Math.min(stock.available, request.needed - request.reserved - request.delivered)
    })));
}

function pickupActions(pickup, location) {
  const id = escapeHtml(pickup.id);
  if (view === "coordinator" && ["open", "claimed"].includes(pickup.status)) {
    return `${pickup.items ? "" : `<button class="secondary" data-action="revise" data-id="${id}">Revise</button>`}
      <button class="danger" data-action="cancel" data-id="${id}">Cancel</button>`;
  }
  if (view === "volunteer" && pickup.status === "open") {
    return `<button class="primary" data-action="claim" data-id="${id}" data-location="${escapeHtml(location)}">Claim</button>`;
  }
  if (view === "volunteer" && pickup.status === "claimed" && pickup.volunteer === volunteer) {
    return `${availableExtras(pickup).length ? `<button class="secondary" data-action="extras" data-id="${id}">Take extra items?</button>` : ""}
      <button class="primary" data-action="deliver" data-id="${id}">Confirm delivery</button>`;
  }
  return "";
}

function field(label, name, type = "text", value = "") {
  const limits = type === "number" ? 'min="1" step="1"' : 'maxlength="80"';
  return `<label class="field">${label}<input required name="${name}" type="${type}" ${limits} value="${escapeHtml(value)}"></label>`;
}

function selectField(label, name, options) {
  return `<label class="field">${label}<select name="${name}" required>
    ${selectOptions(`Choose ${label.toLowerCase()}`, options)}
  </select></label>`;
}

function selectOptions(placeholder, options) {
  return `<option value="">${placeholder}</option>
    ${options.map(({ id, text }) => `<option value="${escapeHtml(id)}">${escapeHtml(text)}</option>`).join("")}`;
}

function openEditor(title, markup, label, save) {
  document.querySelector("#editor-title").textContent = title;
  fields.innerHTML = markup;
  editorError.hidden = true;
  submitEditor.hidden = false;
  submitEditor.textContent = label;
  saveEditor = save;
  editor.showModal();
}

function createStock() {
  openEditor("Add collection stock", field("Collection point", "location") + field("Item", "item") +
    field("Quantity", "total", "number") +
    '<label class="field">Approximate weight per item in grams (optional)<input name="unit_weight_grams" type="number" min="1" max="100000" step="1"></label>',
    "Add stock", ({ unit_weight_grams, ...values }) =>
      change("/stock", { ...values, total: Number(values.total),
        ...(unit_weight_grams ? { unit_weight_grams: Number(unit_weight_grams) } : {}) }, "Stock added."));
}

function createRequest() {
  const row = () => `<div class="request-line">${field("Item", "item")} ${field("Quantity needed", "needed", "number")}</div>`;
  openEditor("Add shelter request", field("Shelter", "shelter") +
    '<label class="field">Needed by (optional)<input name="due_date" type="date"></label>' +
    `<div id="request-lines">${row()}</div><button class="secondary" id="add-request-line" type="button">Add another item</button>`,
  "Add request", ({ shelter, due_date }) => {
    const items = Array.from(fields.querySelectorAll(".request-line"), (line) => ({
      item: line.querySelector('[name="item"]').value,
      needed: Number(line.querySelector('[name="needed"]').value)
    }));
    return change("/requests", { shelter, items, ...(due_date ? { due_date } : {}) }, "Shelter request added.");
  });
  const lines = fields.querySelector("#request-lines");
  fields.querySelector("#add-request-line").addEventListener("click", (event) => {
    lines.insertAdjacentHTML("beforeend", row());
    lines.lastElementChild.querySelector("input").focus();
    event.target.disabled = lines.children.length >= 20;
  });
}

function planner(preselected = "") {
  const openRequests = state.requests.filter((request) => request.needed > request.delivered + request.reserved);
  const shelters = [...new Set(openRequests.map(({ shelter }) => shelter))];
  if (!shelters.length) {
    showFeedback("All shelter items are already reserved or delivered.");
    return;
  }

  let locations = [];
  openEditor("Optimize pickups", selectField("Shelter", "shelter",
    shelters.map((shelter) => ({ id: shelter, text: shelter }))) + '<div id="travel-times"></div>',
  "Preview plan", async (values) => {
    const criteria = { shelter: values.shelter, times: locations.map((location, index) =>
      ({ location, minutes: Number(values[`travel-${index}`]) })) };
    await renderPlan(criteria);
    return false;
  });

  const shelterField = editorForm.elements.shelter;
  const showTimes = () => {
    const shelter = shelterField.value;
    const items = new Set(openRequests.filter((request) => request.shelter === shelter)
      .map((request) => request.item.toLowerCase()));
    locations = [...new Set(state.stock.filter((stock) => stock.available > 0 && items.has(stock.item.toLowerCase()))
      .map(({ location }) => location))];
    const sample = state.schedulerDemo?.shelter === shelter ? state.schedulerDemo.times : [];
    fields.querySelector("#travel-times").innerHTML = shelter ?
      `<p>Enter one-way travel time to this shelter. Each trip also includes 8 minutes for handling.</p>
      ${locations.map((location, index) => field(`${escapeHtml(location)} · travel minutes`, `travel-${index}`, "number",
        sample.find((entry) => entry.location === location)?.minutes ?? "")).join("") ||
        "<p>There is no available stock for these items.</p>"}` : "";
  };
  shelterField.addEventListener("change", showTimes);
  shelterField.value = shelters.includes(preselected) ? preselected : shelters[0];
  showTimes();
}

async function renderPlan(criteria) {
  const plan = await api("/plans/preview", criteria);
  const saved = plan.nearest.minutes - plan.minutes;
  document.querySelector("#editor-title").textContent = "Suggested pickup plan";
  fields.innerHTML = `<p><strong>${escapeHtml(plan.shelter)}</strong></p>
    <p><strong>${plan.trips.length} ${plan.trips.length === 1 ? "trip" : "trips"} · ${plan.minutes} min · ${plan.covered} units covered</strong></p>
    <p>Nearest-first: ${plan.nearest.trips} ${plan.nearest.trips === 1 ? "trip" : "trips"} · ${plan.nearest.minutes} min.
      ${saved > 0 ? `This plan saves <strong>${saved} minutes</strong>.` : ""}</p>
    ${plan.trips.map((trip) => `<div class="entry"><div><strong>${escapeHtml(trip.location)}</strong>
      <span class="entry-note">${trip.lines.map(bundleLine).join(" · ")}</span></div><span>${trip.minutes} min</span></div>`).join("")}
    ${plan.shortages.length ? `<p><strong>Still needed</strong> · ${plan.shortages.map(bundleLine).join(" · ")}</p>` : ""}
    ${!plan.trips.length ? "<p>No matching stock can be scheduled.</p>" : ""}`;
  submitEditor.hidden = !plan.trips.length;
  submitEditor.textContent = "Schedule plan";
  saveEditor = () => change("/plans/confirm", { ...criteria, token: plan.token },
    `${plan.trips.length === 1 ? "One bundled pickup" : `${plan.trips.length} pickups`} scheduled.`);
  fields.tabIndex = -1;
  fields.focus();
}

async function schedulerDemo() {
  pending = true;
  try {
    if (!state.schedulerDemo) await change("/demo/scheduler", {}, "Sample stock and shelter request loaded.");
    planner(state.schedulerDemo.shelter);
  } catch (error) {
    await load();
    showFeedback(error.message, true);
  } finally {
    pending = false;
  }
}

function offerExtras(id) {
  const pickup = state.pickups.find((entry) => entry.id === id);
  const extras = availableExtras(pickup);
  openEditor("Take extra items?", `<p>These items are at the same collection point and needed by ${escapeHtml(pickup.shelter)}.</p>` +
    selectField("Extra items", "extra", extras.map((entry, index) => ({ id: index, text: `${entry.quantity} × ${entry.item}` }))),
  "Add to my pickup", ({ extra }) => change(`/pickups/${encodeURIComponent(id)}/add-item`,
    { ...extras[Number(extra)], volunteer }, "Extra items added to your pickup."));
}

function schedulePickup() {
  const requests = state.requests.filter((record) => record.needed > record.reserved + record.delivered);
  const matches = (record, request) => record.item.toLowerCase() === request.item.toLowerCase();
  const stock = state.stock.filter((record) => record.available > 0 &&
    requests.some((request) => matches(record, request)));
  if (!stock.length || !requests.length) {
    showFeedback("A pickup needs available stock that matches an unfulfilled shelter request.", true);
    return;
  }
  openEditor("Schedule pickup",
    selectField("Collection stock", "stock_id", stock.map((record) => ({
      id: record.id, text: `${record.location} · ${record.available} ${record.item} available`
    }))) +
    selectField("Shelter request", "request_id", []) + field("Quantity", "quantity", "number") +
    '<label class="field">Collection to shelter travel minutes (optional)<input name="travel_minutes" type="number" min="1" max="1440" step="1"></label>',
    "Schedule pickup", ({ travel_minutes, ...values }) =>
      change("/pickups", { ...values, quantity: Number(values.quantity),
        ...(travel_minutes ? { travel_minutes: Number(travel_minutes) } : {}) }, "Pickup scheduled."));
  const stockSelect = editorForm.elements.stock_id;
  const requestSelect = editorForm.elements.request_id;
  const quantityInput = editorForm.elements.quantity;
  requestSelect.addEventListener("change", () => {
    const record = stock.find(({ id }) => id === stockSelect.value);
    const request = requests.find(({ id }) => id === requestSelect.value);
    quantityInput.max = record && request
      ? Math.min(record.available, request.needed - request.reserved - request.delivered)
      : "";
  });
  stockSelect.addEventListener("change", () => {
    const record = stock.find(({ id }) => id === stockSelect.value);
    const options = record ? requests.filter((request) => matches(record, request)).map((request) => ({
      id: request.id,
      text: `${request.shelter} · ${request.needed - request.reserved - request.delivered} ${request.item} unallocated`
    })) : [];
    requestSelect.innerHTML = selectOptions("Choose shelter request", options);
    quantityInput.removeAttribute("max");
  });
}

function editPickup(action, id) {
  const pickup = state.pickups.find((entry) => String(entry.id) === id);
  if (!pickup) return;
  const path = `/pickups/${encodeURIComponent(id)}/${action}`;
  if (action === "revise") {
    const request = state.requests.find(({ id }) => id === pickup.request_id);
    openEditor("Revise pickup", `<p>Update the number of items ${escapeHtml(pickup.shelter)} needs
      and the number this volunteer will take.</p>` +
      field("Shelter total needed", "needed", "number", request.needed) +
      field("Quantity in this pickup", "quantity", "number", pickup.quantity),
    "Save changes", ({ needed, quantity }) => change(path,
      { needed: Number(needed), quantity: Number(quantity) }, "Shelter request and pickup updated."));
  } else {
    openEditor("Cancel pickup", "<p>The reserved items will become available for another pickup.</p>",
      "Cancel pickup", () => change(path, {}, "Pickup cancelled."));
  }
}

async function change(path, body, message) {
  state = await api(path, body);
  render();
  showFeedback(message);
}

async function volunteerAction(button) {
  const { action, id, location } = button.dataset;
  pending = true;
  button.disabled = true;
  const name = volunteer;
  try {
    await change(`/pickups/${encodeURIComponent(id)}/${action}`, { volunteer: name, ...(location ? { location } : {}) },
      action === "claim" ? `Pickup claimed by ${name}.` : "Delivery confirmed.");
  } catch (error) {
    await load();
    showFeedback(error.message, true);
  } finally {
    pending = false;
    button.disabled = false;
  }
}

for (const button of document.querySelectorAll("[data-view]")) {
  button.addEventListener("click", () => {
    view = button.dataset.view;
    showFeedback();
    render();
  });
}

dashboard.addEventListener("change", (event) => {
  if (event.target.id === "volunteer") {
    volunteer = event.target.value;
    showFeedback();
    render();
    document.querySelector("#volunteer").focus();
  }
  if (event.target.id === "starting-area") {
    startingArea = event.target.value;
    render();
    document.querySelector("#starting-area").focus();
  }
});

dashboard.addEventListener("click", (event) => {
  const button = event.target.closest("[data-action]");
  if (!button || pending) return;
  const { action, id } = button.dataset;
  const commands = {
    stock: createStock,
    request: createRequest,
    schedule: schedulePickup,
    planner: planner,
    "scheduler-demo": schedulerDemo,
    refresh: load,
    revise: () => editPickup(action, id),
    cancel: () => editPickup(action, id),
    extras: () => offerExtras(id),
    claim: () => volunteerAction(button),
    deliver: () => volunteerAction(button)
  };
  commands[action]();
});

editorForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (pending) return;
  pending = true;
  submitEditor.disabled = true;
  editorError.hidden = true;
  try {
    const result = await saveEditor(Object.fromEntries(new FormData(editorForm)));
    if (result !== false) {
      editor.close();
      feedback.focus();
    }
  } catch (error) {
    editorError.textContent = error.message;
    editorError.hidden = false;
  } finally {
    pending = false;
    submitEditor.disabled = false;
  }
});

editor.addEventListener("cancel", (event) => {
  if (pending) event.preventDefault();
});
for (const button of editor.querySelectorAll("button[type=button]")) {
  button.addEventListener("click", () => {
    if (!pending) editor.close();
  });
}

document.querySelector("#retry").addEventListener("click", load);
load();
