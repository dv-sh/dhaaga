// Opt-in desktop workspace. The planner, mutations and volunteer board share the existing API.
const previewDesk = new URLSearchParams(location.search).has("desk");
const sections = { overview: "Overview", requests: "Requests", stock: "Inventory", pickups: "Pickups" };
let section = "overview";
let pickupFilter = "all";

function setDeskLight() {
  const hour = Number(new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata", hour: "2-digit", hourCycle: "h23"
  }).format(new Date()));
  document.body.dataset.phase = hour >= 18 || hour < 6 ? "night" : hour >= 16 ? "dusk" : "mist";
  document.querySelector(".desk-art").src="delhi.svg#"+document.body.dataset.phase+"-still";
}
if (previewDesk) {
  setDeskLight();
  setInterval(setDeskLight, 60000);
}

function demandGroups() {
  const groups = new Map();
  for (const row of state.requests) {
    if (!groups.has(row.shelter)) groups.set(row.shelter, []);
    groups.get(row.shelter).push(row);
  }
  return [...groups].map(([shelter, lines]) => {
    const needs = new Map();
    const pendingLines = lines.filter(r => r.needed > r.delivered + r.reserved);
    for (const line of pendingLines) {
      const key = variantKey(line);
      const entry = needs.get(key) || { ...line, quantity: 0 };
      entry.quantity += line.needed - line.delivered - line.reserved;
      needs.set(key, entry);
    }
    const shortages = [];
    let waiting = 0;
    for (const [key, line] of needs) {
      const supply = state.stock.reduce((n, item) => n + (variantKey(item) === key ? item.available : 0), 0);
      waiting += line.quantity;
      if (supply < line.quantity) shortages.push({ ...line, quantity: line.quantity - supply });
    }
    const short = shortages.reduce((n, line) => n + line.quantity, 0);
    const due = pendingLines.map(r => r.due_date).filter(Boolean).sort()[0];
    return { priority: pendingLines.some(r=>r.priority), shelter, lines, waiting, short, shortages, due, needs: [...needs.values()] };
  }).sort((a,b) => Number(b.priority)-Number(a.priority) || (a.due || "9999").localeCompare(b.due || "9999") || b.waiting - a.waiting);
}

function demandRow(group, detailed) {
  const { shelter, lines, waiting, short, shortages, due, needs } = group;
  const canPlan = waiting > short;
  const content = detailed ? lines.map(r => `<span class="entry-note">${escapeHtml(itemLabel(r))} — ${r.delivered} delivered, ${r.reserved} set aside of ${r.needed} requested${r.due_date ? ", due " + escapeHtml(r.due_date) : ""}</span>`).join("") :
    `<span class="entry-note">${needs.map(bundleLine).join(", ")}</span>`;
  return `<div class="demand-row">
    <div><strong>${escapeHtml(shelter)}</strong>${group.priority?'<span class="urgent-word"> High priority</span>':""}${content}
      ${due && !detailed ? `<span class="urgent-word">Due ${escapeHtml(due)}</span>` : ""}
    </div>
    <div>${short ? `<strong class="urgent-word">Short by ${short}</strong><span class="entry-note">${shortages.map(bundleLine).join(", ")}</span>` :
      waiting ? `<strong>${waiting} to plan</strong><span class="entry-note">Stock available</span>` :
      lines.some(r=>r.reserved) ? "All remaining items set aside" : "Delivered"}</div>
    ${!waiting ? "" : canPlan ?
      `<button class="secondary" data-action="planner" data-shelter="${escapeHtml(shelter)}">${short ? "Plan available" : "Plan pickup"}</button>` :
      '<button class="secondary" data-action="stock">Add stock</button>'}
  </div>`;
}

function driveProgress() {
  const sum = field => state.requests.reduce((n,r)=>n+r[field],0);
  const total = sum("needed"), delivered = sum("delivered"), reserved = sum("reserved");
  const counts = [delivered, reserved, total-reserved-delivered];
  const names = ["Delivered", "Set aside for pickup", "Waiting for a plan"];
  return `<aside class="drive-summary">
    <h2>Drive progress</h2>
    <p><b>${delivered}</b> of ${total} requested items delivered</p>
    <div class="weave" aria-hidden="true">${counts.map(n=>`<i style="width:${100*n/(total||1)}%"></i>`).join("")}</div>
    ${names.map((name,i)=>`<div class="summary-line"><i></i>${name}<strong>${counts[i]}</strong></div>`).join("")}
  </aside>`;
}

function deskPickups(overview) {
  const rows = state.pickups.filter(p=>overview ? ["open","claimed"].includes(p.status) :
    pickupFilter==="all" || p.status===pickupFilter);
  const filters = Object.entries({all:"All",...statusNames}).map(([key,label])=>
    `<button class="filter" data-action="filter" data-id="${key}" aria-pressed="${key===pickupFilter}">${label}</button>`).join("");
  return `<section class="pickup-sheet"><div class="desk-head"><h2>${overview?"Active pickups":"Pickup board"}</h2>
    ${overview?'<button data-action="section" data-id="pickups" class="text-link">View all pickups</button>':
      '<button class="secondary" data-action="schedule">Schedule manually</button>'}</div>
    ${overview?"":`<div class="filters">${filters}</div>`}
    ${renderPickups(rows)}</section>`;
}

function renderDesk() {
  const groups = demandGroups();
  const waiting = groups.filter(g=>g.waiting);
  const headings = {overview:"Delhi winter drive",requests:"Shelter requests",stock:"Collection stock",pickups:"Pickup coordination"};
  const count = waiting.length;
  document.querySelector("#page-title").textContent = headings[section];
  document.querySelector("#page-description").textContent = count ?
    count+" shelter"+(count===1?" needs":"s need")+" a pickup plan." : "All current requests have pickups or deliveries.";
  const tabs = Object.entries(sections).map(([key,label])=>
    `<button data-action="section" data-id="${key}" aria-pressed="${key===section}">${label}</button>`).join("");
  const queue = section==="overview"?waiting:groups;
  const demand = `<section class="requests"><div class="desk-head"><h2>${section==="overview"?"Needs attention":"Requests by shelter"}</h2>
      <button class="secondary" data-action="request">${actionLabel("Add request")}</button></div>
    ${queue.map(g=>demandRow(g,section==="requests")).join("") || '<p class="empty">No requests waiting for a plan.</p>'}
    ${queue.some(g=>g.waiting)?'<p class="desk-note">Availability is checked per shelter. Scheduling reserves the stock.</p>':""}</section>`;
  const inventory = section!=="stock" ? "" : `<section><div class="desk-head"><h2>${state.stock.reduce((n,s)=>n+s.available,0)} items available</h2>
      <button class="secondary" data-action="stock">${actionLabel("Add stock")}</button></div>
      <table><thead><tr><th>Collection point</th><th>Item</th><th>Age group</th><th>Available</th><th>Total</th></tr></thead><tbody>
      ${state.stock.map(s=>`<tr><td><strong>${escapeHtml(s.location)}</strong></td><td>${escapeHtml(s.item)}</td><td>${escapeHtml(s.size||"—")}</td><td>${s.available}</td><td>${s.total}</td></tr>`).join("")}
      </tbody></table></section>`;
  const overview = section!=="overview" ? "" : `<div class="overview-split">${demand}${driveProgress()}</div>${deskPickups(true)}`;
  const demo = !state.schedulerDemo || waiting.some(g=>g.shelter===state.schedulerDemo.shelter);
  return `<div class="desk-tools"><nav aria-label="Drive sections">${tabs}</nav>
    <div class="actions"><button class="text-link" data-action="refresh">Refresh</button>
    <button class="primary" data-action="planner">Optimize pickups</button></div></div>
    ${section==="overview"?overview:section==="requests"?demand:section==="stock"?inventory:deskPickups(false)}
    ${demo?`<div class="demo-strip">Compare a single depot with multiple nearby stops.<button class="text-link" data-action="scheduler-demo">Try sample plan</button></div>`:""}`;
}

function selectDeskSection(next, filter="all") {
  section=next;
  pickupFilter=filter;
  showFeedback();
  render();
  dashboard.querySelector(filter==="all"?'.desk-tools [aria-pressed="true"]':'.filters [aria-pressed="true"]')?.focus({preventScroll:true});
}
