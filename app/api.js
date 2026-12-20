const { WorkflowError, applyAction, previewPlan, presentState } = require('./workflow');

const { driveRequest } = require('./drive');

async function handleRequest({ method, path, body, store, driveStore, token }) {
  try {
    if (method === 'GET' && path === '/api/state') {
      return { status: 200, body: presentState(await store.read()) };
    }

    if (method === 'POST' && path.startsWith('/api/')) {
      const input = body === undefined ? {} : body;
      if (!input || typeof input !== 'object' || Array.isArray(input)) {
        return { status: 400, body: { error: 'Expected a JSON object.' } };
      }
      if (path === '/api/drive') {
        return { status: 200, body: await driveRequest(driveStore, input, token) };
      }
      if (path === '/api/plans/preview') {
        return { status: 200, body: await previewPlan(await store.read(), input) };
      }
      const state = await store.update((current) => applyAction(current, path, input));
      return { status: 200, body: presentState(state) };
    }

    return { status: 404, body: { error: 'This endpoint does not exist.' } };
  } catch (error) {
    if (error instanceof WorkflowError) {
      return { status: error.status, body: { error: error.message } };
    }
    throw error;
  }
}

module.exports = { handleRequest };
