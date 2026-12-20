# Running Dhaaga

## Run locally

Use Node.js 24. The prototype uses fictional data and runs without npm installs or AWS credentials.

```powershell
node server.js
```

Open [the account app](http://localhost:3000/drive.html?local). The default SQLite database is in `.local/`. For a fresh session that resets when the server stops, run `$env:BLANKET_RUN_DB = ':memory:'` before starting the server.

## AWS deployment

Open `drive.html` for the account-based Dhaaga app. The separate coordinator prototype uses `index.html`. Use fictional data only. The public API permits sample logins and does not verify centre identities. The DynamoDB implementation stores one drive in one versioned item, sized for this prototype.

1. In an authorized AWS account, use the AWS SAM CLI from this directory to run `sam build` and `sam deploy --guided`. For the local presentation set `AllowedOrigin` to `http://localhost:3009` and `DelhiDemo` to `true` for the expanded sample on a new drive. The stack creates API Gateway, Lambda, a DynamoDB table, and the Lambda execution role.
2. Save the stack’s `ApiBaseUrl` in `.local/api-3009.txt` without an `/api` suffix. Run `$env:PORT=3009; node server.js` in PowerShell and open `http://localhost:3009/drive.html`. Add `?local` for SQLite.
3. For Amplify Hosting, run `python scripts/package-site.py <ApiBaseUrl>` with the API origin. Manually deploy `.local/dhaaga-site.zip` to the main branch of an Amplify WEB app. Set `HostedOrigin` on the SAM stack to the HTTPS branch origin without a trailing slash, keeping `AllowedOrigin` set for the local dashboard. The archive uses the account app as both the root page and `drive.html`. Every frontend change needs a fresh archive and deployment. CORS does not restrict direct API calls.

AWS deployment requires a signed-in account with permissions to create the resources. Keep credentials outside the repository and browser code.
