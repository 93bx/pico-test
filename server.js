const path = require('path');
const express = require('express');
const { validateConfig } = require('./src/config');
const picoClient = require('./src/picoClient');

validateConfig();

const app = express();
app.use(express.json());

app.use((req, res, next) => {
  const start = Date.now();
  res.on('finish', () => {
    const ms = Date.now() - start;
    console.log(`[${new Date().toISOString()}] ${req.method} ${req.path} ${res.statusCode} ${ms}ms`);
  });
  next();
});

app.use(express.static(path.join(__dirname, 'public')));

function jsonError(res, status, message, details) {
  res.status(status).json({ error: message, ...(details && { details }) });
}

app.post('/api/ping', async (req, res) => {
  try {
    const body = req.body || {};
    const result = await picoClient.ping({
      baseUrl: body.baseUrl,
      target: body.target,
      source: body.source,
    });
    res.json(result);
  } catch (err) {
    console.error('[ping]', err.message);
    console.error('[ping]', err);
    jsonError(res, err.message.includes('Run Ping') ? 400 : 500, err.message);
  }
});

app.post('/api/transaction', async (req, res) => {
  try {
    const { amount, orderCheckNumber, sourceTransactionId, transactionType, metadata } = req.body || {};
    if (amount == null || !orderCheckNumber || !sourceTransactionId) {
      return jsonError(res, 400, 'Missing amount, orderCheckNumber, or sourceTransactionId');
    }
    const result = await picoClient.call('transaction', {
      amount: Number(amount),
      orderCheckNumber: Number(orderCheckNumber),
      sourceTransactionId: String(sourceTransactionId),
      transactionType: transactionType || 'sale',
    }, { metadata: metadata || {} });
    res.json(result);
  } catch (err) {
    console.error('[transaction]', err.message);
    jsonError(res, err.message === 'Run Ping first to get communication key' ? 400 : 500, err.message);
  }
});

app.post('/api/cancelTransaction', async (req, res) => {
  try {
    const { sourceTransactionId, metadata } = req.body || {};
    if (!sourceTransactionId) {
      return jsonError(res, 400, 'Missing sourceTransactionId');
    }
    const result = await picoClient.call('cancelTransaction', {
      sourceTransactionId: String(sourceTransactionId),
    }, { metadata: metadata || {} });
    res.json(result);
  } catch (err) {
    console.error('[cancelTransaction]', err.message);
    jsonError(res, err.message === 'Run Ping first to get communication key' ? 400 : 500, err.message);
  }
});

app.post('/api/reconciliation', async (req, res) => {
  try {
    const { reconcileId } = req.body || {};
    if (!reconcileId) {
      return jsonError(res, 400, 'Missing reconcileId');
    }
    const result = await picoClient.call('reconciliation', {
      reconcileId: String(reconcileId),
    });
    res.json(result);
  } catch (err) {
    console.error('[reconciliation]', err.message);
    jsonError(res, err.message === 'Run Ping first to get communication key' ? 400 : 500, err.message);
  }
});

app.post('/api/getTransactionHistory', async (req, res) => {
  try {
    const { page, pageSize, startDate, endDate } = req.body || {};
    const result = await picoClient.call('getTransactionHistory', {
      page: page != null ? Number(page) : 1,
      pageSize: pageSize != null ? Number(pageSize) : 20,
      startDate: startDate || new Date().toISOString().slice(0, 19),
      endDate: endDate || new Date().toISOString().slice(0, 19),
    });
    res.json(result);
  } catch (err) {
    console.error('[getTransactionHistory]', err.message);
    jsonError(res, err.message === 'Run Ping first to get communication key' ? 400 : 500, err.message);
  }
});

app.post('/api/getTransactionByUUID', async (req, res) => {
  try {
    const { sourceTransactionId, uuid } = req.body || {};
    const id = sourceTransactionId || uuid;
    if (!id) {
      return jsonError(res, 400, 'Missing sourceTransactionId or uuid');
    }
    const result = await picoClient.call('getTransactionByUUID', {
      sourceTransactionId: String(id),
    });
    res.json(result);
  } catch (err) {
    console.error('[getTransactionByUUID]', err.message);
    jsonError(res, err.message === 'Run Ping first to get communication key' ? 400 : 500, err.message);
  }
});

app.post('/api/getReconciliationHistory', async (req, res) => {
  try {
    const { page, pageSize, startDate, endDate } = req.body || {};
    const result = await picoClient.call('getReconciliationHistory', {
      page: page != null ? Number(page) : 1,
      pageSize: pageSize != null ? Number(pageSize) : 20,
      startDate: startDate || new Date().toISOString().slice(0, 19),
      endDate: endDate || new Date().toISOString().slice(0, 19),
    });
    res.json(result);
  } catch (err) {
    console.error('[getReconciliationHistory]', err.message);
    jsonError(res, err.message === 'Run Ping first to get communication key' ? 400 : 500, err.message);
  }
});

app.post('/api/getReconciliationByUUID', async (req, res) => {
  try {
    const { reconcileId } = req.body || {};
    if (!reconcileId) {
      return jsonError(res, 400, 'Missing reconcileId');
    }
    const result = await picoClient.call('getReconciliationByUUID', {
      reconcileId: String(reconcileId),
    });
    res.json(result);
  } catch (err) {
    console.error('[getReconciliationByUUID]', err.message);
    jsonError(res, err.message === 'Run Ping first to get communication key' ? 400 : 500, err.message);
  }
});

app.get('/api/config', (req, res) => {
  const { PICO_BASE_URL } = require('./src/config');
  res.json({
    baseUrl: PICO_BASE_URL,
    hasSession: picoClient.hasSession(),
  });
});

const PORT = process.env.PORT || 7000;
app.listen(PORT, () => {
  console.log(`PICO Test server at http://localhost:${PORT}`);
  console.log('Logs: each request and errors will appear below.\n');
});
