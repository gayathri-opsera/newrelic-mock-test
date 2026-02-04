/**
 * V1 Metrics Query API
 * Used by canary analysis tools to query application metrics
 *
 * Endpoint: GET /v1/metrics?app={app-name}&metric={metric-name}&window={minutes}
 */
const express = require('express');
const router = express.Router();
const store = require('../../data/store');

/**
 * GET /v1/metrics
 * Query metrics for an application by name
 *
 * Query Parameters:
 *   - app: Application name (required)
 *   - metric: Metric to query - errorRate, responseTime, throughput, apdex, all (default: errorRate)
 *   - window: Time window in minutes (default: 5)
 *
 * Response for errorRate:
 *   { "errorRate": <percentage> }
 *
 * Response for all:
 *   { "errorRate": <pct>, "responseTime": <ms>, "throughput": <rpm>, "apdex": <score> }
 */
router.get('/metrics', async (req, res) => {
  try {
    const { app: appName, metric = 'errorRate', window = '5' } = req.query;

    if (!appName) {
      return res.status(400).json({
        error: 'Missing required parameter: app',
        usage: 'GET /v1/metrics?app={app-name}&metric={metric-name}&window={minutes}',
        example: '/v1/metrics?app=vote-dev&metric=errorRate&window=5'
      });
    }

    const windowMinutes = parseInt(window) || 5;

    // Get the application - try exact match first
    let application = store.getApplicationByName(appName);
    let matchedAppName = appName;

    // If not found, try fuzzy matching (partial match)
    if (!application) {
      const allApps = store.getApplications();
      console.log(`[v1/metrics] Exact match not found for "${appName}", trying fuzzy match. Available apps: ${allApps.map(a => a.name).join(', ')}`);

      // Try to find an app that contains the query string or vice versa
      application = allApps.find(app =>
        app.name.toLowerCase().includes(appName.toLowerCase()) ||
        appName.toLowerCase().includes(app.name.toLowerCase())
      );

      if (application) {
        matchedAppName = application.name;
        console.log(`[v1/metrics] Fuzzy match found: "${appName}" -> "${matchedAppName}"`);
      }
    }

    if (!application) {
      // Return zero metrics for unknown apps (don't fail canary analysis)
      const allApps = store.getApplications();
      console.log(`[v1/metrics] Application not found: ${appName} - returning zero metrics. Available: ${allApps.map(a => a.name).join(', ')}`);
      return res.json({
        errorRate: 0,
        responseTime: 0,
        throughput: 0,
        apdex: 1.0,
        _warning: `Application '${appName}' not found - returning default metrics`,
        _availableApps: allApps.map(a => a.name)
      });
    }

    // Get the requested metric
    const metrics = store.getMetricsByAppName(matchedAppName, metric);

    if (!metrics) {
      return res.json({
        errorRate: 0,
        _warning: `No metrics available for '${matchedAppName}'`
      });
    }

    console.log(`[v1/metrics] Query: app=${appName} (matched: ${matchedAppName}), metric=${metric}, window=${windowMinutes}min -> ${JSON.stringify(metrics)}`);

    // Add matched app name to response if different from query
    if (matchedAppName !== appName) {
      metrics._matchedApp = matchedAppName;
    }

    res.json(metrics);
  } catch (err) {
    console.error('[v1/metrics] Error:', err);
    res.status(500).json({ error: err.message });
  }
});

/**
 * GET /v1/metrics/error-rate
 * Shorthand endpoint specifically for error rate queries
 *
 * Query Parameters:
 *   - app: Application name (required)
 *   - window: Time window in minutes (default: 5)
 */
router.get('/metrics/error-rate', async (req, res) => {
  try {
    const { app: appName, window = '5' } = req.query;

    if (!appName) {
      return res.status(400).json({
        error: 'Missing required parameter: app',
        usage: 'GET /v1/metrics/error-rate?app={app-name}&window={minutes}'
      });
    }

    const windowMinutes = parseInt(window) || 5;
    const result = store.getErrorRateByAppName(appName, windowMinutes);

    if (!result) {
      // Return zero for unknown apps
      console.log(`[v1/metrics/error-rate] Application not found: ${appName}`);
      return res.json({
        errorRate: 0,
        _warning: `Application '${appName}' not found`
      });
    }

    console.log(`[v1/metrics/error-rate] Query: app=${appName}, window=${windowMinutes}min -> errorRate=${result.errorRate}%`);

    res.json(result);
  } catch (err) {
    console.error('[v1/metrics/error-rate] Error:', err);
    res.status(500).json({ error: err.message });
  }
});

/**
 * GET /v1/metrics/summary
 * Get a summary of all applications and their metrics
 */
router.get('/metrics/summary', async (req, res) => {
  try {
    const applications = store.getApplications();

    const summary = applications.map(app => {
      const metrics = store.getMetricsByAppName(app.name, 'all');
      return {
        name: app.name,
        id: app.id,
        language: app.language,
        health_status: app.health_status,
        ...metrics
      };
    });

    res.json({
      count: summary.length,
      applications: summary,
      timestamp: new Date().toISOString()
    });
  } catch (err) {
    console.error('[v1/metrics/summary] Error:', err);
    res.status(500).json({ error: err.message });
  }
});

/**
 * GET /v1/metrics/apps
 * Debug endpoint - list all registered app names
 */
router.get('/metrics/apps', async (req, res) => {
  try {
    const applications = store.getApplications();
    const appNames = applications.map(app => ({
      name: app.name,
      id: app.id,
      language: app.language
    }));

    console.log(`[v1/metrics/apps] Registered apps: ${JSON.stringify(appNames)}`);

    res.json({
      count: appNames.length,
      apps: appNames
    });
  } catch (err) {
    console.error('[v1/metrics/apps] Error:', err);
    res.status(500).json({ error: err.message });
  }
});

/**
 * GET /v1/metrics/search
 * Search for apps by partial name match
 */
router.get('/metrics/search', async (req, res) => {
  try {
    const { q } = req.query;

    if (!q) {
      return res.status(400).json({ error: 'Missing query parameter: q' });
    }

    const applications = store.getApplications();
    const matches = applications.filter(app =>
      app.name.toLowerCase().includes(q.toLowerCase())
    );

    console.log(`[v1/metrics/search] Query "${q}" found ${matches.length} matches`);

    res.json({
      query: q,
      count: matches.length,
      matches: matches.map(app => ({
        name: app.name,
        id: app.id,
        language: app.language,
        errorRate: app.application_summary?.error_rate || 0
      }))
    });
  } catch (err) {
    console.error('[v1/metrics/search] Error:', err);
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
