const express = require('express');
const router = express.Router();
const store = require('../../data/store');

/**
 * GET /v2/deployments.json
 * List deployments (optionally filtered by application_id)
 */
router.get('/deployments.json', (req, res) => {
  const applicationId = req.query.application_id;
  let deployments = store.getDeployments(applicationId);

  // Sort by timestamp descending (most recent first)
  deployments = deployments.sort((a, b) =>
    new Date(b.timestamp) - new Date(a.timestamp)
  );

  // Pagination
  const page = parseInt(req.query.page) || 1;
  const perPage = Math.min(parseInt(req.query.per_page) || 25, 100);
  const startIndex = (page - 1) * perPage;
  const endIndex = startIndex + perPage;
  const paginatedDeployments = deployments.slice(startIndex, endIndex);

  res.set({
    'X-Total-Count': deployments.length.toString(),
    'X-Page': page.toString(),
    'X-Per-Page': perPage.toString()
  });

  res.json({
    deployments: paginatedDeployments
  });
});

/**
 * POST /v2/deployments.json
 * Record a new deployment
 */
router.post('/deployments.json', (req, res) => {
  if (!req.body.deployment || !req.body.deployment.revision) {
    return res.status(400).json({
      error: {
        title: 'Bad Request',
        message: 'Deployment revision is required'
      }
    });
  }

  const deployment = store.createDeployment(req.body);
  res.status(201).json({ deployment });
});

module.exports = router;
