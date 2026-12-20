# Earlier coordinator prototype

Run `node server.js` and open [the local prototype](http://localhost:3000/). The [current Dhaaga app](../../README.md) uses separate records.

## Try the demo

### Automatic scheduling

1. Click **Try sample plan**, then **Preview plan**. The sample shelter needs 5 jackets, 7 pairs of socks and 4 caps.
2. The coordinator's suggested plan uses Lajpat Nagar Collection Depot for one 20-minute trip. Nearest-first uses two trips totalling 27 minutes.
3. Click **Schedule plan**, switch to **Volunteer**, and compare the routes for Nizamuddin Winter Shelter. Change **Starting area** from Saket to Lajpat Nagar. The fastest route changes with the starting area. The place names are in Delhi and the locations, stock, and travel estimates are illustrative.
4. Claim one option. The app opens **My pickups**, where you can see the selected collection point, the shelter, and what to carry. Other routes for the same bundle disappear from **Find pickups**. When the volunteer chooses a different collection point, the reservation moves there in the same database update as the claim.
5. Confirm delivery in **My pickups**. The completed pickup moves to **Delivered pickups** on that page.
6. To try an add-on before delivery, add a request for scarves at Nizamuddin Winter Shelter and add scarves to the claimed pickup's collection point. Return to **My pickups** and click **Take extra items?**.

The volunteer board marks the shortest approach as **Closest pickup**, even if a different option is **Fastest for you** overall. The sample bundle also shows **Needed today**, **Completes the request**, and **Easy to carry**. The last badge requires a known estimated weight of 5 kg or less.

Use **Optimize pickups** for other shelter requests. Enter estimated one-way travel minutes from each matching collection point. The planner adds eight minutes of handling per trip, compares combinations of up to 12 collection points, and shows any shortage before it reserves stock. There is no maps API or live traffic input.

### Claim conflict and revision

1. In the coordinator view, find the 20 blankets reserved for Lodhi Colony Night Shelter. The IIT Delhi collection desk has 10 of its 30 blankets available.
2. Open the volunteer view in two tabs. Select Asha in one and Kabir in the other before claiming the same pickup from both. One claim succeeds and the other tab reports that it was already claimed.
3. In the coordinator view, click **Revise** and set the shelter total and pickup quantity to 12. The desk now has 18 available, and the shelter still shows zero delivered.
4. In the successful volunteer's tab, refresh and mark the pickup delivered. The shelter now shows 12 delivered and zero reserved.

The browser calls an HTTP API. The API runs the rules in [app/workflow.js](../../app/workflow.js), then saves the result. Local SQLite checks and writes within one transaction. The AWS version reads a version number from DynamoDB and only writes if that version still matches. A competing request rereads the latest state and reruns the same rules before attempting another write.

```powershell
node --test
```

The integration test sends competing requests to two local server processes sharing a database, changes the allocation after a claim, checks who may confirm delivery, and verifies persistence after a restart.

## What the original coordinator planned

The public coordinator at /?desk uses [scheduler.js](../../app/scheduler.js) and [workflow.js](../../app/workflow.js). It answers “Which collection points should we send volunteers to for this shelter?” The account pilot answers “Which useful trip can I take from here now?” These use separate records. A coordinator booking does not appear in the pilot.

1. **Count unmet demand.** For every request line, subtract delivered and reserved quantities from the requested total. Five requested, one received and two on the way leaves two to find. The item name ignores case. Age group must match exactly. An ungrouped blanket is a separate variant. The current version puts high-priority lines first when allocating.
2. **Find possible sources.** Ignore empty stock and items the shelter does not need. Group remaining stock by collection point. The coordinator supplies estimated minutes from each point to the shelter.
3. **Build a comparison.** Visit points in ascending travel time, allocating as much as possible to matching requests. Charge each used point its travel time plus eight minutes for handoffs. Different items from that point travel together. Each used point represents a separate trip.
4. **Try alternative combinations.** For up to 12 matching points, the planner tries every nonempty subset, at most 4,095. It allocates within each subset in the same nearest-first order. It compares plans by most units covered, then fewest combined volunteer minutes, then fewest trips. Shortages remain visible. This is exhaustive over subsets under that allocation rule. It does not search all stop orders or assign a fleet.
5. **Check before booking.** Preview returns a fingerprint of the plan. Confirm recomputes it using current stock and demand. A mismatch requires another preview. A confirmed plan reserves the stock and demand together. A volunteer can claim a bundle and add eligible extras at the same point.

For example, imagine two small points five and six minutes from a shelter with complementary stock. Together they cover all 16 items in (5 + 8) + (6 + 8) = 27 volunteer minutes. A larger point 12 minutes away covers all 16 in 12 + 8 = 20 minutes. The original planner chooses the larger point. It lacks the volunteer's first leg and opening windows, so that conclusion could change for a real volunteer.
