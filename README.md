![Dhaaga — Weaving warmth together](docs/art/header.svg)

[Open the live demo](https://main.d2mqg34qa26fdk.amplifyapp.com/) | [How routes work](docs/DELIVERY.md) | [Run locally](#run-locally)

**It's 5:15 pm. A Delhi shelter needs 20 jackets by 6.** The nearest collection centre has socks the shelter needs later this week. The jackets are across town. Stopping for socks first could mean arriving too late.

Dhaaga checks what's in stock, when each centre closes and how long the trip will take. It recommends the urgent pickup first and suggests a second stop only if there's time.

## How many urgent items arrive on time?

![With 143 trips each, Dhaaga got 267 urgent items there on time versus 174 for nearest-first. That is 93 more in the simulation.](docs/urgent-items.svg)

| Simulation result | Nearest pickup first | Dhaaga |
| :--- | ---: | ---: |
| Urgent items on time | 174 | **267** |
| All items delivered | 717 | 716 |
| Trips | 143 | 143 |
| Extra time per trip | 24.7 min | 25.6 min |

Dhaaga took **53 extra seconds per trip** on average. Nearly the same number of items arrived, but more of them met urgent needs.

[**Try it in the demo**](https://main.d2mqg34qa26fdk.amplifyapp.com/) → **Compare routes** at the bottom of the page → **Run test**. Keep the defaults of 200 volunteers and test number 42. No sign-in needed.

<details>
<summary><strong>Did it hold up across other tests? What if we plan everyone together?</strong></summary>

Dhaaga beat nearest-first on urgent items in **100 of 100** test runs using test numbers 1–100. Both methods saw the same requests in each run. These are simulated trips with estimated travel times. Everyone accepts their assigned route and completes it.

The third method in the demo plans for five volunteers at once. It delivered **288 urgent items on time** and **912 items overall** in test 42. It has the advantage of knowing the whole group’s plans up front. The live app recommends a trip to each volunteer as they arrive.

[See the assumptions and full comparison](docs/DELIVERY.md#simulation) or run `node scripts/compare.js` to repeat all 100 tests.

</details>

## Follow a donation

![Collection centres list supplies, shelters ask for items, volunteers make the trip and shelters confirm what arrived.](docs/art/delivery.svg)

**Only room for two jackets?** Book two and leave the rest for another volunteer. If the centre has fewer than expected, record what you picked up so the shelter can still get the rest.

[See how one extra stop brings 11 more items in 6 minutes](docs/DELIVERY.md) | [What if two people book at once?](docs/DELIVERY.md#what-if-two-people-book-at-once)

The public demo uses shared fictional accounts and Delhi centre hours. Use made-up details only.

## Run locally

With Node.js 24, run `node server.js` and open [Dhaaga](http://localhost:3000/drive.html?local). SQLite runs locally without AWS credentials or an npm install.

```sh
node --test                     # Run the tests
node app/simulation.js 42 40    # Repeat the table above
node scripts/compare.js         # Check 100 runs
```

## Built on AWS

![Amplify serves the website. API Gateway passes requests to Lambda, which checks the trip. DynamoDB saves the booking.](docs/art/aws.svg)

Dhaaga saves the booking and stock change together. If two people try to take the last jacket, [only one can book it](docs/SETUP.md#how-booking-works).

[Routing code](app/routing.js) | [Booking logic](app/drive.js) | [Database writes](app/lambda.js) | [AWS setup](docs/SETUP.md) | [Infrastructure](template.yaml)
