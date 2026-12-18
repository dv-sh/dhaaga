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
let view = "coordinator";
let volunteer = volunteers[0];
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
  if (!Array.isArray(data.pickups) || !Array.isArray(data.stock) || !Array.isArray(data.requests)) {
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
        <button class="primary" data-action="schedule">Schedule pickup</button>
      </header>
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
            <div><strong>${escapeHtml(request.shelter)}</strong><span class="entry-note">${escapeHtml(request.item)} · ${request.reserved} reserved</span></div>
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
      <small>Choose a different volunteer to try a claim from a second tab.</small>
    </div>
    <section class="panel">
      <header class="panel-head"><div><h2>Available and assigned pickups</h2></div><button class="secondary" data-action="refresh">Refresh</button></header>
      ${renderPickups(pickups)}
    </section>`;
}

function renderPickups(pickups) {
  if (!pickups.length) return '<p class="empty">No pickups to show.</p>';
  return `<div class="table-wrap"><table>
    <thead><tr><th scope="col">Route</th><th scope="col">Bundle</th><th scope="col">Status</th><th scope="col">Volunteer</th><th scope="col">Actions</th></tr></thead>
    <tbody>${pickups.map((pickup) => `
      <tr>
        <td class="route"><strong>${escapeHtml(pickup.location)}</strong><small>To ${escapeHtml(pickup.shelter)}</small></td>
        <td>${pickup.quantity} × ${escapeHtml(pickup.item)}</td>
        <td><span class="badge ${escapeHtml(pickup.status)}">${escapeHtml(statusNames[pickup.status])}</span></td>
        <td>${pickup.volunteer ? escapeHtml(pickup.volunteer) : "Unassigned"}</td>
        <td><div class="actions">${pickupActions(pickup)}</div></td>
      </tr>`).join("")}</tbody>
  </table></div>`;
}

function pickupActions(pickup) {
  const id = escapeHtml(pickup.id);
  if (view === "coordinator" && ["open", "claimed"].includes(pickup.status)) {
    return `<button class="secondary" data-action="revise" data-id="${id}">Revise</button>
      <button class="danger" data-action="cancel" data-id="${id}">Cancel</button>`;
  }
  if (view === "volunteer" && pickup.status === "open") {
    return `<button class="primary" data-action="claim" data-id="${id}">Claim</button>`;
  }
  if (view === "volunteer" && pickup.status === "claimed" && pickup.volunteer === volunteer) {
    return `<button class="primary" data-action="deliver" data-id="${id}">Confirm delivery</button>`;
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
  submitEditor.textContent = label;
  saveEditor = save;
  editor.showModal();
}

function createStock() {
  openEditor("Add collection stock", field("Collection point", "location") + field("Item", "item") +
    field("Quantity", "total", "number"), "Add stock", (values) =>
      change("/stock", { ...values, total: Number(values.total) }, "Stock added."));
}

function createRequest() {
  openEditor("Add shelter request", field("Shelter", "shelter") + field("Item", "item") +
    field("Quantity needed", "needed", "number"), "Add request", (values) =>
      change("/requests", { ...values, needed: Number(values.needed) }, "Shelter request added."));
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
    selectField("Shelter request", "request_id", []) + field("Quantity", "quantity", "number"), "Schedule pickup",
    (values) => change("/pickups", { ...values, quantity: Number(values.quantity) }, "Pickup scheduled."));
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
  const { action, id } = button.dataset;
  pending = true;
  button.disabled = true;
  const name = volunteer;
  try {
    await change(`/pickups/${encodeURIComponent(id)}/${action}`, { volunteer: name },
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
});

dashboard.addEventListener("click", (event) => {
  const button = event.target.closest("[data-action]");
  if (!button || pending) return;
  const { action, id } = button.dataset;
  const commands = {
    stock: createStock,
    request: createRequest,
    schedule: schedulePickup,
    refresh: load,
    revise: () => editPickup(action, id),
    cancel: () => editPickup(action, id),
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
    await saveEditor(Object.fromEntries(new FormData(editorForm)));
    editor.close();
    feedback.focus();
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
