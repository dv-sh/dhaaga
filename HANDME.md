# Blanket Run handoff

## AWS demo verified on 20 December 2026

The Mumbai stack `dhaaga-winter` runs the API on API Gateway, Lambda and DynamoDB. The public site is [Dhaaga on Amplify](https://main.d2mqg34qa26fdk.amplifyapp.com/). The local frontend also runs at http://localhost:3009/drive.html and sends requests directly to AWS. Use localhost exactly for the allowed origin. The ignored `.local/api-3009.txt` stores only the API base URL. Append `?local` to switch to the original SQLite drive, with separate sessions. Both use fictional records. AWS was seeded independently with 77 accounts. Guest previews, a booking, reload, cancellation, and history passed in the browser. Two simultaneous claims against AWS returned 200 and 409. Releasing the winner restored the original bundle. Test cancellations can appear in history.

The project-local CLI is under `.local/awscli/Amazon/AWSCLIV2/aws.exe`. Temporary profile dhaaga was signed out after the checks. The private code bucket name is in `.local/deploy-bucket.txt`. No credentials belong in the repo. Amplify Hosting is a separate manual deployment in ap-south-1. The app name is dhaaga-winter and its branch is main. Amplify job 2 passed deployment and verification. The public site and localhost share the cloud drive. The separate SQLite fallback is local only. Use scripts/package-site.py with the stack API origin and publish the generated ZIP after frontend changes. Keep the HostedOrigin parameter set to the public origin during stack updates. The private Git repository is not connected to Amplify. Clean-browser checks passed for both sites, route review, and both centre dashboards. Include Amplify when reviewing resources for cleanup. AWS resources may incur charges. Close demo tabs after recording to stop polling. Review the stack, code bucket and Lambda logs when retiring the demo.

## Loading feedback

The live frontend uses web/loading.js and web/loading.css. Skeletons appear after 200 ms on session restore, tab changes, guest search and the account directory. The per-session :view hint contains only the dashboard layout. Explicit refreshes and automatic polling keep the current content visible. Use browser throttling to inspect the transitions and reduced motion to disable shimmer. The older quilt prototype is separate.

## Appearance

The live site defaults to dark mode with the night illustration. A manual light or dark choice persists in the browser and syncs across tabs. The scene follows the switch only. Delhi time still controls trip planning, opening hours and history dates.

## Current trip and history

The live desktop app uses the tagline “Weaving warmth together”. The guest search takes only a starting point and destination. The server uses its default 20-minute allowance and motor travel estimate. It returns up to three guest summaries, with approximate areas for real stops and names for fictional ones. Phone numbers and street addresses stay off the public results. Signed-in volunteers can also filter by destination.

After booking, `web/active.js` displays a threaded route, current items, quantity editor, contact and single-click pickup or delivery controls directly on the board. Expand another stop for its details. Keep hold-to-cancel and hold-to-skip. The slider is only part of the older concept preview. An earlier unconfirmed delivery belongs in Trip history. All three roles can search and filter that view. `historyFor` in `app/drive.js` only includes trips for the signed-in participant. New pickups, skips and cancellations record their times. Old records show only available timestamps. Dates are Delhi local time.

## Centre booking alerts

`web/bookings.js` checks the signed-in centre’s own board every five seconds and when the tab becomes visible. A BroadcastChannel message with no booking details also triggers an immediate check across tabs in the same browser. Alerts use the centre’s own item count and arrival time. The first board load treats existing jobs as known, except a booking just made in the same tab. Session storage remembers active IDs and the queue per centre. Viewing, dismissing or cancelling clears an alert. Booking sounds can be muted with the bell. Browser audio requires interaction. Closed tabs do not receive push notifications.

To check, open separate tabs for Saket, Malviya Nagar, Green Park and Dev. Book a two-stop trip with Dev during open hours. Check both pickup counts and the combined delivery. Try a second booking while the first alert is visible. Check that stock edits remain intact and dismissed alerts stay dismissed after refresh.

## Volunteer settings and quantities

Use common words such as “Picked up” and “Delivered”. Show when the centre still needs to confirm. Route choices belong in “Deliver on my way” for the current search. Account settings no longer set trip defaults. In `web/experience.js`, `quantityFields` puts urgent items first. Keep the original index on each input so `amounts` returns quantities in server order for bookings, extra stops, replacements and pickup confirmation.

## Trip item lists

In the live app, use `groupedItems` in `web/drive.js` for trip lists. It groups matching items by name, age group, urgency and deadline for display only. Each pickup shows its own quantities. The last stop shows the combined delivery. Keep missing items separate from totals and keep collection centres limited to their own lines in `app/drive.js`. Only a receiving centre with an unconfirmed drop-off can confirm a delivery.

To check this locally, use a fresh in-memory demo. Book both pickups from Saket and Malviya Nagar with Dev. Enter 4 of 5 jackets, collect all caps and socks, then drop off. Green Park should see 15 items and one missing jacket. Confirm and check Dev’s completed trip.

## Project and user

Blanket Run is a Winter Hacks project for a volunteer coordinator running a winter donation drive. The coordinator needs to know which collection point has stock, what shelters still need, which pickups are assigned, and which have arrived. [Hackathon brief and judging](https://www.wemakedevs.org/aws/winter#ideas) · [Submission rules](https://www.wemakedevs.org/aws/rules)

The user wants to learn how a full-stack app and AWS work while the agent handles implementation. Keep updates concrete. Describe the visible behavior, follow one request through the frontend, API, workflow and database, and include a browser action the user can try without writing code. They come from AI/ML and computer vision and are new to web development and AWS.

## Current pilot — start here

- Guest search automatically uses sample data until a registered receiving centre exists. The result shows trip summaries. Registered volunteers can switch from the account menu. The quantity shown as delivered requires centre confirmation. For each item, centreRows splits the internal reserved count into waiting for pickup, on the way and waiting for centre confirmation. Editing available stock only affects new trips. The minimum request total is delivered plus booked. Volunteer tabs still need a refresh to see centre changes.


- The 3009 sample drive has been populated with 77 fictional accounts. On the signed-out page use Browse all accounts. The route list searches centre names, items and age groups and shows ten more results at a time. Public directory data is limited to demo identities, roles and trip status.
- To expand another local pilot database once, start it first and run `node app/populate.js .local/dhaaga-journeys.sqlite` with the intended SQLite path. The transaction adds fictional accounts, stock, requests and linked jobs to row 2 only. It leaves prior records in place. The delhiExpansion marker prevents repeat insertion. Seed deadlines are relative to the first run. Never commit SQLite databases.


- The current browser demo is [Dhaaga](http://localhost:3009/drive.html) using .local/dhaaga-journeys.sqlite. Port 3008 is a second drive with its own database. Both use the same app. Preserve both databases.
- web/thread.js and thread.css implement the account menu, profile editor, location picker, stitched stop sequence and feedback. Account settings and sign-out are under the avatar. All roles can edit phone numbers under Account settings. Shared demo accounts accept fictional numbers beginning with 000000 and four more digits. Use fictional names and numbers only. Volunteer defaults apply on sign-in without a guest search. Explicit journeys and device locations take priority. Device coordinates stay in memory. Browser location is opt-in with seven manual Delhi areas. Registered phone numbers stay out of the sample drive.
- The server stores preferences only on the volunteer account and filters fields for other roles. The shared profile action cannot change role, username or demo status. Browser checks include a denied location request, reduced motion, manual origin selection, profile persistence, claim, both stops, pending receipt and receiving centre confirmation.


- Guest search, sign-in modal, partial load controls and benchmark UI live in web/experience.js and web/experience.css alongside web/drive.js. Search returns counts and minimum additional time only. The search survives signup in memory. Auto selects sample data until a registered shelter exists. Registered volunteers can opt into the sample drive. Sample centres see a pseudonym with no personal phone number for those accounts. Switching drives is blocked during active or unconfirmed trips. Each drive has its own history view.
- app/drive.js validates load and extraLoad in preview order against the current line signatures. Keep pre-claim partial loads separate from physically missing stock at collection. Test with two volunteers. app/simulation.js has a deterministic comparison accessible from Routing benchmark in the footer. Batch optimization is simulation-only. See DELIVERY.md for assumptions.


- Current account workflow uses volunteer primary mobile and optional alternate, one active trip, ten-minute on-screen reminder, automatic route matching, per-line IST deadlines, actual collection counts and centre-confirmed receipts. The state sequence is claimed → awaiting → delivered. Released and short trips never count as received. No auto-expiry. Centre tabs update automatically. Refresh a volunteer tab to see changes from the centre. See DELIVERY.md for a worked example. Capacity and packing readiness are intentionally deferred.
- web/appearance.js and appearance.css share the light and dark preference across the pilot, public desk and concepts. Test with node --test and an isolated database. Check both themes, partial counts, receipt authorization and deadline cutoffs after routing changes.


- Launch locally with Node supporting node:sqlite. To start the second drive use the PowerShell commands below. Use [the drive](http://localhost:3008/drive.html) and [delivery walkthrough](DELIVERY.md). Earlier ports may serve older processes.

```powershell
$env:PORT='3008'
$env:BLANKET_RUN_DB='.local/dhaaga-drive.sqlite'
node server.js
```

- The account pilot is web/drive.html, drive.js and drive.css using the Dhaaga desktop theme, motion and guarded actions. Select a sample role or register with fictional data. Public demo accounts only use the sample drive. Sample centres use fixed Delhi opening hours from `app/demo-hours.js`, including overnight shifts. Change hours under Account settings. Trip review shows a clock and “Closes soon” when the planned finish is within 30 minutes of closing. The time includes travel, waiting and time at the centre. Re-running the populate command on a previously expanded database upgrades the old sample schedules once and preserves other records. Centre dashboards check for bookings automatically. No reset button. For fresh fixtures use a different local database filename and port.
- POST /api/drive passes through app/api.js to app/drive.js. The local store is SQLite row 2 and Lambda uses the drive key. Public coordinator and older volunteer pages use row 1 or the demo key. Never merge account records into the unauthenticated state response. The visual quilt prototype still has independent browser data. Earlier size labels in existing databases have no automatic migration. New grouped entries use Children or Adult.
- Routing is in app/routing.js. Keep matching, reservation, ordered completion and detour rollback server-side. The pilot generates suggestions per volunteer, independent of the public coordinator's subset planner. See DELIVERY.md for limits and examples. Run node --test. Drive tests exercise time windows, concurrency, custody, roles and credentials. Browser checks used disposable SQLite memory stores for registration, inventory, simulated geolocation, two collections and delivery.
- Local credentials use salted scrypt and eight-hour bearer sessions in tab storage. Only session hashes are persisted. Volunteers can see contacts on offered and active routes. Use fictional data. Self-registration is unverified, sample logins are open, and the pilot lacks rate limiting, account recovery and centre approval. Before real deployment add managed identity, verified roles, privacy controls, and separate database records. Lambda still uses a single bounded snapshot for the drive. The backend deployment was verified in Mumbai.

## Earlier public coordinator and design demos

- The playable prototype has a coordinator dashboard and a volunteer view. The coordinator can add stock and shelter requests, schedule and revise pickups, and cancel them. Asha and Kabir are fictional volunteer identities chosen in the browser. The assigned volunteer can confirm delivery.
- The app uses plain HTML, CSS and JavaScript in the browser and Node.js on the backend. Local runs use SQLite. AWS deployment is defined using SAM for API Gateway, Lambda, and DynamoDB. Amplify Hosting serves the live frontend.
- The local browser demo and automated tests passed. Two competing claims produced one winner and one conflict. Revising a pickup from 20 to 12 restored eight units to available stock. Delivery moved the quantity from reserved to delivered, and the resulting state survived a restart. Lambda was also checked with a mocked DynamoDB client. The live API was verified separately as described above.
- The demo has no authentication. The coordinator view and chosen volunteer name are UI controls, and the backend trusts the supplied demo identity. Use fictional stock, shelters and people. Real-world use would need authenticated roles and server-side identity checks.
- The coordinator can submit multiple item lines and preview an optimized plan. The scheduler prioritizes total units covered, then lowest estimated volunteer time, then fewer trips. It compares up to 12 matching points, assumes one collection point per trip, and charges eight minutes of handling plus manually entered one-way travel time. Travel times in the demo are fixtures.
- A confirmed plan creates one bundled pickup per collection point. Bundle cancellation releases all reservations, and delivery credits each item line. Single-item pickups from earlier versions still work. To revise a scheduled bundle, cancel and replan. A volunteer can accept extra stock from the same point for the same shelter before confirming delivery.
- The volunteer board shows up to three route choices for each scheduled bundle and estimates total time as starting area to pickup plus onward travel and handling. The volunteer manually selects a Delhi starting area. The browser uses fictional preloaded times and never requests GPS. It marks the fastest comparable route for a given bundle and the largest available bundle by unit count. A coordinator can enter travel minutes when manually scheduling. Older estimates or custom locations without starting-area data still show collection-to-shelter time when available. The prototype offers no compensation.
- Volunteer badges also show the shortest approach among comparable routes, bundles that cover all remaining demand at their shelter, and items with a deadline today in Delhi time. The coordinator may set a due date on a request and enter estimated grams per unit when adding stock. “Easy to carry” means every item has a weight estimate and the route's bundle totals at most 5 kg. It is a demo weight guideline and does not account for package dimensions.
- The winter interface uses warm charcoal surfaces and amber primary actions. Coral is reserved for urgency and errors, and muted green for delivery and success feedback. Source Sans 3 is self-hosted with its SIL Open Font License. Find pickups groups routes under each shelter, with the bundle listed once. Requests due today come first, then pickups with the shortest estimated trip from the selected starting area. Keep the coordinator's denser stock and pickup view distinct from this route comparison.
- Loading starts with a dashboard skeleton. Key actions keep the same button during the request and swap its icon for a pending state. Success adds a single pulse and updates focus. The planner expands its existing dialog on desktop. On small screens editors use the full small viewport height and pickup rows stack. The CSS disables decorative motion with reduced motion enabled.
- Volunteer badges have definitions on hover, keyboard focus, and tap. [web/badge-help.js](web/badge-help.js) positions the shared tooltip outside the table so the table does not clip it. Escape dismisses it. Statuses and badge labels stay on one line.
- **Find pickups** shows available bundles. **My pickups** is a separate shareable view at `?view=my-pickups` and lists the selected volunteer’s active itineraries and delivery history. A successful claim goes there automatically. The selected demo volunteer and starting area are kept in that tab’s session storage, so reloading keeps the selection and two tabs can still simulate different volunteers. Stop names are demo data.
- Refresh disables competing mutations until its response is applied. A stale scheduler confirmation reloads the board and returns to the travel-time form with the previously entered times when the shelter still has unallocated demand.

## Run and verify

Use Node.js 24. From the repository root, run `node server.js` and open [the local app](http://127.0.0.1:3000). Run `node --test` for the local integration test. SQLite persists in `.local/` by default. For an isolated demo, start a separate process with `BLANKET_RUN_DB=:memory:` and a different `PORT`. See [README.md](README.md) for PowerShell and AWS deployment instructions.

The seed has 30 blankets at the IIT Delhi Collection Desk, a 20-blanket request at Lodhi Colony Night Shelter, and an existing open pickup reserving those 20. Start two volunteer tabs before clicking **Claim**. One succeeds, the other sees the conflict and refreshes. Open **Revise** from the coordinator view and change both fields to 12. Verify 18 available, 12 reserved and zero delivered. Return to the winning volunteer's tab, refresh, and confirm delivery.

For the scheduler, click **Try sample plan → Preview plan**. The sample compares one bundled 20-minute trip against two nearest-first trips totalling 27 minutes. A preview is read-only. Confirmation recomputes the plan against current inventory and demand and checks that it matches the preview before creating the bundle. On the volunteer board, compare Saket and Lajpat Nagar as starting areas. The fastest option changes from Saket Collection Centre to Lajpat Nagar Collection Depot.

## Code map

| Path | Purpose |
|---|---|
| [web/](web/) | Static HTML, CSS, browser logic, and API base URL config. The empty value calls the local server on the same origin. |
| [server.js](server.js) | Serves static assets and adapts HTTP requests to the shared API. Uses a SQLite transaction for writes. |
| [app/api.js](app/api.js) | Dispatches API requests and turns workflow errors into HTTP responses. |
| [app/workflow.js](app/workflow.js) | Owns seed data, validation, and stock, request, and pickup changes. Keep business rules here so both runtimes behave the same. |
| [app/scheduler.js](app/scheduler.js) | Compares collection point subsets and scores trip plans, including uncovered demand and the nearest-first baseline. |
| [app/delhi-demo.js](app/delhi-demo.js) | Delhi collection-point names and fictional starting-area travel estimates. |
| [app/lambda.js](app/lambda.js) | API Gateway adapter and DynamoDB persistence. Conditional writes use a drive version and retry against fresh state when another request writes first. |
| [template.yaml](template.yaml) | AWS SAM resources, Lambda permissions, CORS origin parameter, and API base URL output. |
| [test/workflow.test.js](test/workflow.test.js) | Integration test over HTTP with two server processes sharing a temporary SQLite database. |

## Workflow rules to preserve

- Scheduling reserves stock immediately and increases reserved quantity for the shelter. Claiming assigns the volunteer and leaves inventory totals alone.
- One open pickup can only be claimed once. The backend enforces this on committed database state. A stale browser can still show a **Claim** button and must handle HTTP 409.
- Alternative collection points must cover the entire existing bundle. They share its pickup ID and do not reserve additional stock. The backend recalculates alternate stock at claim time. If available, it moves the reservation and claims the same pickup in one transaction while shelter quantities stay unchanged.
- Revision can update the shelter's total need and pickup quantity together. A rejected revision must leave both records and stock intact. Other allocations and already delivered quantities still count against the total need.
- Cancelling releases the reservation. Delivery reduces reserved quantity and increases delivered quantity. The assigned volunteer must confirm it.
- SQLite and DynamoDB store the whole demo drive as one record. Keep the workflow action free of external side effects because the DynamoDB adapter can rerun it during a write conflict. A larger deployment would need a data model sized for multiple drives and growing history.

## Next work

1. For the video show the live stack and the conflicting claims. Use fictional data only.
2. Keep the development repository private as requested. The rules require a public repository for submission, so settle how to share it before submitting and check that any published history matches the event. The submission also requires a short writeup naming AI coding tools and a YouTube demo under three minutes that shows AWS in use.
3. Update this file whenever behavior, key files, test commands, or deployment status changes. Keep the README focused on running and deploying the app. Record verified outcomes here with enough detail for the next agent to reproduce them.

## Volunteer design previews
Open /concepts.html#thread, #dispatch or #quilt on the local server. These are standalone design candidates pending selection. concepts.js uses four illustrative Delhi routes with 8 minutes handling. Filters, starting area and in-memory preview claims persist between designs until reload. No API writes or changes to the real volunteer workflow. The Delhi illustration is original SVG. Preserve existing app features when integrating a selected design.
Fourth candidate at /concepts.html#dhaaga uses dhaaga.js and dhaaga.css. Simulate claim, collection and delivery in its dialog to add one patch to My quilt. Reload resets the preview. Dhaaga is a working brand only.
Dhaaga desktop update supersedes the single-patch version. patches.js derives badges from delivered routes. My quilt has a separate sample toggle. Claim and collection now close the dialog. Resume in My pickups.

Community quilt supersedes the previous badge preview. Desktop entry /concepts.html?community#dhaaga. community.js uses 28 fictional deliveries and four local spaces. Click a patch to see a sample thank-you note. Personal patches support local shelter-role note editing. Nothing is sent or persisted. patches.js calculates small earned badges and up to two one-delivery suggestions, with the full set in a drawer. The pickup illustration uses Delhi time at render with manual scene overrides in dhaaga.js, delhi.svg and winter.css. All changes remain isolated to design previews.

Latest desktop direction supersedes the note and patch grid. No thank-you notes are stored or displayed. Community quilt now stitches a single Delhi skyline from 28 seeded deliveries plus four local completions. At 32, Save wallpaper exports a 1920x1080 PNG with an SVG fallback. Progress is still preview-only and resets on reload. The header scene selector applies across all Dhaaga views via body data-phase, defaulting to Delhi time.

Current Dhaaga preview has no personal badges or patches.js. Delivery history follows the collective quilt. motion.js handles scene layers, pause/reduced motion, button springs, row-origin dialog entry, confirmation pulses and the quilt reveal. winter.css and delhi.svg carry the seasonal visual effects. Delivery state remains local to the preview.

Desktop interaction pass in controls.js and controls.css (Dhaaga preview only). Release requires a continuous two-second hold, delivery a full thumb drag and release or a two-second hold. Blur, pointer cancellation and early release cancel. Custom area and scene pickers wrap the existing selects. Area previews show minimum approach time for any open route before filters. motion.js animates the actual cropped quilt image on delivery. Preserve these guards when connecting the approved design to the real app, confirming server success before animation. Next phase after design signoff is documenting the design system.

Latest update supersedes full-distance-only drag and immediate quilt navigation. Dhaaga stays on My pickups after confirmation. Community quilt shows a pending count and plays new pieces in a staggered batch on the next visit. The skyline cards behind Delhi are previews only. controls.js projects 135 ms of drag travel using the latest 90 ms of samples, with a 62% distance floor, a near-end fallback and a two-second hold alternative. Hold to cancel still takes two seconds.

The main coordinator and API now support optional size on each stock or demand line (XS to 3XL). Missing size is a separate variant. Scheduler, manual matching, alternate routes, volunteer extras and shortages must all match item and size exactly. Existing records remain unsized. Start a fresh server process to expose clothingSizes in /api/state. During this session port 3006 runs the updated API and a separate in-memory two-size jacket example. Port 3005 still serves the desktop design preview with the previous backend. Prototype delivery state is local, separate from API state.
Delhi-only desktop art pass. Background quilts reference Red Fort and Lotus Temple without a caption. The morning scene has a chai stall and moving mist. Sunset uses kites and a lower sun. Both respect pause and reduced motion.

Desktop demo now offers three browsable quilts. Each batch of four demo deliveries makes four more pickups available until 12 are done. Drive milestones are 32, 36 and 40 including 28 sample contributions. Opening the quilt plays queued stitches and advances automatically. Pager and exposed stack edges allow previews. Finished quilts stay downloadable. The stitched claim ticket links directly to the claimed pickup in My pickups. All of this progress remains in the preview tab until reload.

Next phase is underway. DESIGN.md describes the design system and web/theme.css shares the seasonal palette. Open /?desk on the updated server (currently port 3006) for the opt-in Dhaaga coordinator desktop. web/desk.js and web/desk.css use the existing app.js API and editors. The overview estimates shortages independently per shelter and exact variant. Plan confirmation performs the real reservation. The Volunteer link is the existing API board. /concepts.html#dhaaga still uses independent sample data. The next major integration is applying that volunteer design to the real workflow.
