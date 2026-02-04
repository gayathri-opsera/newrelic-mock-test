const express = require('express');
const router = express.Router();
const store = require('../../data/store');

/**
 * GET /v2/applications.json
 * List all applications
 */
router.get('/applications.json', async (req, res) => {
  try {
    const applications = await Promise.resolve(store.getApplications());

    // Support filtering
    let filtered = [...(applications || [])];

    if (req.query.filter && req.query.filter.name) {
      const nameFilter = req.query.filter.name.toLowerCase();
      filtered = filtered.filter(app =>
        app.name.toLowerCase().includes(nameFilter)
      );
    }

    if (req.query.filter && req.query.filter.ids) {
      const ids = req.query.filter.ids.split(',').map(id => parseInt(id));
      filtered = filtered.filter(app => ids.includes(app.id));
    }

    if (req.query.filter && req.query.filter.language) {
      filtered = filtered.filter(app =>
        app.language === req.query.filter.language
      );
    }

    // Pagination
    const page = parseInt(req.query.page) || 1;
    const perPage = Math.min(parseInt(req.query.per_page) || 25, 100);
    const startIndex = (page - 1) * perPage;
    const endIndex = startIndex + perPage;
    const paginatedApps = filtered.slice(startIndex, endIndex);

    // Set pagination headers
    res.set({
      'X-Total-Count': filtered.length.toString(),
      'X-Page': page.toString(),
      'X-Per-Page': perPage.toString()
    });

    res.json({
      applications: paginatedApps
    });
  } catch (err) {
    console.error('Error getting applications:', err);
    res.status(500).json({ error: { title: 'Internal Error', message: err.message } });
  }
});

/**
 * GET /v2/applications/:id.json
 * Get a specific application
 */
router.get('/applications/:id.json', async (req, res) => {
  try {
    const id = req.params.id;
    const application = await Promise.resolve(store.getApplication(id));

    if (!application) {
      return res.status(404).json({
        error: {
          title: 'Not Found',
          message: `Application with ID ${id} not found`
        }
      });
    }

    res.json({ application });
  } catch (err) {
    console.error('Error getting application:', err);
    res.status(500).json({ error: { title: 'Internal Error', message: err.message } });
  }
});

/**
 * POST /v2/applications.json
 * Register/create a new application (agent registration)
 */
router.post('/applications.json', async (req, res) => {
  try {
    const input = req.body.application || req.body;

    if (!input.name) {
      return res.status(400).json({
        error: { title: 'Bad Request', message: 'Application name is required' }
      });
    }

    const application = await Promise.resolve(store.createApplication({
      name: input.name,
      language: input.language || 'unknown',
      health_status: input.health_status || 'gray',
      reporting: true,
      accountId: req.accountId || 12345,
      application_summary: input.application_summary || {
        response_time: 0,
        throughput: 0,
        error_rate: 0,
        apdex_target: 0.5,
        apdex_score: 1.0,
        host_count: 1,
        instance_count: 1
      },
      settings: input.settings || {
        app_apdex_threshold: 0.5,
        end_user_apdex_threshold: 7.0,
        enable_real_user_monitoring: true,
        use_server_side_config: false
      }
    }));

    res.status(201).json({ application });
  } catch (err) {
    console.error('Error creating application:', err);
    res.status(500).json({ error: { title: 'Internal Error', message: err.message } });
  }
});

/**
 * PUT /v2/applications/:id.json
 * Update application settings
 */
router.put('/applications/:id.json', async (req, res) => {
  try {
    const id = req.params.id;
    const application = await Promise.resolve(store.updateApplication(id, req.body));

    if (!application) {
      return res.status(404).json({
        error: {
          title: 'Not Found',
          message: `Application with ID ${id} not found`
        }
      });
    }

    res.json({ application });
  } catch (err) {
    console.error('Error updating application:', err);
    res.status(500).json({ error: { title: 'Internal Error', message: err.message } });
  }
});

module.exports = router;
