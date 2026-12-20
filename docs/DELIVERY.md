# How Dhaaga plans a delivery

## Try a route

At /drive.html, try Saket to Connaught Place and search without logging in. The result gives up to three matching trips without exposing private trip details. Sign in or register to see current matches. The search is rechecked and never reserves stock. Sample and registered trips are separate. The sample option hides personal details from demo centres.

Open **Your load** before claiming. Choose two of five jackets. Three remain in stock and another volunteer can claim them. Optional stops have independent quantities. Each visited collection must contribute at least one item. If two were reserved but only one is physically present, report one at collection. That missing item reopens demand without creating imaginary stock.

## Simulation

Open **Compare routes** in the footer or run `node app/simulation.js 42 40` for seed 42 and 40 waves. Each independent synthetic wave has five travellers, six collection points, four shelters and eight distinct item lots. The planner evaluates all candidates at 16:00 IST using a fixed simulated date. All algorithms see the same stock, opening hours, journey budgets and deadlines. A lot has a unique source. Volunteers take at most one trip and always complete accepted assignments. No real account data is read or modified.

- Nearest takes the closest eligible first stop in volunteer order, breaking ties by added minutes. It does not add stops.
- Dhaaga takes the first available recommendation in volunteer order, accepting the optional stop when available.
- Batch uses dynamic programming over the set of assigned lots to jointly assign the five volunteers. It maximizes urgent units, then total units, then minimizes added minutes. It can choose direct or combined trips. It runs only in the simulator.

Unfilled urgent lines count as missed deadlines. Total minutes to handoff exclude the trip onward. Added minutes include onward travel minus each traveller’s original journey. These estimates do not measure actual traffic, refusals or partial loads.

### What the three methods did

Test 42 uses 200 volunteers in 40 groups. Of the 1,578 items requested, 484 were urgent. Urgent items are included in the total.

| Result | Nearest first | Dhaaga | Group plan |
| :--- | ---: | ---: | ---: |
| Urgent items on time | 174 | 267 | 288 |
| All items delivered | 717 | 716 | 912 |
| Trips | 143 | 143 | 147 |
| Trips with an extra stop | 0 | 3 | 19 |
| Extra minutes across all trips | 3,532 | 3,658 | 4,060 |

Dhaaga used 126 more minutes across 143 trips. That works out to about 53 seconds per trip. The comparison changes both route ranking and optional stops, so it cannot isolate the effect of either change.

### Repeat the comparison

Run `node scripts/compare.js` from the project root. Across test numbers 1–100, Dhaaga got 31,061 urgent items there on time, compared with 21,234 for nearest-first. Group planning reached 33,803. These runs all use the same [scenario generator](../app/simulation.js) and [route rules](../app/routing.js). The results tell us how these rules behave under those assumptions. Real volunteers can decline a stop, take fewer items or face traffic.

## Try a decision in the Delhi pilot

Open [the drive](http://localhost:3000/drive.html?local), choose **Volunteer as Dev**, keep Saket as the starting area and open the Saket trip. Expand the contact at each end. Select the optional Malviya Nagar stop and watch the collection list, times and final handoff change. Toggle it off to compare.

| Plan from Saket | What Green Park receives | Estimated volunteer time |
| --- | --- | --- |
| Saket alone | 5 adult jackets, high priority | 24 min |
| Malviya Nagar alone | 4 children's caps and 7 children's socks | 24 min |
| Both as separate runs | All 16 items | 48 min total across two volunteers |
| Saket then Malviya Nagar then Green Park | All 16 items | 30 min for one volunteer |

The last option adds six minutes for Dev. It saves an estimated 18 volunteer minutes if both people would start in Saket. Two volunteers leaving together could finish earlier by the clock. One trip uses less combined effort. An urgent delivery with a hard deadline could justify sending both.

Claiming the direct trip leaves the second collection free for someone else. After claiming, check **Current trip**. A new offer can appear when you refresh, even after you collect the jackets. You can skip an accepted extra stop after the first collection and before collecting the extra items. Only those extra items return to availability. Try a separate browser tab as Tara or Green Park and refresh to see which items remain.

## Deliver on my way

Choose **Deliver on my way** and enter a starting point and destination. Added time is the estimated journey with a delivery minus the journey without it. From Saket to Connaught Place, for example, a 48-minute direct journey becomes 57 minutes with a stop at Green Park. The simulator varies travel modes and time limits internally. The live form asks for locations only.

Set **Deliver by** on a receiving centre request in Delhi time. A direct handoff must finish before or at that time. Optional insertions must leave at least five minutes on all included deadlines. A later change can flag an active trip as at risk. An expired line stays visible to the centre for extension. Routing uses planned travel, not measured delay since departure.

## Custody and exceptions

- Each registered volunteer needs a primary mobile and can add a different alternate. Participating centres see contacts during active and pending handoffs, along with their scheduled ETA. Pickup confirmations recalculate future arrival times. Refresh the other tab to see changes.
- All trips start now, so one active claim is allowed. The dashboard prompts after ten minutes without a first pickup. The reminder is in-app only. There is no unattended cancellation or expiry. Release is possible before collection.
- Edit each count before confirming collection. A shortage removes phantom stock and reopens unmet demand in the same write. Collect zero across the entire trip and it closes without delivery. A direct trip can suggest a replacement stop. If a second stop is already scheduled, matching stock there can be added explicitly. Try adding two adult jackets at Malviya Nagar after claiming both stops, then collect three of five at Saket. No third stop is inserted.
- Choose **Mark delivered** at the final stop. Supplies stay reserved until the assigned donation centre reviews the list and confirms it. The volunteer may take another trip while awaiting receipt. The centre can leave a mismatch pending and call the volunteer. Formal disputes and partial receipt adjustments remain open work.

## What the original coordinator planned

The public coordinator at /?desk uses [scheduler.js](../app/scheduler.js) and [workflow.js](../app/workflow.js). It answers “Which collection points should we send volunteers to for this shelter?” The account pilot answers “Which useful trip can I take from here now?” These use separate records. A coordinator booking does not appear in the pilot.

1. **Count unmet demand.** For every request line, subtract delivered and reserved quantities from the requested total. Five requested, one received and two on the way leaves two to find. The item name ignores case. Age group must match exactly. An ungrouped blanket is a separate variant. The current version puts high-priority lines first when allocating.
2. **Find possible sources.** Ignore empty stock and items the shelter does not need. Group remaining stock by collection point. The coordinator supplies estimated minutes from each point to the shelter.
3. **Build a comparison.** Visit points in ascending travel time, allocating as much as possible to matching requests. Charge each used point its travel time plus eight minutes for handoffs. Different items from that point travel together. Each used point represents a separate trip.
4. **Try alternative combinations.** For up to 12 matching points, the planner tries every nonempty subset, at most 4,095. It allocates within each subset in the same nearest-first order. It compares plans by most units covered, then fewest combined volunteer minutes, then fewest trips. Shortages remain visible. This is exhaustive over subsets under that allocation rule. It does not search all stop orders or assign a fleet.
5. **Check before booking.** Preview returns a fingerprint of the plan. Confirm recomputes it using current stock and demand. A mismatch requires another preview. A confirmed plan reserves the stock and demand together. A volunteer can claim a bundle and add eligible extras at the same point.

For example, imagine two small points five and six minutes from a shelter with complementary stock. Together they cover all 16 items in (5 + 8) + (6 + 8) = 27 volunteer minutes. A larger point 12 minutes away covers all 16 in 12 + 8 = 20 minutes. The original planner chooses the larger point. It lacks the volunteer's first leg and opening windows, so that conclusion could change for a real volunteer.

## How the account pilot makes a suggestion

[Routing](../app/routing.js) works with [accounts, reservations and trips](../app/drive.js). Each refresh calculates candidate routes. Selecting an offer does not hold stock. Claiming one does.

- **Start.** A manual area supplies sample coordinates. With permission, the browser requests one device position and reports estimated accuracy. That position is sent to the server for route calculations and excluded from stored trip data. Choose an area to clear it. Centre coordinates are saved. After a collection the last confirmed stop anchors the next estimate. There is no continuous tracking.
- **Match.** For each collection and receiving pair in the same drive, fill matching outstanding lines from available stock. Adults and children never substitute for each other. Direct offers with any urgent units come first, then fewer added journey minutes, then shorter duration, then larger loads. An urgent trip can outrank a much closer ordinary trip. This is a deliberate simple heuristic.
- **Estimate.** Each leg uses great-circle distance × 1.3 for indirect roads, divided by 20 km/h for motor travel, 14 for cycling or 5 for walking, rounded up to whole minutes with a one-minute minimum. Add five minutes per collection and three at delivery. The sample direct Saket trip takes 1 + 5 + 15 + 3 = 24 minutes. Traffic and one-way streets are unknown.
- **Check hours.** Use daily Delhi time, including overnight windows. Waiting up to ten minutes for a centre to open is allowed. All planned handoffs must finish by closing. For example, a collection at 17:58 with a five-minute handoff misses an 18:00 close. The separate ten-minute allowance only affects existing trip warnings when that centre opted in. It never creates a new offer. Call ahead when a window is at risk. Recording an actual handoff is still possible.
- **Try one insertion.** For a route A to shelter, try each other collection B between A and the shelter. Subtract A's contribution before packing B, or use the existing reservations for an already claimed trip. Recheck every window, including the final handoff. Reject empty additions and routes adding more than 15 minutes. Prefer more high-priority units, then more extra units per added minute using a minimum denominator of one, then less added time. Show one optional insertion. Reverse order can appear as another direct offer.
- **Protect the transaction.** The server identifies the volunteer from the session, rebuilds the route and checks the quantities and duration again. It validates the optional stop as part of the same write. SQLite takes a write lock with BEGIN IMMEDIATE. The Lambda implementation checks a DynamoDB version and retries conflicts with fresh data up to six times. A competing claim that uses up the same stock invalidates the other preview. Separate available quantities can still support other trips.
- **Follow custody.** Claim subtracts stock and adds reserved demand. A full release reverses both before collection. Each confirmation checks the owner, expected step and stop. The receiving centre confirmation moves reserved quantities to delivered. Refresh updates estimated remaining time from the last confirmed stop. Centre dashboards show scheduled arrival times. There is no automatic proof of receipt or live driver feed.

## What I would build next

1. Match scarce stock across volunteers and shelters together. For each new assignment estimate what other requests lose their last feasible route. Preserve options for volunteers who cannot reach other centres.
2. Replace sample travel estimates with a road matrix, add holiday windows and calibrate uncertainty against actual handoff times. Show an arrival range.
3. Verify accounts and centre contacts before real use. Add a dispute workflow and an escalation for stalled claims. Retain centre confirmation as the source of delivered totals.
4. Compare urgent units received on time, total detour minutes, unmet demand, unconfirmed handoffs and missed windows against nearest-first on identical scenarios.

Capacity modelling and packing readiness remain deferred.
