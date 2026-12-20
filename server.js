const { createServer } = require('node:http');
const { mkdirSync } = require('node:fs');
const { readFile } = require('node:fs/promises');
const { dirname, extname, join } = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { handleRequest } = require('./app/api');
const { initialDrive } = require('./app/drive');
const { seedState } = require('./app/workflow');

const databasePath = process.env.BLANKET_RUN_DB || join(__dirname, '.local', 'blanket-run.sqlite');
if (databasePath !== ':memory:') mkdirSync(dirname(databasePath), { recursive: true });
const db = new DatabaseSync(databasePath);
db.exec('PRAGMA busy_timeout = 3000');
db.exec('CREATE TABLE IF NOT EXISTS drive (id INTEGER PRIMARY KEY, state TEXT NOT NULL)');
const readState = db.prepare('SELECT state FROM drive WHERE id = ?');
const writeState = db.prepare('INSERT INTO drive VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET state = excluded.state');
function makeStore(id, seed) {
  return {
    read() {
      const row = readState.get(id);
      return row ? JSON.parse(row.state) : seed();
    },
    update(mutator) {
      db.exec('BEGIN IMMEDIATE');
      try {
        const state = this.read();
        mutator(state);
        writeState.run(id, JSON.stringify(state));
        db.exec('COMMIT');
        return state;
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    },
  };
}
const store = makeStore(1, seedState);
const driveStore = makeStore(2, initialDrive);

const contentTypes = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
};

function sendJson(response, status, body) {
  response.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  response.end(JSON.stringify(body));
}

async function readBody(request) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > 16384) {
      request.resume();
      return { error: 'The request is too large.', status: 413 };
    }
    chunks.push(chunk);
  }
  try {
    return { body: size ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : undefined };
  } catch {
    return { error: 'The request body is invalid JSON.', status: 400 };
  }
}

const server = createServer(async (request, response) => {
  try {
    const { pathname: path } = new URL(request.url, 'http://localhost');
    if (path.startsWith('/api/')) {
      const input = request.method === 'POST' ? await readBody(request) : {};
      if (input.error) return sendJson(response, input.status, { error: input.error });
      const result = await handleRequest({ method: request.method, path, body: input.body, store, driveStore, token: request.headers.authorization?.slice(7) });
      return sendJson(response, result.status, result.body);
    }

    // An optional local demo setting only applies to the chosen frontend port.
    if (path === '/config.js' && request.method === 'GET') {
      let cloud = '';
      try {
        cloud = (await readFile(join(__dirname, '.local', 'api-' + server.address().port + '.txt'), 'utf8')).trim();
      } catch (error) {
        if (error.code !== 'ENOENT') throw error;
      }
      if (/^https:\/\/[a-z0-9]+\.execute-api\.[a-z0-9-]+\.amazonaws\.com$/.test(cloud)) {
        response.writeHead(200, { 'Content-Type': contentTypes['.js'], 'Cache-Control': 'no-store' });
        return response.end('window.BLANKET_RUN_API_BASE = new URLSearchParams(location.search).has("local") ? "" : ' + JSON.stringify(cloud) + ';');
      }
    }
    const file = path === '/' ? 'index.html' : path.slice(1);
    const contentType = contentTypes[extname(file)];
    if (request.method === 'GET' && /^[a-zA-Z0-9_-]+\.[a-z0-9]+$/.test(file) && contentType) {
      try {
        const contents = await readFile(join(__dirname, 'web', file));
        response.writeHead(200, { 'Content-Type': contentType });
        return response.end(contents);
      } catch (error) {
        if (error.code !== 'ENOENT') throw error;
      }
    }
    sendJson(response, 404, { error: 'Page not found.' });
  } catch (error) {
    console.error(error);
    sendJson(response, 500, { error: 'Something went wrong. Please try again.' });
  }
});

server.listen(Number(process.env.PORT || 3000), '127.0.0.1', () => {
  console.log(`Blanket Run is available at http://127.0.0.1:${server.address().port}`);
});
