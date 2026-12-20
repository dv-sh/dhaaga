# How Dhaaga plans a delivery

[Open Dhaaga](https://main.d2mqg34qa26fdk.amplifyapp.com/) | [Compare routes](#simulation) | [Run locally](SETUP.md)

## Is a second pickup worth it?

Green Park needs jackets, caps and socks. Dev can go straight from Saket or pick up the rest in Malviya Nagar.

![Saket to Green Park takes 24 minutes for five jackets. A stop in Malviya Nagar adds four caps and seven pairs of socks, bringing the trip to 30 minutes.](art/detour.svg)

**Dev spends 6 more minutes. The team saves 18.** Two separate trips from Saket would take 24 minutes each. One combined trip takes 30 minutes. If the jackets are needed sooner, Dev can go straight to Green Park.

These are sample times. To compare the routes, choose **Volunteer as Dev** in a [fresh local drive](SETUP.md#run-locally). Open the Saket trip and switch the extra stop on and off.

## How much can you carry?

![Of five jackets in stock, you book two. Other volunteers can still book the remaining three.](art/load.svg)

Choose how many items to take at each stop. **Looking at a trip holds nothing.** Booking sets aside only the quantity you choose.

Only one of your two jackets is there? Enter **1** before confirming pickup. The shelter still needs one more jacket, and the missing one stays off the stock list.

## What if two people book at once?

![Asha and Kabir both try for the last five jackets. Asha’s booking goes through first, so Kabir sees none left.](art/race.svg)

Dhaaga checks stock again when you book. If another booking got there first, it checks what’s left. Two volunteers can still take separate shares of the same stock.

[See how the database handles this](SETUP.md#how-booking-works).

## Find a trip on your way

Enter **Saket** and **Connaught Place** to see up to three matches before signing in. For example, a 48-minute journey might take 57 minutes with a delivery in Green Park. That adds **9 minutes**.

- **Timing** — Both centres must be open long enough to finish each stop. An extra pickup can add up to 15 minutes and must leave at least five minutes before each item deadline.
- **Location** — Pick an area or share your location once. Dhaaga doesn’t track you throughout the trip.
- **Privacy** — Guests see a short route summary. Sign in to review the full trip and choose what to carry. Sample trips and registered centres use separate records.

## After booking

| What happens? | What to do |
| --- | --- |
| Plans change | Hold to cancel before the first pickup. The items become available again. |
| A centre needs to reach you | Both centres can see your phone number and expected arrival time. |
| Something is missing | Update the quantity. Dhaaga may suggest another stop for the rest. |
| You reach the shelter | Choose **Mark delivered**. The shelter checks what arrived and confirms receipt. |

You can take another trip while the shelter checks the delivery. If the counts differ, the shelter can call you before confirming.

## Simulation

Open **Compare routes** at the bottom of [Dhaaga](https://main.d2mqg34qa26fdk.amplifyapp.com/), then choose **Run test**. Or run `node app/simulation.js 42 40`.

![Dhaaga got 93 more urgent items there on time than nearest-first in test 42.](urgent-items.svg)

Each method gets the same stock, requests, volunteers and closing times.

- **Nearest first** picks the closest available pickup and goes straight to the shelter.
- **Dhaaga** picks the first suggested trip for each volunteer and accepts an extra stop when offered.
- **Group plan** looks at five volunteers together. It tries to deliver the most urgent items, then the most items overall, then save time. This option runs only in the simulation.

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

<details>
<summary><strong>What does each test assume?</strong></summary>

Each group starts at 4 pm in Delhi on 20 December 2026. Five volunteers choose from six collection centres and four shelters. Each of the eight requests has one source. Each volunteer takes at most one trip and finishes it. The test uses sample travel speeds and time limits. It does not model traffic, refusals or partial loads.

An urgent request left unfilled counts as a missed deadline. Extra minutes include travel after delivery, minus the volunteer’s original journey. The group plan uses dynamic programming to compare assignments without giving the same items to two volunteers.

</details>

<details>
<summary><strong>How does the code choose a route?</strong></summary>

[Routing](../app/routing.js) works with [accounts, reservations and trips](../app/drive.js). Each refresh calculates candidate routes. Selecting an offer does not hold stock. Claiming one does.

- **Start.** A manual area supplies sample coordinates. With permission, the browser requests one device position and reports estimated accuracy. That position is sent to the server for route calculations and excluded from stored trip data. Choose an area to clear it. Centre coordinates are saved. After a collection the last confirmed stop anchors the next estimate. There is no continuous tracking.
- **Match.** For each collection and receiving pair in the same drive, fill matching outstanding lines from available stock. Adults and children never substitute for each other. Direct offers with any urgent units come first, then fewer added journey minutes, then shorter duration, then larger loads. An urgent trip can outrank a much closer ordinary trip. This is a deliberate simple heuristic.
- **Estimate.** Each leg uses great-circle distance × 1.3 for indirect roads, divided by 20 km/h for motor travel, 14 for cycling or 5 for walking, rounded up to whole minutes with a one-minute minimum. Add five minutes per collection and three at delivery. The sample direct Saket trip takes 1 + 5 + 15 + 3 = 24 minutes. Traffic and one-way streets are unknown.
- **Check hours.** Use daily Delhi time, including overnight windows. Waiting up to ten minutes for a centre to open is allowed. All planned stops must finish by closing. For example, a collection at 17:58 with a five-minute stop misses an 18:00 close. The separate ten-minute allowance only affects existing trip warnings when that centre opted in. It never creates a new offer. Call ahead when a window is at risk. Recording an actual stop is still possible.
- **Try one insertion.** For a route A to shelter, try each other collection B between A and the shelter. Subtract A's contribution before packing B, or use the existing reservations for an already claimed trip. Recheck every window, including the final stop. Reject empty additions and routes adding more than 15 minutes. Prefer more high-priority units, then more extra units per added minute using a minimum denominator of one, then less added time. Show one optional insertion. Reverse order can appear as another direct offer.
- **Protect the transaction.** The server identifies the volunteer from the session, rebuilds the route and checks the quantities and duration again. It validates the optional stop as part of the same write. SQLite takes a write lock with BEGIN IMMEDIATE. The Lambda implementation checks a DynamoDB version and retries conflicts with fresh data up to six times. A competing claim that uses up the same stock invalidates the other preview. Separate available quantities can still support other trips.
- **Track the items.** Claim subtracts stock and adds reserved demand. A full release reverses both before collection. Each confirmation checks the owner, expected step and stop. The receiving centre confirmation moves reserved quantities to delivered. Refresh updates estimated remaining time from the last confirmed stop. Centre dashboards show scheduled arrival times. There is no automatic proof of receipt or live driver feed.

</details>

[Earlier coordinator planner](legacy/COORDINATOR.md#what-the-original-coordinator-planned) | [Back to Dhaaga](../README.md)
