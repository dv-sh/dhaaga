"use strict";

const dashboard = document.querySelector("#dashboard");
const feedback = document.querySelector("#feedback");
const feedbackText = document.querySelector("#feedback-text");
const feedbackMark = document.querySelector("#feedback-mark");
const loadError = document.querySelector("#load-error");
const editor = document.querySelector("#editor");
const editorForm = document.querySelector("#editor-form");
const fields = document.querySelector("#editor-fields");
const editorError = document.querySelector("#editor-error");
const submitEditor = document.querySelector("#submit-editor");
const apiBase = (window.BLANKET_RUN_API_BASE || "").replace(/\/$/, "");
const volunteers = ["Asha", "Kabir"];
const kilograms = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 3 });
function viewFromUrl() {
  const requested = new URLSearchParams(window.location.search).get("view");
  return ["volunteer", "my-pickups"].includes(requested) ? requested : "coordinator";
}

function setView(next) {
  if (view === next) return;
  view = next;
  const url = new URL(window.location.href);
  if (view === "coordinator") url.searchParams.delete("view");
  else url.searchParams.set("view", view);
  window.history.pushState(null, "", url);
}

let view = viewFromUrl();
function preference(key, value) {
  try {
    if (value === undefined) return sessionStorage.getItem(key);
    sessionStorage.setItem(key, value);
  } catch {
    // In-memory selections still work if the browser blocks session storage.
  }
}

const savedVolunteer = preference("blanket-run-volunteer");
let volunteer = volunteers.includes(savedVolunteer) ? savedVolunteer : volunteers[0];
let startingArea = preference("blanket-run-starting-area") || "Saket";
let state;
let pending = false;
let saveEditor;
let editorOrigin;
let confirmedPickup;
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (character) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
})[character]);

function showFeedback(message = "", error = false, confirm = false) {
  feedbackText.textContent = message;
  feedbackMark.innerHTML = statusIcon(error ? "error" : confirm ? "check" : "info");
  feedback.classList.toggle("error", error);
  feedback.classList.remove("success-pulse");
  feedback.hidden = !message;
  if (confirm && message) requestAnimationFrame(() => feedback.classList.add("success-pulse"));
}

function statusIcon(name) {
  const paths = { add: "M8 3v10M3 8h10", check: "m3.5 8 3 3 6-6", busy: "M8 3v5l2.5 1.5M14 8A6 6 0 1 1 8 2",
    info: "M8 7v5m0-8v.5", error: "M8 3v6m0 3v.5" };
  return `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="${paths[name]}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}

function actionLabel(label, icon = "add") {
  return `<span class="button-mark" aria-hidden="true"><span class="rest-icon">${statusIcon(icon)}</span><span class="pending-icon">${statusIcon("busy")}</span></span><span>${label}</span>`;
}

function busyButton(button, busy) {
  button.disabled = busy;
  if (busy) button.setAttribute("aria-busy", "true");
  else button.removeAttribute("aria-busy");
}

document.addEventListener("pointerdown", (event) => {
  const button = event.target.closest("button");
  if (!button) return;
  const rect = button.getBoundingClientRect();
  button.style.setProperty("--press-x", `${event.clientX - rect.left}px`);
  button.style.setProperty("--press-y", `${event.clientY - rect.top}px`);
});

async function api(path, body) {
  const options = body === undefined ? {} : {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  };
  const response = await fetch(apiBase + "/api" + path, options);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.error || `The request failed (${response.status}).`);
    error.status = response.status;
    throw error;
  }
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
    const handoff = !state;
    state = await api("/state");
    showFeedback();
    render();
    if (handoff) dashboard.classList.add("handoff");
  } catch (error) {
    showFeedback(`Could not load the drive. ${error.message}`, true);
    loadError.hidden = false;
    if (!state) dashboard.innerHTML = "";
  } finally {
    dashboard.setAttribute("aria-busy", "false");
  }
}

async function refreshBoard(button) {
  if (pending) return;
  pending = true;
  busyButton(button, true);
  try {
    await load();
  } finally {
    pending = false;
    busyButton(button, false);
    const refresh = dashboard.querySelector('[data-action="refresh"]');
    (loadError.hidden ? refresh : document.querySelector("#retry"))?.focus({ preventScroll: true });
  }
}

const statusNames = { open: "Open", claimed: "Claimed", delivered: "Delivered", cancelled: "Cancelled" };

function render() {
  for (const link of document.querySelectorAll(".switch [data-view]")) {
    const active = link.dataset.view === (view === "my-pickups" ? "volunteer" : view);
    if (active) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  const coordinator = view === "coordinator";
  document.body.classList.toggle("desk", previewDesk && coordinator);
  document.title = previewDesk && coordinator ? "Dhaaga | Coordinator" : "Blanket Run";
  const mine = view === "my-pickups";
  document.querySelector("#page-title").textContent = coordinator ? "Coordinator dashboard" : mine ? "My pickups" : "Volunteer pickups";
  document.querySelector("#page-description").textContent = coordinator
    ? "Track donations, shelter requests and volunteer pickups."
    : mine ? "See where to collect each bundle and where to deliver it."
      : "Compare available routes and claim a pickup that works for you.";
  if (!state) return;
  dashboard.innerHTML = coordinator ? (previewDesk ? renderDesk() : renderCoordinator()) : renderVolunteer(mine);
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
    <section class="panel pickup-panel">
      <header class="panel-head">
        <div><h2>Pickup board</h2><p>Assignments from collection points to shelters</p></div>
        <div class="actions">
          <button class="secondary" data-action="schedule">Schedule manually</button>
          <button class="primary ice-button" data-action="planner">${actionLabel("Optimize pickups")}</button>
        </div>
      </header>
      <div class="entry demo-entry"><div><strong>Scheduler demo</strong><span class="entry-note">Compare nearby desks with one depot that has the full request.</span></div>
        <button class="secondary" data-action="scheduler-demo">Try sample plan</button>
      </div>
      ${renderPickups(state.pickups)}
    </section>
    <div class="grid">
      <section class="panel">
        <header class="panel-head"><h2>Collection stock</h2><button class="secondary" data-action="stock">Add stock</button></header>
        ${state.stock.map((stock) => `
          <div class="entry">
            <div><strong>${escapeHtml(stock.location)}</strong><span class="entry-note">${escapeHtml(itemLabel(stock))}</span></div>
            <div class="number"><strong>${stock.available} of ${stock.total}</strong><span class="metric-label">available</span></div>
          </div>`).join("") || '<p class="empty">No collection stock yet.</p>'}
      </section>
      <section class="panel">
        <header class="panel-head"><h2>Shelter requests</h2><button class="secondary" data-action="request">Add request</button></header>
        ${state.requests.map((request) => `
          <div class="entry">
            <div><strong>${escapeHtml(request.shelter)}</strong><span class="entry-note">${escapeHtml(itemLabel(request))}, ${request.reserved} reserved</span>
              ${request.due_date ? `<span class="entry-note">Due ${escapeHtml(request.due_date)}</span>` : ""}</div>
            <div class="number"><strong>${request.delivered} of ${request.needed}</strong><span class="metric-label">delivered</span></div>
          </div>`).join("") || '<p class="empty">No open shelter requests yet.</p>'}
      </section>
    </div>`;
}

function stat(label, value) {
  return `<div class="stat"><span>${label}</span><strong>${value}</strong></div>`;
}

function renderVolunteer(mine) {
  const available = state.pickups.filter(({ status }) => status === "open")
    .sort((a, b) => Number(Boolean(b.needed_today)) - Number(Boolean(a.needed_today)) ||
      (volunteerRoutes(a)[0].total ?? Infinity) - (volunteerRoutes(b)[0].total ?? Infinity));
  const claimed = state.pickups.filter((pickup) => pickup.volunteer === volunteer && pickup.status === "claimed");
  const delivered = state.pickups.filter((pickup) => pickup.volunteer === volunteer && pickup.status === "delivered").reverse();
  return `
    <nav class="volunteer-nav" aria-label="Volunteer pages">
      <a href="?view=volunteer" data-view="volunteer" ${mine ? "" : 'aria-current="page"'}>Find pickups <span>${available.length}</span></a>
      <a href="?view=my-pickups" data-view="my-pickups" ${mine ? 'aria-current="page"' : ""}>My pickups <span>${claimed.length}</span></a>
    </nav>
    <div class="volunteer-bar">
      <label for="volunteer">Demo volunteer
      <select id="volunteer">${volunteers.map((name) => `<option ${name === volunteer ? "selected" : ""}>${name}</option>`).join("")}</select></label>
      <label for="starting-area">Starting area
      <select id="starting-area">${(state.startingAreas || []).map(({ name }) => `<option ${name === startingArea ? "selected" : ""}>${escapeHtml(name)}</option>`).join("")}</select></label>
      <small>Sample travel times</small>
    </div>
    ${mine ? renderMyPickups(claimed, delivered) : `
    <section class="panel pickup-panel">
      <header class="panel-head"><h2>Available pickups</h2><button class="secondary" data-action="refresh">Refresh</button></header>
      ${available.length ? available.map((pickup) => renderPickupOffer(pickup, available)).join("")
        : '<p class="empty">All available pickups have been claimed. Refresh to check for new ones.</p>'}
    </section>`}`;
}

function renderPickupOffer(pickup, available) {
  const routes = volunteerRoutes(pickup);
  const comparable = routes.filter((route) => Number.isInteger(route.approach));
  const closest = comparable.length > 1 ? Math.min(...comparable.map(({ approach }) => approach)) : null;
  const count = (entry) => (entry.items || [entry]).reduce((sum, { quantity }) => sum + quantity, 0);
  const mostItems = available.length > 1 && available.every((entry) => count(entry) <= count(pickup));
  return `<article class="pickup-offer">
    <header class="offer-head">
      <div><h3>${escapeHtml(pickup.shelter)}</h3>
        <p class="bundle-summary">${(pickup.items || [pickup]).map(bundleLine).join(", ")}</p></div>
      <div class="pickup-tags offer-tags">
        ${pickup.needed_today ? pickupTag("Needed today", "At least one item in this bundle is due today, Delhi time.", "urgent") : ""}
        ${pickup.completes_request ? pickupTag("Completes the request", "This bundle covers every item the shelter is still waiting for.") : ""}
        ${mostItems ? pickupTag("Most items", "This bundle has the highest item count among available pickups.", "claimed") : ""}
      </div>
    </header>
    <ul class="offer-routes" aria-label="Collection points for ${escapeHtml(pickup.shelter)}">
      ${routes.map((route, index) => `<li class="offer-route">
        <div class="route-place"><strong>${escapeHtml(route.location)}</strong>
          ${route.weight_grams ? `<span class="entry-note">About ${kilograms.format(route.weight_grams / 1000)} kg</span>` : ""}
          ${route.easy_to_carry ? pickupTag("Easy to carry", "All item weights are known and the bundle is estimated at 5 kg or less.") : ""}
        </div>
        <div class="route-estimate">${renderRouteTime(route, index === 0 && comparable.length > 1, route.approach === closest)}</div>
        <div class="route-action">${pickupActions(pickup, route.location)}</div>
      </li>`).join("")}
    </ul>
  </article>`;
}

function renderMyPickups(claimed, delivered) {
  return `
    <section class="panel pickup-panel">
      <header class="panel-head"><div><h2>In progress</h2><p>Collect the bundle, then take it to the shelter.</p></div>
        <button class="secondary" data-action="refresh">Refresh</button></header>
      ${claimed.length ? claimed.map(renderItinerary).join("") : `
        <div class="empty volunteer-empty"><p>You have no pickups in progress.</p>
          <a class="text-action" href="?view=volunteer" data-view="volunteer">Find an available pickup</a></div>`}
    </section>
    ${delivered.length ? `<details class="panel pickup-history">
      <summary>Delivered pickups (${delivered.length})</summary>
      ${delivered.map((pickup) => `<div class="entry"><div><strong>${escapeHtml(pickup.shelter)}</strong>
        <span class="entry-note">Collected from ${escapeHtml(pickup.location)}</span>
        <span class="entry-note">${(pickup.items || [pickup]).map(bundleLine).join(", ")}</span></div>
        <span class="badge delivered">Delivered</span></div>`).join("")}
    </details>` : ""}`;
}

function renderItinerary(pickup) {
  const route = timeFromStartingArea(pickup);
  const estimate = route.total ? `${route.total} min from ${escapeHtml(startingArea)}`
    : pickup.minutes ? `${pickup.minutes} min from the collection point, including handling` : "Time estimate unavailable";
  return `<article class="itinerary ${confirmedPickup === pickup.id ? "confirmed-cell" : ""}">
    <div class="itinerary-summary"><strong>${estimate}</strong>
      ${pickup.needed_today ? pickupTag("Needed today", "At least one item in this bundle is due today, Delhi time.", "urgent") : ""}</div>
    <dl class="itinerary-stops">
      <div><dt>Collect at</dt><dd>${escapeHtml(pickup.location)}</dd></div>
      <div><dt>Deliver to</dt><dd>${escapeHtml(pickup.shelter)}</dd></div>
    </dl>
    <ul class="itinerary-bundle" aria-label="Items to carry">${(pickup.items || [pickup]).map((line) => `<li>${bundleLine(line)}</li>`).join("")}</ul>
    <div class="actions">${pickupActions(pickup, pickup.location)}</div>
  </article>`;
}

function volunteerRoutes(pickup) {
  return [{ location: pickup.location, minutes: pickup.minutes,
    weight_grams: pickup.weight_grams, easy_to_carry: pickup.easy_to_carry },
    ...(pickup.routeOptions || [])].map(timeFromStartingArea)
    .sort((a, b) => (a.total ?? Infinity) - (b.total ?? Infinity) ||
      (a.minutes ?? Infinity) - (b.minutes ?? Infinity)).slice(0, 3);
}

function timeFromStartingArea(route) {
  const area = (state.startingAreas || []).find(({ name }) => name === startingArea);
  const approach = area?.times[route.location];
  return Number.isInteger(approach) && route.minutes ? { ...route, approach, total: route.minutes + approach } : route;
}

function renderPickups(pickups) {
  if (!pickups.length) return '<p class="empty">No pickups to show.</p>';
  return `<div class="table-wrap"><table role="table">
    <thead role="rowgroup"><tr role="row"><th scope="col" role="columnheader">Route</th><th scope="col" role="columnheader">Bundle</th>
      <th scope="col" role="columnheader">Status</th><th scope="col" role="columnheader">Volunteer</th><th scope="col" role="columnheader">Actions</th></tr></thead>
    <tbody role="rowgroup">${pickups.map((pickup) => `
      <tr role="row" data-pickup-row="${escapeHtml(pickup.id)}">
        <td role="cell" class="route"><strong>${escapeHtml(pickup.location)}</strong><small>To ${escapeHtml(pickup.shelter)}</small></td>
        <td role="cell" data-label="Bundle">${(pickup.items || [pickup]).map(bundleLine).join("<br>")}
          ${pickup.minutes ? `<span class="entry-note">${pickup.minutes} min estimated</span>` : ""}</td>
        <td role="cell" data-label="Status" class="${confirmedPickup === pickup.id ? "confirmed-cell" : ""}"><span class="badge ${escapeHtml(pickup.status)}">${escapeHtml(statusNames[pickup.status])}</span></td>
        <td role="cell" data-label="Volunteer">${pickup.volunteer ? escapeHtml(pickup.volunteer) : "Unassigned"}</td>
        <td role="cell"><div class="actions">${pickupActions(pickup, pickup.location)}</div></td>
      </tr>`).join("")}</tbody>
  </table></div>`;
}

function pickupTag(label, explanation, style = "open") {
  return `<button type="button" class="badge badge-help ${style}" data-badge-help="${escapeHtml(explanation)}"
    aria-label="${escapeHtml(label + ": " + explanation)}">${label}</button>`;
}

function renderRouteTime(route, fastest, closest) {
  if (route.total) {
    return `<strong class="trip-time">${route.total} min</strong><span class="entry-note">${route.approach} min to pickup, ${route.minutes} min onward with handling</span>
      <div class="pickup-tags">${fastest ? pickupTag("Fastest for you", "Shortest estimated total time from your starting area, including both travel legs and handling.") : ""}
        ${closest ? pickupTag("Closest pickup", "Shortest estimated trip from your starting area to the collection point.") : ""}</div>`;
  }
  return route.minutes ? `<strong>${route.minutes} min</strong><span class="entry-note">From collection point, incl. handling</span>`
    : '<span class="entry-note">Not estimated</span>';
}

function variantKey({ item, size }) {
  return JSON.stringify([item.toLowerCase(), size || ""]);
}

function itemLabel({ item, size }) {
  return size ? item + " (" + size + ")" : item;
}

function bundleLine({ item, quantity, size }) {
  return `${quantity} × ${escapeHtml(itemLabel({ item, size }))}`;
}

function availableExtras(pickup) {
  return state.requests.filter((request) => request.shelter === pickup.shelter &&
    request.needed > request.reserved + request.delivered).flatMap((request) =>
    state.stock.filter((stock) => stock.location === pickup.location && stock.available > 0 &&
      variantKey(stock) === variantKey(request)).map((stock) => ({
      stock_id: stock.id,
      request_id: request.id,
      item: itemLabel(request),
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
    return `<button class="primary ice-button" data-action="claim" data-id="${id}" data-location="${escapeHtml(location)}"
      aria-label="Claim pickup from ${escapeHtml(location)} for ${escapeHtml(pickup.shelter)}">${actionLabel("Claim")}</button>`;
  }
  if (view === "my-pickups" && pickup.status === "claimed" && pickup.volunteer === volunteer) {
    return `${availableExtras(pickup).length ? `<button class="secondary" data-action="extras" data-id="${id}">Take extra items?</button>` : ""}
      <button class="primary ice-button" data-action="deliver" data-id="${id}">${actionLabel("Confirm delivery", "check")}</button>`;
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
  submitEditor.innerHTML = actionLabel(label);
  saveEditor = save;
  if (!editor.open) editor.showModal();
  if (editorOrigin) {
    const bounds = editor.getBoundingClientRect();
    const x = editorOrigin.left + editorOrigin.width / 2 - bounds.left;
    const y = editorOrigin.top + editorOrigin.height / 2 - bounds.top;
    const fit = (value, max) => Math.max(0, Math.min(max, value));
    editor.style.setProperty("--entry-x", `${fit(x, bounds.width)}px`);
    editor.style.setProperty("--entry-y", `${fit(y, bounds.height)}px`);
    editor.style.setProperty("--entry-dx", `${Math.sign(x - bounds.width / 2) * 10}px`);
    editor.style.setProperty("--entry-dy", `${Math.sign(y - bounds.height / 2) * 9}px`);
  }
  const firstField = fields.querySelector("input, select, button");
  (firstField || document.querySelector("#editor-title")).focus({ preventScroll: true });
}

function clothingField() {
  if (!state.clothingSizes) return "";
  return `<label class="field">Size<select name="size"><option value="">Unsized</option>
    ${state.clothingSizes.map(size => `<option>${escapeHtml(size)}</option>`).join("")}
  </select></label>`;
}

function createStock() {
  openEditor("Add collection stock", field("Collection point", "location") + field("Item", "item") + clothingField() +
    field("Quantity", "total", "number") +
    '<label class="field">Approximate weight per item in grams (optional)<input name="unit_weight_grams" type="number" min="1" max="100000" step="1"></label>',
    "Add stock", ({ unit_weight_grams, ...values }) =>
      change("/stock", { ...values, total: Number(values.total),
        ...(unit_weight_grams ? { unit_weight_grams: Number(unit_weight_grams) } : {}) }, "Stock added."));
}

function createRequest() {
  const row = () => `<div class="request-line">${field("Item", "item")}${clothingField()} ${field("Quantity needed", "needed", "number")}</div>`;
  openEditor("Add shelter request", field("Shelter", "shelter") +
    '<label class="field">Needed by (optional)<input name="due_date" type="date"></label>' +
    (state.clothingSizes ? "<p>Add a separate line for each size. Unsized matches only unsized stock.</p>" : "") +
    `<div id="request-lines">${row()}</div><button class="secondary" id="add-request-line" type="button">Add another item</button>`,
  "Add request", ({ shelter, due_date }) => {
    const items = Array.from(fields.querySelectorAll(".request-line"), (line) => ({
      item: line.querySelector('[name="item"]').value,
      size: line.querySelector('[name=size]')?.value,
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

function planner(preselected = "", previousTimes = []) {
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
      .map((request) => variantKey(request)));
    locations = [...new Set(state.stock.filter((stock) => stock.available > 0 && items.has(variantKey(stock)))
      .map(({ location }) => location))];
    const sample = state.schedulerDemo?.shelter === shelter ? state.schedulerDemo.times : [];
    const savedTimes = shelter === preselected ? previousTimes : [];
    fields.querySelector("#travel-times").innerHTML = shelter ?
      `<p>Enter one-way travel time to this shelter. Each trip also includes 8 minutes for handling.</p>
      ${locations.map((location, index) => field(`${escapeHtml(location)} travel minutes`, `travel-${index}`, "number",
        savedTimes.find((entry) => entry.location === location)?.minutes ??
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
  const before = fields.offsetHeight;
  fields.getAnimations().forEach((animation) => animation.cancel());
  document.querySelector("#editor-title").textContent = "Suggested pickup plan";
  fields.innerHTML = `<p><strong>${escapeHtml(plan.shelter)}</strong></p>
    <p><strong>${plan.covered} of ${plan.covered + plan.shortages.reduce((sum,line)=>sum+line.quantity,0)} requested items covered</strong></p>
    ${!previewDesk ? `<p>${plan.trips.length} ${plan.trips.length === 1 ? "trip" : "trips"} in ${plan.minutes} min</p>` : ""}
    ${previewDesk && plan.trips.length ? `<div class="compare">
      <div>Nearest first <b>${plan.nearest.trips} ${plan.nearest.trips===1?"stop":"stops"} / ${plan.nearest.minutes} min</b></div>
      <div>Suggested <b>${plan.trips.length} ${plan.trips.length===1?"stop":"stops"} / ${plan.minutes} min</b></div>
      <strong>${saved>0?saved+" volunteer-minutes saved":"Both plans take the same time."}</strong>
    </div>` : `<p>Nearest-first: ${plan.nearest.trips} ${plan.nearest.trips === 1 ? "trip" : "trips"} in ${plan.nearest.minutes} min.
      ${saved > 0 ? `This plan saves <strong>${saved} minutes</strong>.` : ""}</p>`}
    ${plan.trips.map((trip) => `<div class="entry"><div><strong>${escapeHtml(trip.location)}</strong>
      <span class="entry-note">${trip.lines.map(bundleLine).join(", ")}</span></div><span>${trip.minutes} min</span></div>`).join("")}
    ${plan.shortages.length ? `<p><strong class="urgent-word">Still needed</strong>: ${plan.shortages.map(bundleLine).join(", ")}</p>` : ""}
    ${!plan.trips.length ? "<p>No matching stock can be scheduled.</p>" : ""}
    <button class="secondary" id="edit-plan-times" type="button">Edit travel times</button>`;
  fields.querySelector("#edit-plan-times").addEventListener("click", () => {
    if (!pending) planner(criteria.shelter, criteria.times);
  });
  submitEditor.hidden = !plan.trips.length;
  submitEditor.innerHTML = actionLabel("Schedule plan", "check");
  saveEditor = async () => {
    try {
      await change("/plans/confirm", { ...criteria, token: plan.token },
        `${plan.trips.length === 1 ? "One bundled pickup" : `${plan.trips.length} pickups`} scheduled.`);
    } catch (error) {
      if (error.status === 409) {
        await load();
        if (state.requests.some((request) => request.shelter === criteria.shelter &&
          request.needed > request.reserved + request.delivered)) {
          planner(criteria.shelter, criteria.times);
        } else {
          editor.close();
          showFeedback(error.message, true);
          feedback.focus();
          return false;
        }
      }
      throw error;
    }
  };
  if (!reducedMotion.matches && window.innerWidth > 760) {
    const after = fields.offsetHeight;
    fields.animate([{ height: `${before}px`, overflow: "clip" }, { height: `${after}px`, overflow: "clip" }],
      { duration: 200, easing: "cubic-bezier(.22,.72,.32,1)" });
  }
  document.querySelector("#editor-title").focus({ preventScroll: true });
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
  const matches = (record, request) => variantKey(record) === variantKey(request);
  const stock = state.stock.filter((record) => record.available > 0 &&
    requests.some((request) => matches(record, request)));
  if (!stock.length || !requests.length) {
    showFeedback("A pickup needs available stock that matches an unfulfilled shelter request.", true);
    return;
  }
  openEditor("Schedule pickup",
    selectField("Collection stock", "stock_id", stock.map((record) => ({
      id: record.id, text: `${record.location} (${record.available} ${itemLabel(record)} available)`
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
      text: `${request.shelter} (${request.needed - request.reserved - request.delivered} ${itemLabel(request)} unallocated)`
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

async function change(path, body, message, pickupId, nextView) {
  state = await api(path, body);
  if (nextView && view === "volunteer") setView(nextView);
  confirmedPickup = pickupId;
  render();
  confirmedPickup = undefined;
  showFeedback(message, false, true);
}

async function volunteerAction(button) {
  const { action, id, location } = button.dataset;
  pending = true;
  busyButton(button, true);
  const name = volunteer;
  try {
    await change(`/pickups/${encodeURIComponent(id)}/${action}`, { volunteer: name, ...(location ? { location } : {}) },
      action === "claim" ? `Pickup claimed by ${name}.` : "Delivery confirmed.", id,
      action === "claim" ? "my-pickups" : undefined);
    feedback.focus({ preventScroll: true });
  } catch (error) {
    await load();
    showFeedback(error.message, true);
    feedback.focus({ preventScroll: true });
  } finally {
    pending = false;
    busyButton(button, false);
  }
}

document.addEventListener("click", (event) => {
  const link = event.target.closest("a[data-view]");
  if (!link || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  if (pending || link.dataset.view === view) return;
  setView(link.dataset.view);
  showFeedback();
  render();
  document.querySelector("#page-title").focus();
});

window.addEventListener("popstate", () => {
  view = viewFromUrl();
  showFeedback();
  render();
});

dashboard.addEventListener("change", (event) => {
  if (event.target.id === "volunteer") {
    if (pending) {
      event.target.value = volunteer;
      return;
    }
    volunteer = event.target.value;
    preference("blanket-run-volunteer", volunteer);
    showFeedback();
    render();
    document.querySelector("#volunteer").focus();
  }
  if (event.target.id === "starting-area") {
    startingArea = event.target.value;
    preference("blanket-run-starting-area", startingArea);
    render();
    document.querySelector("#starting-area").focus();
  }
});

dashboard.addEventListener("click", (event) => {
  const button = event.target.closest("[data-action]");
  if (!button || pending) return;
  editorOrigin = button.getBoundingClientRect();
  const { action, id } = button.dataset;
  const commands = {
    stock: createStock,
    request: createRequest,
    schedule: schedulePickup,
    planner: () => planner(button.dataset.shelter || ""),
    section: () => selectDeskSection(id),
    filter: () => selectDeskSection("pickups", id),
    "scheduler-demo": schedulerDemo,
    refresh: () => refreshBoard(button),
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
  busyButton(submitEditor, true);
  const editTimes = fields.querySelector("#edit-plan-times");
  if (editTimes) editTimes.disabled = true;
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
    busyButton(submitEditor, false);
    if (editTimes?.isConnected) editTimes.disabled = false;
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

document.querySelector("#retry").addEventListener("click", (event) => refreshBoard(event.currentTarget));
render();
load();
