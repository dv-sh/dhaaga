# Blanket Run

[Open Dhaaga on AWS Amplify](https://main.d2mqg34qa26fdk.amplifyapp.com/). The public demo uses shared fictional accounts and Delhi centre hours. Use made-up details only.

**Dhaaga pilot** — run `node server.js` and open [the account workspace](http://localhost:3000/drive.html) on the default port. Choose Volunteer as Dev and review the optional stop on the Saket trip. See [how delivery planning works](DELIVERY.md). Use fictional data only. The public coordinator below remains a separate demo.

Blanket Run helps a winter donation drive match stock at collection points to shelter requests and coordinate volunteer pickups.

For the project context, architecture, and current status, see [HANDME.md](HANDME.md).

## Run locally

Use Node.js 24. The prototype uses fictional data and runs without npm installs or AWS credentials.

```powershell
node server.js
```

Open http://127.0.0.1:3000. The default SQLite database is in `.local/`. For a fresh session that resets when the server stops, run `$env:BLANKET_RUN_DB = ':memory:'` before starting the server.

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

The browser calls an HTTP API. The API runs the rules in [app/workflow.js](app/workflow.js), then saves the result. Local SQLite checks and writes within one transaction. The AWS version reads a version number from DynamoDB and only writes if that version still matches. A competing request rereads the latest state and reruns the same rules before attempting another write.

```powershell
node --test
```

The integration test sends competing requests to two local server processes sharing a database, changes the allocation after a claim, checks who may confirm delivery, and verifies persistence after a restart.

## AWS deployment

Open `drive.html` for the account-based Dhaaga app. The separate coordinator prototype uses `index.html`. Use fictional data only. The public API permits sample logins and does not verify centre identities. The DynamoDB implementation stores one drive in one versioned item, sized for this prototype.

1. In an authorized AWS account, use the AWS SAM CLI from this directory to run `sam build` and `sam deploy --guided`. For the local presentation set `AllowedOrigin` to `http://localhost:3009` and `DelhiDemo` to `true` for the expanded sample on a new drive. The stack creates API Gateway, Lambda, a DynamoDB table, and the Lambda execution role.
2. Save the stack’s `ApiBaseUrl` in `.local/api-3009.txt` without an `/api` suffix. Run `$env:PORT=3009; node server.js` in PowerShell and open `http://localhost:3009/drive.html`. Add `?local` for SQLite.
3. For Amplify Hosting, run `python scripts/package-site.py <ApiBaseUrl>` with the API origin. Manually deploy `.local/dhaaga-site.zip` to the main branch of an Amplify WEB app. Set `HostedOrigin` on the SAM stack to the HTTPS branch origin without a trailing slash, keeping `AllowedOrigin` set for the local dashboard. The archive uses the account app as both the root page and `drive.html`. Every frontend change needs a fresh archive and deployment. CORS does not restrict direct API calls.

AWS deployment requires a signed-in account with permissions to create the resources. Keep credentials outside the repository and browser code.
