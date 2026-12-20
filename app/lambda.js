const { DynamoDBClient, GetItemCommand, PutItemCommand } = require("@aws-sdk/client-dynamodb");
const { handleRequest } = require("./api");
const { WorkflowError, seedState } = require("./workflow");

const { initialDrive } = require("./drive");
const maximumAttempts = 6;
const maximumStateBytes = 350 * 1024;

function createStore(client, tableName, key, seed) {
  const stateKey = { id: { S: key } };
  async function readSnapshot() {
    const result = await client.send(new GetItemCommand({
      TableName: tableName,
      Key: stateKey,
      ConsistentRead: true,
    }));

    if (!result.Item) {
      return { version: 0, state: seed() };
    }

    return {
      version: Number(result.Item.version.N),
      state: JSON.parse(result.Item.state.S),
    };
  }

  return {
    async read() {
      return (await readSnapshot()).state;
    },

    async update(mutator) {
      for (let attempt = 0; attempt < maximumAttempts; attempt += 1) {
        const { version, state } = await readSnapshot();
        await mutator(state);

        const serialized = JSON.stringify(state);
        if (Buffer.byteLength(serialized, "utf8") > maximumStateBytes) {
          throw new WorkflowError(422, "The demo board has reached its storage limit.");
        }

        // Commit the pickup, stock, and shelter request together. Re-run
        // the workflow against fresh state after any concurrent update.
        const write = new PutItemCommand({
          TableName: tableName,
          Item: {
            ...stateKey,
            version: { N: String(version + 1) },
            state: { S: serialized },
          },
          ...(version === 0
            ? {
                ConditionExpression: "attribute_not_exists(#id)",
                ExpressionAttributeNames: { "#id": "id" },
              }
            : {
                ConditionExpression: "#version = :expected",
                ExpressionAttributeNames: { "#version": "version" },
                ExpressionAttributeValues: { ":expected": { N: String(version) } },
              }),
        });

        try {
          await client.send(write);
          return state;
        } catch (error) {
          if (error.name !== "ConditionalCheckFailedException") {
            throw error;
          }
        }
      }

      throw new WorkflowError(409, "The board changed while saving. Refresh and try again.");
    },
  };
}

function response(status, body) {
  return {
    statusCode: status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
    body: JSON.stringify(body),
  };
}

const client = new DynamoDBClient({});
const store = createStore(client, process.env.TABLE_NAME, "demo", seedState);
function seedDrive() {
  const state = initialDrive();
  if (process.env.DELHI_DEMO === "true") require("./populate").populate(state);
  return state;
}
const driveStore = createStore(client, process.env.TABLE_NAME, "drive", seedDrive);

async function handler(event) {
  let body;
  if (event.body) {
    try {
      const text = event.isBase64Encoded
        ? Buffer.from(event.body, "base64").toString("utf8")
        : event.body;
      body = JSON.parse(text);
    } catch {
      return response(400, { error: "Request body must be valid JSON." });
    }
  }

  try {
    const result = await handleRequest({
      method: event.requestContext.http.method,
      path: event.rawPath,
      body,
      store, driveStore, token: event.headers?.authorization?.slice(7),
    });
    return response(result.status, result.body);
  } catch (error) {
    console.error("Blanket Run request failed", error);
    return response(500, { error: "The board could not be loaded or updated. Try again." });
  }
}

module.exports = { handler };
