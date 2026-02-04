const express = require('express');
const router = express.Router();
const store = require('../../data/store');

/**
 * Helper to find application by ID or name
 */
async function findApplication(idOrName) {
  // Try by ID first
  let app = await Promise.resolve(store.getApplication(idOrName));

  if (!app) {
    // Try by name
    const apps = await Promise.resolve(store.getApplications());
    app = apps.find(a => a.name === idOrName || a.name.toLowerCase() === idOrName.toLowerCase());
  }

  return app;
}

/**
 * Generate metric values based on metric name
 */
function generateMetricValues(metricName) {
  switch (metricName) {
    case 'HttpDispatcher':
      return {
        average_response_time: Math.floor(Math.random() * 150) + 50,
        calls_per_minute: Math.floor(Math.random() * 400) + 100,
        call_count: Math.floor(Math.random() * 2000) + 500
      };
    case 'Errors/all':
      return {
        error_count: Math.floor(Math.random() * 20),
        errors_per_minute: Math.random() * 2
      };
    case 'Apdex':
      return {
        score: Math.random() * 0.2 + 0.8,  // 0.8 - 1.0
        s: Math.floor(Math.random() * 800) + 200,
        t: Math.floor(Math.random() * 100) + 20,
        f: Math.floor(Math.random() * 50),
        count: Math.floor(Math.random() * 1000) + 200
      };
    case 'WebTransaction':
      return {
        average_response_time: Math.floor(Math.random() * 200) + 30,
        calls_per_minute: Math.floor(Math.random() * 300) + 50,
        call_count: Math.floor(Math.random() * 1500) + 300
      };
    case 'Memory/Heap/Used':
      return {
        used_mb_by_host: Math.floor(Math.random() * 512) + 256
      };
    case 'CPU':
      return {
        percent: Math.random() * 60 + 10
      };
    case 'External/all':
    case 'Datastore/all':
      return {
        average_response_time: Math.floor(Math.random() * 100) + 10,
        calls_per_minute: Math.floor(Math.random() * 200) + 20,
        call_count: Math.floor(Math.random() * 1000) + 100
      };
    default:
      return {
        value: Math.random() * 100
      };
  }
}

/**
 * GET /v2/applications/:id/metrics.json
 * List available metrics for an application
 * Supports both app ID and app name lookup
 */
router.get('/applications/:id/metrics.json', async (req, res) => {
  try {
    const idOrName = req.params.id;
    const application = await findApplication(idOrName);

    if (!application) {
      return res.status(404).json({
        error: { title: 'Not Found', message: `Application '${idOrName}' not found` }
      });
    }

    // Get requested metric names from query
    let names = req.query.names || req.query['names[]'];
    if (names) {
      names = Array.isArray(names) ? names : [names];
    }

    // If specific metrics requested, return their current values
    if (names && names.length > 0) {
      const metrics = names.map(name => ({
        name,
        values: generateMetricValues(name)
      }));

      return res.json({ metrics });
    }

    // Otherwise return catalog of available metrics
    const catalog = await Promise.resolve(store.getMetricsCatalog());
    const metrics = Object.entries(catalog || {}).map(([name, data]) => ({
      name,
      values: data.values
    }));

    let filtered = metrics;
    if (req.query.name) {
      const nameFilter = req.query.name.toLowerCase();
      filtered = metrics.filter(m => m.name.toLowerCase().includes(nameFilter));
    }

    res.json({ metrics: filtered });
  } catch (err) {
    console.error('Error getting metrics:', err);
    res.status(500).json({ error: { title: 'Internal Error', message: err.message } });
  }
});

/**
 * GET /v2/applications/:id/metrics/data.json
 * Get metric timeslice data
 * Supports both app ID and app name lookup
 */
router.get('/applications/:id/metrics/data.json', async (req, res) => {
  try {
    const idOrName = req.params.id;
    const application = await findApplication(idOrName);

    if (!application) {
      return res.status(404).json({
        error: { title: 'Not Found', message: `Application '${idOrName}' not found` }
      });
    }

    const now = new Date();
    const fromTime = req.query.from ? new Date(req.query.from) : new Date(now - 30 * 60 * 1000);
    const toTime = req.query.to ? new Date(req.query.to) : now;

    let names = req.query.names || req.query['names[]'];
    names = names ? (Array.isArray(names) ? names : [names]) : ['HttpDispatcher'];

    let values = req.query.values || req.query['values[]'];
    values = values ? (Array.isArray(values) ? values : [values]) : ['call_count', 'average_response_time'];

    const metricData = names.map(name => ({
      name,
      timeslices: generateTimeslices(fromTime, toTime, name)
    }));

    res.json({
      metric_data: {
        from: fromTime.toISOString(),
        to: toTime.toISOString(),
        metrics_not_found: [],
        metrics_found: names,
        metrics: metricData
      }
    });
  } catch (err) {
    console.error('Error getting metric data:', err);
    res.status(500).json({ error: { title: 'Internal Error', message: err.message } });
  }
});

function generateTimeslices(from, to, metricName) {
  const timeslices = [];
  const interval = 60 * 1000;
  let current = new Date(from);

  while (current <= to) {
    const timeslice = {
      from: current.toISOString(),
      to: new Date(current.getTime() + interval).toISOString(),
      values: generateMetricValues(metricName)
    };

    timeslices.push(timeslice);
    current = new Date(current.getTime() + interval);
  }

  return timeslices;
}

module.exports = router;
