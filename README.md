# Blanket Run

Blanket Run helps a winter donation drive match stock at collection points to shelter requests and coordinate volunteer pickups.

For the project context, architecture, and current status, see [HANDME.md](HANDME.md).

## Run locally

Use Node.js 24. The prototype uses fictional data and runs without npm installs or AWS credentials.

```powershell
node server.js
```

Open http://127.0.0.1:3000. The default SQLite database is in `.local/`. For a fresh session that resets when the server stops, run `$env:BLANKET_RUN_DB = ':memory:'` before starting the server.

## Try the demo

1. In the coordinator view, find the 20 blankets reserved for North Gate Shelter. The collection desk has 10 of its 30 blankets available.
2. Open the volunteer view in two tabs. Select Asha in one and Kabir in the other before claiming the same pickup from both. One claim succeeds and the other tab reports that it was already claimed.
3. In the coordinator view, click **Revise** and set the shelter total and pickup quantity to 12. The desk now has 18 available, and the shelter still shows zero delivered.
4. In the successful volunteer's tab, refresh and mark the pickup delivered. The shelter now shows 12 delivered and zero reserved.

The browser calls an HTTP API. The API runs the rules in [app/workflow.js](app/workflow.js), then saves the result. Local SQLite checks and writes within one transaction. The AWS version reads a version number from DynamoDB and only writes if that version still matches. A competing request rereads the latest state and reruns the same rules before attempting another write.

```powershell
node --test
```

The integration test sends competing requests to two local server processes sharing a database, changes the allocation after a claim, checks who may confirm delivery, and verifies persistence after a restart.

## AWS deployment

The demo uses selectable volunteer names and has no sign-in. Deploy with fictional data. A real drive would need authenticated coordinator and volunteer roles. The DynamoDB implementation stores one drive in one versioned item, sized for this prototype.

1. In an authorized AWS account, use the AWS SAM CLI from this directory to run `sam build` and `sam deploy --guided`. For a frontend served locally, set `AllowedOrigin` to `http://127.0.0.1:3000`. The stack creates API Gateway, Lambda, a DynamoDB table, and the Lambda execution role.
2. Copy the stack's `ApiBaseUrl` value into `web/config.js` as `window.BLANKET_RUN_API_BASE`. Use the URL without an `/api` suffix. Reload the local page to test the cloud backend.
3. For a hosted demo, deploy the contents of `web/` to Amplify Hosting with `index.html` at the archive root. Redeploy the backend stack with `AllowedOrigin` set to the Amplify site origin. CORS lets the browser call the API from that origin. Anyone with direct API access can still send requests to this demo.

AWS deployment requires a signed-in account with permissions to create the resources. Keep credentials outside the repository and browser code.
