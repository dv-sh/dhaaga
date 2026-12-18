"use strict";

const badgeTooltip = document.querySelector("#badge-tooltip");
let activeBadge;
let pinnedBadge;
let hideTimer;

function positionBadgeTooltip() {
  if (!activeBadge) return;
  const bounds = activeBadge.getBoundingClientRect();
  if (!activeBadge.isConnected || bounds.bottom < 0 || bounds.top > window.innerHeight) {
    hideBadgeTooltip();
    return;
  }
  const gap = 8;
  const width = badgeTooltip.offsetWidth;
  const height = badgeTooltip.offsetHeight;
  const left = Math.max(gap, Math.min(bounds.left, document.documentElement.clientWidth - width - gap));
  const top = bounds.bottom + height + gap <= window.innerHeight
    ? bounds.bottom + gap
    : Math.max(gap, bounds.top - height - gap);
  badgeTooltip.style.left = `${left}px`;
  badgeTooltip.style.top = `${top}px`;
}

function showBadgeTooltip(badge) {
  clearTimeout(hideTimer);
  if (activeBadge !== badge) pinnedBadge = undefined;
  activeBadge = badge;
  badgeTooltip.textContent = badge.dataset.badgeHelp;
  badgeTooltip.hidden = false;
  positionBadgeTooltip();
}

function hideBadgeTooltip() {
  clearTimeout(hideTimer);
  activeBadge = undefined;
  pinnedBadge = undefined;
  badgeTooltip.hidden = true;
}

function queueHide() {
  if (!activeBadge || pinnedBadge === activeBadge || document.activeElement === activeBadge) return;
  clearTimeout(hideTimer);
  hideTimer = setTimeout(hideBadgeTooltip, 180);
}

document.addEventListener("pointerover", (event) => {
  const badge = event.target.closest("[data-badge-help]");
  if (event.pointerType !== "touch" && badge && !badge.contains(event.relatedTarget)) showBadgeTooltip(badge);
});
document.addEventListener("pointerout", (event) => {
  if (activeBadge?.contains(event.target) && !activeBadge.contains(event.relatedTarget)) queueHide();
});
badgeTooltip.addEventListener("pointerenter", () => clearTimeout(hideTimer));
badgeTooltip.addEventListener("pointerleave", queueHide);

document.addEventListener("focusin", (event) => {
  const badge = event.target.closest("[data-badge-help]");
  if (badge) showBadgeTooltip(badge);
  else if (!badgeTooltip.contains(event.target)) hideBadgeTooltip();
});

document.addEventListener("click", (event) => {
  const badge = event.target.closest("[data-badge-help]");
  if (badge && pinnedBadge === badge) hideBadgeTooltip();
  else if (badge) {
    showBadgeTooltip(badge);
    pinnedBadge = badge;
  } else if (!badgeTooltip.contains(event.target)) hideBadgeTooltip();
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && activeBadge) {
    event.preventDefault();
    hideBadgeTooltip();
  }
});

window.addEventListener("resize", positionBadgeTooltip);
// Capture scrolls inside the table as well as page scrolls.
document.addEventListener("scroll", positionBadgeTooltip, { capture: true, passive: true });
new MutationObserver(() => {
  if (activeBadge && !activeBadge.isConnected) hideBadgeTooltip();
}).observe(document.querySelector("#dashboard"), { childList: true });
