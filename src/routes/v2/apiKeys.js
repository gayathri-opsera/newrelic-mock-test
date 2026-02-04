/**
 * API Keys management endpoints
 * Simulates New Relic's API key management workflow
 * Supports both sync (in-memory) and async (DynamoDB) stores
 */
const express = require('express');
const router = express.Router();
const store = require('../../data/store');
const { requirePermission } = require('../../middleware/auth');

/**
 * GET /v2/api_keys.json
 * List all API keys for the account
 */
router.get('/api_keys.json', requirePermission('read', 'admin'), async (req, res) => {
  try {
    const accountId = req.query.account_id || req.accountId;
    const keys = await Promise.resolve(store.getApiKeys(accountId));

    res.json({
      api_keys: keys,
      _meta: {
        total: Array.isArray(keys) ? keys.length : 0,
        account_id: accountId
      }
    });
  } catch (err) {
    console.error('Error getting API keys:', err);
    res.status(500).json({ error: { title: 'Internal Error', message: err.message } });
  }
});

/**
 * GET /v2/api_keys/:id.json
 * Get a specific API key by ID
 */
router.get('/api_keys/:id.json', requirePermission('read', 'admin'), async (req, res) => {
  try {
    const key = await Promise.resolve(store.getApiKey(req.params.id));

    if (!key) {
      return res.status(404).json({
        error: { title: 'Not Found', message: `API key with ID ${req.params.id} not found` }
      });
    }

    res.json({ api_key: key });
  } catch (err) {
    console.error('Error getting API key:', err);
    res.status(500).json({ error: { title: 'Internal Error', message: err.message } });
  }
});

/**
 * POST /v2/api_keys.json
 * Create a new API key
 */
router.post('/api_keys.json', requirePermission('write', 'admin'), async (req, res) => {
  try {
    const input = req.body.api_key || req.body;

    if (!input.name) {
      return res.status(400).json({
        error: { title: 'Bad Request', message: 'API key name is required' }
      });
    }

    const validTypes = ['USER', 'INGEST', 'BROWSER'];
    if (input.type && !validTypes.includes(input.type)) {
      return res.status(400).json({
        error: { title: 'Bad Request', message: `Invalid key type. Must be one of: ${validTypes.join(', ')}` }
      });
    }

    const newKey = await Promise.resolve(store.createApiKey({
      name: input.name,
      type: input.type || 'USER',
      notes: input.notes,
      accountId: input.account_id || req.accountId,
      userId: req.apiKeyInfo?.userId,
      permissions: input.permissions
    }));

    res.status(201).json({
      api_key: newKey,
      _notice: 'IMPORTANT: Save this API key now. The full key value will not be shown again.'
    });
  } catch (err) {
    console.error('Error creating API key:', err);
    res.status(500).json({ error: { title: 'Internal Error', message: err.message } });
  }
});

/**
 * PUT /v2/api_keys/:id.json
 * Update an existing API key (name and notes only)
 */
router.put('/api_keys/:id.json', requirePermission('write', 'admin'), async (req, res) => {
  try {
    const input = req.body.api_key || req.body;
    const updatedKey = await Promise.resolve(store.updateApiKey(req.params.id, {
      name: input.name,
      notes: input.notes
    }));

    if (!updatedKey) {
      return res.status(404).json({
        error: { title: 'Not Found', message: `API key with ID ${req.params.id} not found` }
      });
    }

    res.json({ api_key: updatedKey });
  } catch (err) {
    console.error('Error updating API key:', err);
    res.status(500).json({ error: { title: 'Internal Error', message: err.message } });
  }
});

/**
 * DELETE /v2/api_keys/:id.json
 * Delete/revoke an API key
 */
router.delete('/api_keys/:id.json', requirePermission('admin'), async (req, res) => {
  try {
    const deleted = await Promise.resolve(store.deleteApiKey(req.params.id));

    if (!deleted) {
      return res.status(404).json({
        error: { title: 'Not Found', message: `API key with ID ${req.params.id} not found` }
      });
    }

    res.json({ success: true, message: `API key ${req.params.id} has been revoked` });
  } catch (err) {
    console.error('Error deleting API key:', err);
    res.status(500).json({ error: { title: 'Internal Error', message: err.message } });
  }
});

/**
 * POST /v2/api_keys/:id/rotate.json
 * Rotate an API key
 */
router.post('/api_keys/:id/rotate.json', requirePermission('admin'), async (req, res) => {
  try {
    const existingKey = await Promise.resolve(store.getApiKey(req.params.id));

    if (!existingKey) {
      return res.status(404).json({
        error: { title: 'Not Found', message: `API key with ID ${req.params.id} not found` }
      });
    }

    await Promise.resolve(store.deleteApiKey(req.params.id));

    const newKey = await Promise.resolve(store.createApiKey({
      name: existingKey.name,
      type: existingKey.type,
      notes: (existingKey.notes || '') + ' (rotated)',
      accountId: existingKey.accountId,
      userId: existingKey.userId,
      permissions: existingKey.permissions
    }));

    res.json({
      api_key: newKey,
      rotated_from: req.params.id,
      _notice: 'IMPORTANT: Save this new API key now. The full key value will not be shown again.'
    });
  } catch (err) {
    console.error('Error rotating API key:', err);
    res.status(500).json({ error: { title: 'Internal Error', message: err.message } });
  }
});

/**
 * POST /v2/api_keys/validate.json
 * Validate an API key
 */
router.post('/api_keys/validate.json', async (req, res) => {
  try {
    const keyToValidate = req.body.key || req.body.api_key;

    if (!keyToValidate) {
      return res.status(400).json({
        error: { title: 'Bad Request', message: 'Please provide a key to validate' }
      });
    }

    const validation = await Promise.resolve(store.validateApiKey(keyToValidate));

    if (!validation.valid) {
      return res.status(401).json({ valid: false, error: validation.error });
    }

    res.json({
      valid: true,
      key_info: {
        id: validation.key.id,
        name: validation.key.name,
        type: validation.key.type,
        account_id: validation.key.accountId,
        permissions: validation.key.permissions
      }
    });
  } catch (err) {
    console.error('Error validating API key:', err);
    res.status(500).json({ error: { title: 'Internal Error', message: err.message } });
  }
});

module.exports = router;
