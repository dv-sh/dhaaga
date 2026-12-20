# Run Dhaaga

[Live demo](https://main.d2mqg34qa26fdk.amplifyapp.com/) | [Delivery guide](DELIVERY.md) | [Project overview](../README.md)

## Run locally

Use Node.js 24. No AWS account or extra packages are needed.

```sh
node server.js
```

Open [Dhaaga](http://localhost:3000/drive.html?local). The root page on the local server opens the [earlier coordinator prototype](legacy/COORDINATOR.md).

SQLite saves data in `.local/`. For a fresh demo that disappears when you stop the server, run `$env:BLANKET_RUN_DB = ':memory:'` in PowerShell before starting it.

## How booking works

![Amplify serves the website. API Gateway passes the booking request to Lambda. Lambda checks the trip and DynamoDB saves it.](art/aws.svg)

The browser sends the booking to API Gateway. Lambda checks the volunteer, route and stock. It saves the trip, available stock and shelter request together.

![Asha and Kabir both try to book the same five jackets. Only Asha’s booking succeeds.](art/race.svg)

Suppose both requests read version 12 of the drive. Asha’s booking saves version 13. Kabir’s request can only save if the version is still 12, so DynamoDB rejects that write. Lambda reads version 13, sees no jackets left and tells Kabir the trip is unavailable.

The [Lambda code](../app/lambda.js) allows up to six attempts. The local app uses a [SQLite transaction](../server.js) to protect the same updates.

## AWS deployment

Use fictional details only. The demo allows sample sign-ins, does not verify centre identities and stores the whole drive in one DynamoDB item. Use an authorised AWS account and keep credentials outside the repo. AWS usage may cost money.

### Deploy the backend

From the repository root, use the AWS SAM CLI.

```sh
sam build
sam deploy --guided
```

The [template](../template.yaml) creates the API, Lambda function, DynamoDB table and permissions. Set `AllowedOrigin` to `http://localhost:3009`. Set `DelhiDemo` to `true` to populate a new drive with Delhi sample data.

### Connect a local browser to AWS

Save the stack’s `ApiBaseUrl` in `.local/api-3009.txt` without adding `/api`. In PowerShell, run

```powershell
$env:PORT = 3009
node server.js
```

Open [the AWS-backed drive](http://localhost:3009/drive.html) or [the separate SQLite drive](http://localhost:3009/drive.html?local).

### Publish the website

Run `python scripts/package-site.py <ApiBaseUrl>` with the API origin. Upload `.local/dhaaga-site.zip` to the main branch of an Amplify WEB app. Both the root page and `drive.html` open Dhaaga.

Set `HostedOrigin` on the SAM stack to the HTTPS branch origin without a trailing slash. Keep `AllowedOrigin` for the local dashboard. CORS controls browser access only.

Rebuild and upload the ZIP after each frontend change. Pushing to GitHub alone won’t update this manual deployment.
