# How Dhaaga plans a delivery

## Try a decision in the Delhi pilot

Open [the drive](http://localhost:3008/drive.html), choose **Volunteer as Dev**, keep Saket as the starting area and open the Saket trip. Expand the contact at each end. Select the optional Malviya Nagar stop and watch the collection list, times and final handoff change. Toggle it off to compare.

| Plan from Saket | What Green Park receives | Estimated volunteer time |
| --- | --- | --- |
| Saket alone | 5 adult jackets, high priority | 24 min |
| Malviya Nagar alone | 4 children's caps and 7 children's socks | 24 min |
| Both as separate runs | All 16 items | 48 min total across two volunteers |
| Saket then Malviya Nagar then Green Park | All 16 items | 30 min for one volunteer |

The last option adds six minutes for Dev. It saves an estimated 18 volunteer minutes if both people would start in Saket. Two volunteers leaving together could finish earlier by the clock. One trip uses less combined effort. An urgent delivery with a hard deadline could justify sending both.

Claiming the direct trip leaves the second collection free for someone else. After claiming, look in **My pickups**. A new offer can appear when you refresh, even after you collect the jackets. You can skip an accepted extra stop after the first collection and before collecting the extra items. Only those extra items return to availability. Try a separate browser tab as Tara or Green Park and refresh to see which items remain.

## What the original coordinator planned

The public coordinator at /?desk uses [scheduler.js](app/scheduler.js) and [workflow.js](app/workflow.js). It answers “Which collection points should we send volunteers to for this shelter?” The account pilot answers “Which useful trip can I take from here now?” These use separate records. A coordinator booking does not appear in the pilot.

1. **Count unmet demand.** For every request line, subtract delivered and reserved quantities from the requested total. Five requested, one received and two on the way leaves two to find. The item name ignores case. Age group must match exactly. An ungrouped blanket is a separate variant. The current version puts high-priority lines first when allocating.
2. **Find possible sources.** Ignore empty stock and items the shelter does not need. Group remaining stock by collection point. The coordinator supplies estimated minutes from each point to the shelter.
3. **Build a comparison.** Visit points in ascending travel time, allocating as much as possible to matching requests. Charge each used point its travel time plus eight minutes for handoffs. Different items from that point travel together. Each used point represents a separate trip.
4. **Try alternative combinations.** For up to 12 matching points, the planner tries every nonempty subset, at most 4,095. It allocates within each subset in the same nearest-first order. It compares plans by most units covered, then fewest combined volunteer minutes, then fewest trips. Shortages remain visible. This is exhaustive over subsets under that allocation rule. It does not search all stop orders or assign a fleet.
5. **Check before booking.** Preview returns a fingerprint of the plan. Confirm recomputes it using current stock and demand. A mismatch requires another preview. A confirmed plan reserves the stock and demand together. A volunteer can claim a bundle and add eligible extras at the same point.

For example, imagine two small points five and six minutes from a shelter with complementary stock. Together they cover all 16 items in (5 + 8) + (6 + 8) = 27 volunteer minutes. A larger point 12 minutes away covers all 16 in 12 + 8 = 20 minutes. The original planner chooses the larger point. It lacks the volunteer's first leg and opening windows, so that conclusion could change for a real volunteer.

## How the account pilot makes a suggestion

[Routing](app/routing.js) works with [accounts, reservations and trips](app/drive.js). Each refresh calculates candidate routes. Selecting an offer does not hold stock. Claiming one does.

- **Start.** A manual area supplies sample coordinates. With permission, the browser requests one device position and reports estimated accuracy. That position is sent to the server for route calculations and excluded from stored trip data. Choose an area to clear it. Centre coordinates are saved. After a collection the last confirmed stop anchors the next estimate. There is no continuous tracking.
- **Match.** For each collection and receiving pair in the same drive, fill matching outstanding lines from available stock. Adults and children never substitute for each other. Direct offers with any urgent units come first, then shorter duration, then larger loads. An urgent trip can outrank a much closer ordinary trip. This is a deliberate simple heuristic.
- **Estimate.** Each leg uses great-circle distance × 1.3 for indirect roads, divided by 20 km/h, rounded up to whole minutes with a one-minute minimum. Add five minutes per collection and three at delivery. The sample direct Saket trip takes 1 + 5 + 15 + 3 = 24 minutes. Traffic, one-way streets and vehicle type are unknown.
- **Check hours.** Use daily Delhi time, including overnight windows. Waiting up to ten minutes for a centre to open is allowed. All planned handoffs must finish by closing. For example, a collection at 17:58 with a five-minute handoff misses an 18:00 close. The separate ten-minute allowance only affects existing trip warnings when that centre opted in. It never creates a new offer. Call ahead when a window is at risk. Recording an actual handoff is still possible.
- **Try one insertion.** For a route A to shelter, try each other collection B between A and the shelter. Subtract A's contribution before packing B, or use the existing reservations for an already claimed trip. Recheck every window, including the final handoff. Reject empty additions and routes adding more than 15 minutes. Prefer more high-priority units, then more extra units per added minute using a minimum denominator of one, then less added time. Show one optional insertion. Reverse order can appear as another direct offer.
- **Protect the transaction.** The server identifies the volunteer from the session, rebuilds the route and checks the quantities and duration again. It validates the optional stop as part of the same write. SQLite takes a write lock with BEGIN IMMEDIATE. The Lambda implementation checks a DynamoDB version and retries conflicts with fresh data up to six times. A competing claim that uses up the same stock invalidates the other preview. Separate available quantities can still support other trips.
- **Follow custody.** Claim subtracts stock and adds reserved demand. A full release reverses both before collection. Each confirmation checks the owner, expected step and stop. The final confirmation moves reserved quantities to delivered. Refresh updates estimated remaining time from the last confirmed stop. Centre dashboards show scheduled arrival times. There is no automatic proof of receipt or live driver feed.

## What I would build next

| Stage | Change | Why it matters |
| --- | --- | --- |
| Onboarding | Verify the centre and volunteers, use a centre-owned or masked phone number and record holiday hours | Volunteer access before claiming currently relies on self-registration |
| Stock | Record packed bags, approximate weight and last physical count | Eleven pairs of socks and eleven blankets impose different burdens |
| Requests | Add a latest useful arrival for each urgent line and age waiting requests | Prevent one urgent request from indefinitely displacing ordinary ones |
| Offer | Ask for travel mode, carrying capacity, time available and optional end destination | Suggest a useful delivery along a planned commute |
| Routing | Use a road travel-time matrix, then compare all candidates against the remaining closing buffer | A short detour in kilometres may cross a congested junction |
| Assignment | Account for overlapping active trips and alternative volunteers, hold a pending claim only briefly | Prevent a volunteer from claiming simultaneous departures and tying up scarce stock |
| Pickup | Let the desk mark bags ready and confirm actual quantity or a shortage | Reopen only missing demand and suggest another source |
| En route | Recheck risk after every handoff, suppress optional stops that threaten urgent deadlines and offer a staffed fallback | Preserve the original promise if a centre closes unexpectedly |
| Delivery | Have the receiving centre confirm a short code and quantities, with discrepancy handling | Distinguish a volunteer report from confirmed receipt |
| Evaluation | Measure urgent units received on time, total volunteer minutes, missed windows and declined detours | Compare against nearest-first on the same scenarios before increasing complexity |

My first experiment would be **deadline-aware detours**. If a shelter needs jackets by 18:00 and the direct handoff ends at 17:51, a six-minute detour leaves three minutes. With a five-minute safety buffer, suppress that suggestion even if the building stays open until 20:00. Test how many urgent handoffs this protects and how many extra items lose a ride. The current pilot checks opening hours only.

Keep the interface factual. Show added minutes, what the volunteer will carry, urgency and a closing warning. Avoid award-style rankings until there is a measurable distinction a volunteer can act on.
