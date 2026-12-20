# Dhaaga design system

Dhaaga coordinates winter donations in Delhi. Its recurring thread connects a pickup to a shelter. Volunteers see the thread as a route and earn pieces of the community quilt. Coordinators see the same idea as a woven breakdown of the drive.

## Surfaces

| Surface | Entry point | Data |
| --- | --- | --- |
| Account drive | /drive.html | Authenticated pilot, sample and registered groups |
| Volunteer design study | /concepts.html#dhaaga | Local sample routes, reset on reload |
| Coordinator desktop preview | /?desk | Working API, shared with the original app |
| Existing volunteer workflow | /?desk&view=volunteer | Working API, existing design |

The coordinator preview is opt-in. The original dashboard remains at /. Use the same API origin for operating the drive. Sample volunteer actions in the design study cannot affect reservations.

## Route and account feedback

The drive uses one continuous thread with numbered collection knots, a house for the destination and checks for completed stops. Claiming draws the thread across the ticket. Trip details use the same path vertically. Keep quantities ahead of the stop list. The volunteer handoff stays visibly pending until the centre verifies it. Use the status message for small changes and preserve the route for major changes. Respect reduced motion.

The avatar opens account settings and sign-out. Refresh and appearance share the header tool group. Account preferences do not store device coordinates.

## Colour and light

The header sun and moon control overrides the palette across pages. Winter artwork retains Delhi time. Use shared appearance tokens. Refresh feedback appears in a top-centre status message for 1.9 seconds. Decorative motion respects the system reduced-motion preference. Claimed trips use a stitched strip and timeline. Empty lists use a parcel outline and a single next action.

Use web/theme.css for the common palette. Apply the phase to the body using Delhi time. Mist runs from 06:00 until 16:00, sunset until 18:00 and night until 06:00. The volunteer study also allows a manual override.

| Role | Winter mist | Sunset | Nightfall |
| --- | --- | --- | --- |
| Canvas | #f1f4ee | #fff0e4 | #171929 |
| Primary text | #183f37 | #4d2430 | #fff1dc |
| Secondary text | #435c56 | #67433f | #d2c5d5 |
| Action | #155443 | #7d3130 | #ffbd75 |
| On action | #ffffff | #ffffff | #322032 |
| Thread | #bc3d1c | #992815 | #ff9978 |
| Urgency | #a4311c | #89261b | #ffac91 |

Use text to communicate deadlines, shortages and status. The progress weave has a corresponding numerical legend. Keep the illustration small and still on the coordinator desk. Reserve ambient motion for the volunteer experience.

## Layout and type

Desktop is the design target. Use a centred 1150–1160 px content area, 44 px minimum controls and a 4 px spacing scale. Use 8–12 px between related elements, 16–20 px inside rows and 28–32 px between work areas. Keep names and sizes legible and status words whole. Use Georgia bold for the wordmark and large headings. Use local Source Sans 3 for controls, totals and supporting text, with tabular numerals for operational comparisons.

## Interaction rules

- Lead discovery with pickup location, destination, total time and load. Show exact size quantities in details. Keep the primary action close to the route.
- A claim ticket confirms the destination and links directly to the new assignment. Do not advance the volunteer through collection and delivery automatically.
- Cancellation requires a continuous two-second hold. Delivery allows a deliberate swipe or a hold alternative. See web/controls.js for the projection and cancellation rules.
- Show new stitches together on the next quilt visit. Completed artwork stays available. Keep personal badge collections and public thank-you notes out of the interface.
- Use small press feedback, origin-aware dialog entry and a single confirmation pulse. Respect reduced motion and the volunteer pause control. Use real wait states for skeletons. Never delay a completed operation to finish an animation.
- For API actions, show confirmation only after success. Preserve editable inputs on errors. Give keyboard users the same destinations and clear focus.

## Coordinator decisions

The overview answers which shelters need planning, which items are reserved and which pickups need volunteers. Requests group by shelter, with the earliest outstanding deadline first. Check quantities by item and exact size. Availability is advisory per shelter because multiple requests can compete for the same stock. The server validates the preview token when scheduling.

Delivered, reserved and unplanned quantities partition the original demand. Do not sum all unfulfilled demand as an inventory shortage. Show how many items a plan covers and compare its volunteer-minutes with nearest-first before committing.

## Verification

Check both data-empty and populated states, exact size mismatches, partial stock, multiple requests for the same item, stale plans and repeated claims. Exercise keyboard focus, all three phases and long place names. Run node --test for the workflow suite. Keep API-backed tests isolated from the active demo.
