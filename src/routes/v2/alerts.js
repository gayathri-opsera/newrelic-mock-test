const express = require('express');
const router = express.Router();
const store = require('../../data/store');

/**
 * GET /v2/alerts_policies.json
 * List all alert policies
 */
router.get('/alerts_policies.json', (req, res) => {
  let policies = store.getAlertPolicies();

  // Support filtering by name
  if (req.query.filter && req.query.filter.name) {
    const nameFilter = req.query.filter.name.toLowerCase();
    policies = policies.filter(p =>
      p.name.toLowerCase().includes(nameFilter)
    );
  }

  // Pagination
  const page = parseInt(req.query.page) || 1;
  const perPage = Math.min(parseInt(req.query.per_page) || 25, 100);
  const startIndex = (page - 1) * perPage;
  const endIndex = startIndex + perPage;
  const paginatedPolicies = policies.slice(startIndex, endIndex);

  res.set({
    'X-Total-Count': policies.length.toString(),
    'X-Page': page.toString(),
    'X-Per-Page': perPage.toString()
  });

  res.json({
    policies: paginatedPolicies
  });
});

/**
 * POST /v2/alerts_policies.json
 * Create a new alert policy
 */
router.post('/alerts_policies.json', (req, res) => {
  if (!req.body.policy || !req.body.policy.name) {
    return res.status(400).json({
      error: {
        title: 'Bad Request',
        message: 'Policy name is required'
      }
    });
  }

  const policy = store.createAlertPolicy(req.body);
  res.status(201).json({ policy });
});

/**
 * PUT /v2/alerts_policies/:id.json
 * Update an alert policy
 */
router.put('/alerts_policies/:id.json', (req, res) => {
  const id = req.params.id;
  const policy = store.updateAlertPolicy(id, req.body);

  if (!policy) {
    return res.status(404).json({
      error: {
        title: 'Not Found',
        message: `Alert policy with ID ${id} not found`
      }
    });
  }

  res.json({ policy });
});

/**
 * DELETE /v2/alerts_policies/:id.json
 * Delete an alert policy
 */
router.delete('/alerts_policies/:id.json', (req, res) => {
  const id = req.params.id;
  const deleted = store.deleteAlertPolicy(id);

  if (!deleted) {
    return res.status(404).json({
      error: {
        title: 'Not Found',
        message: `Alert policy with ID ${id} not found`
      }
    });
  }

  res.json({ policy: { id: parseInt(id) } });
});

/**
 * GET /v2/alerts_conditions.json
 * List alert conditions (optionally filtered by policy_id)
 */
router.get('/alerts_conditions.json', (req, res) => {
  const policyId = req.query.policy_id;
  const conditions = store.getAlertConditions(policyId);

  // Pagination
  const page = parseInt(req.query.page) || 1;
  const perPage = Math.min(parseInt(req.query.per_page) || 25, 100);
  const startIndex = (page - 1) * perPage;
  const endIndex = startIndex + perPage;
  const paginatedConditions = conditions.slice(startIndex, endIndex);

  res.set({
    'X-Total-Count': conditions.length.toString(),
    'X-Page': page.toString(),
    'X-Per-Page': perPage.toString()
  });

  res.json({
    conditions: paginatedConditions
  });
});

/**
 * POST /v2/alerts_conditions/policies/:policy_id.json
 * Create a new alert condition
 */
router.post('/alerts_conditions/policies/:policy_id.json', (req, res) => {
  const policyId = req.params.policy_id;

  // Verify policy exists
  const policy = store.getAlertPolicy(policyId);
  if (!policy) {
    return res.status(404).json({
      error: {
        title: 'Not Found',
        message: `Alert policy with ID ${policyId} not found`
      }
    });
  }

  if (!req.body.condition || !req.body.condition.name) {
    return res.status(400).json({
      error: {
        title: 'Bad Request',
        message: 'Condition name is required'
      }
    });
  }

  const condition = store.createAlertCondition(policyId, req.body);
  res.status(201).json({ condition });
});

module.exports = router;
