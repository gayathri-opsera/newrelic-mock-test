/**
 * Agent Listener endpoints
 * Simulates New Relic agent connection/registration
 * Supports both Node.js and Python agents
 */
const express = require('express');
const router = express.Router();
const store = require('../data/store');

// Valid license keys for this mock server
const VALID_LICENSE_KEYS = [
  'mock_license_key_for_testing_12345678901234567890',
  'test_license_key',
  'NRII-' // Accept any ingest key prefix
];

/**
 * Validate license key - accepts any key for testing flexibility
 */
function isValidLicenseKey(licenseKey) {
  if (!licenseKey) return false;
  // Accept any non-empty license key for mock purposes
  // In a real New Relic, this would validate against their backend
  return true;
}

/**
 * POST /agent_listener/invoke_raw_method
 * Agent connection endpoint (used by NR agents - Node.js, Python, Ruby, etc.)
 */
router.post('/invoke_raw_method', async (req, res) => {
  try {
    const method = req.query.method || req.body.method;
    const licenseKey = req.headers['x-license-key'] || req.query.license_key;

    // Basic license key validation
    if (!isValidLicenseKey(licenseKey)) {
      console.log('Agent connection rejected - no license key provided');
      return res.status(401).json({
        exception: {
          message: 'License key required',
          error_type: 'ForceDisconnectException'
        }
      });
    }

    console.log(`Agent method: ${method} (license key: ${licenseKey?.substring(0, 20)}...)`);

    switch (method) {
      case 'preconnect':
        return handlePreconnect(req, res);
      case 'connect':
        return handleConnect(req, res);
      case 'metric_data':
        return handleMetricData(req, res);
      case 'analytic_event_data':
        return handleAnalyticData(req, res);
      case 'error_data':
        return handleErrorData(req, res);
      case 'error_event_data':
        return handleErrorEventData(req, res);
      case 'transaction_sample_data':
        return handleTransactionData(req, res);
      case 'sql_trace_data':
        return handleSqlTraceData(req, res);
      case 'span_event_data':
        return handleSpanEventData(req, res);
      case 'custom_event_data':
        return handleCustomEventData(req, res);
      case 'log_event_data':
        return handleLogEventData(req, res);
      case 'get_agent_commands':
        return res.json({ return_value: [] });
      case 'agent_command_results':
        return res.json({ return_value: null });
      case 'shutdown':
        console.log('Agent shutdown received');
        return res.json({ return_value: null });
      default:
        console.log(`Unknown agent method: ${method}`);
        return res.json({ return_value: null });
    }
  } catch (err) {
    console.error('Agent listener error:', err);
    res.status(500).json({ error: err.message });
  }
});

/**
 * Handle preconnect - Python agent sends this first
 * Returns the collector host to connect to
 */
async function handlePreconnect(req, res) {
  // Get the host from the request to return as redirect
  const host = req.get('host') || 'localhost:3000';

  console.log(`Preconnect from agent, redirecting to: ${host}`);

  res.json({
    return_value: {
      redirect_host: host,
      security_policies: {}
    }
  });
}

/**
 * Handle agent connect - register/lookup application
 * Supports both Node.js and Python agent payload formats
 */
async function handleConnect(req, res) {
  const payload = req.body;

  // Python agent sends: [{ app_name: [...], language: 'python', ... }]
  // Node.js agent sends: [{ app_name: [...], ... }] or { app_name: '...' }
  let appName, language, host, agentVersion, pid, environment;

  if (Array.isArray(payload) && payload[0]) {
    const agentData = payload[0];
    // app_name can be an array or string
    appName = Array.isArray(agentData.app_name) ? agentData.app_name[0] : agentData.app_name;
    language = agentData.language || 'unknown';
    host = agentData.host || 'unknown';
    agentVersion = agentData.agent_version || 'unknown';
    pid = agentData.pid || 0;
    environment = agentData.environment || [];
  } else {
    appName = payload.app_name || 'Unknown App';
    language = payload.language || 'unknown';
    host = payload.host || 'unknown';
    agentVersion = payload.agent_version || 'unknown';
    pid = payload.pid || 0;
    environment = payload.environment || [];
  }

  appName = appName || 'Unknown App';

  console.log(`Agent connect: ${appName} (${language}) from ${host}, agent v${agentVersion}`);

  // Check if app exists by name
  const apps = await Promise.resolve(store.getApplications());
  let app = apps.find(a => a.name === appName);

  if (!app) {
    // Register new application
    app = await Promise.resolve(store.createApplication({
      name: appName,
      language: language,
      health_status: 'green',
      reporting: true,
      application_summary: {
        response_time: 0,
        throughput: 0,
        error_rate: 0,
        apdex_target: 0.5,
        apdex_score: 1.0,
        host_count: 1,
        instance_count: 1
      }
    }));
    console.log(`Registered new application: ${appName} (ID: ${app.id}, Language: ${language})`);
  } else {
    // Update app with latest language info if needed
    if (app.language === 'unknown' && language !== 'unknown') {
      app.language = language;
    }
    app.last_reported_at = new Date().toISOString();
    console.log(`Agent connected to existing application: ${appName} (ID: ${app.id})`);
  }

  // Store agent run info
  const agentRunId = `${app.id}-${Date.now()}`;
  store.registerAgentRun(agentRunId, {
    applicationId: app.id,
    appName: appName,
    language: language,
    host: host,
    agentVersion: agentVersion,
    pid: pid,
    connectedAt: new Date().toISOString()
  });

  // Return agent config (compatible with both Node.js and Python agents)
  res.json({
    return_value: {
      agent_run_id: agentRunId,
      application_id: app.id,

      // Data collection settings
      collect_errors: true,
      collect_traces: true,
      collect_analytics_events: true,
      collect_custom_events: true,
      collect_error_events: true,
      collect_span_events: true,

      // Performance settings
      apdex_t: 0.5,
      sampling_rate: 1,
      cross_process_id: `12345#${app.id}`,
      encoding_key: 'mock_encoding_key',
      trusted_account_ids: [12345],
      account_id: 12345,
      primary_application_id: app.id,

      // Rules (empty for mock)
      url_rules: [],
      transaction_name_rules: [],
      metric_name_rules: [],
      transaction_segment_terms: [],

      // Event harvest config (Python agent uses this)
      event_harvest_config: {
        harvest_limits: {
          analytic_event_data: 833,
          custom_event_data: 83,
          error_event_data: 8,
          span_event_data: 1000,
          log_event_data: 833
        },
        report_period_ms: 60000
      },

      // Data methods to report
      data_methods: {
        metric_data: true,
        error_data: true,
        analytic_event_data: true,
        span_event_data: true,
        error_event_data: true,
        custom_event_data: true,
        log_event_data: true,
        sql_trace_data: true,
        transaction_sample_data: true
      },

      // Server timestamp
      request_headers_map: {},
      max_payload_size_in_bytes: 1000000,

      messages: [{ message: `Connected to Mock New Relic (${language} agent)`, level: 'INFO' }]
    }
  });
}

/**
 * Handle metric data from agent
 * Format: [agent_run_id, start_time, end_time, [[metric_name, {count, total, ...}], ...]]
 */
async function handleMetricData(req, res) {
  const payload = req.body;

  if (!Array.isArray(payload) || payload.length < 4) {
    console.log('Received metric data with unexpected format:', JSON.stringify(payload).substring(0, 200));
    return res.json({ return_value: null });
  }

  const agentRunId = payload[0];
  const startTime = payload[1];
  const endTime = payload[2];
  const metrics = payload[3] || [];

  // Get application from agent run
  const agentRun = store.getAgentRun(agentRunId);
  if (agentRun) {
    // Process and store metrics
    let totalRequests = 0;
    let totalResponseTime = 0;
    let errorCount = 0;

    for (const metric of metrics) {
      if (!Array.isArray(metric) || metric.length < 2) continue;

      const [metricSpec, metricData] = metric;
      const metricName = typeof metricSpec === 'string' ? metricSpec : metricSpec?.name;

      if (!metricName) continue;

      // Extract key metrics for application summary
      if (metricName.includes('HttpDispatcher') || metricName.includes('WebTransaction')) {
        totalRequests += metricData.call_count || metricData[0] || 0;
        totalResponseTime += metricData.total_call_time || metricData[1] || 0;
      }
      if (metricName.includes('Errors/all')) {
        errorCount += metricData.call_count || metricData[0] || 0;
      }
    }

    // Update application summary
    if (totalRequests > 0 || errorCount > 0) {
      store.updateApplicationMetrics(agentRun.applicationId, {
        requestCount: totalRequests,
        totalResponseTime: totalResponseTime,
        errorCount: errorCount
      });
    }

    console.log(`Received ${metrics.length} metrics from ${agentRun.appName} (requests: ${totalRequests}, errors: ${errorCount})`);
  } else {
    console.log(`Received metric data for unknown agent run: ${agentRunId}`);
  }

  res.json({ return_value: null });
}

/**
 * Handle analytic event data (transaction events)
 */
async function handleAnalyticData(req, res) {
  const payload = req.body;
  const agentRunId = Array.isArray(payload) ? payload[0] : null;
  const events = Array.isArray(payload) && payload[2] ? payload[2] : [];

  const agentRun = store.getAgentRun(agentRunId);
  if (agentRun) {
    store.recordAnalyticEvents(agentRun.applicationId, events.length);
    console.log(`Received ${events.length} analytic events from ${agentRun.appName}`);
  } else {
    console.log(`Received ${events.length} analytic events`);
  }

  res.json({ return_value: null });
}

/**
 * Handle error data (traced errors)
 * Format: [agent_run_id, [[timestamp, path, message, type, params], ...]]
 */
async function handleErrorData(req, res) {
  const payload = req.body;
  const agentRunId = Array.isArray(payload) ? payload[0] : null;
  const errors = Array.isArray(payload) && payload[1] ? payload[1] : [];

  const agentRun = store.getAgentRun(agentRunId);
  if (agentRun) {
    // Record each error
    for (const error of errors) {
      if (Array.isArray(error) && error.length >= 4) {
        store.recordError(agentRun.applicationId, {
          timestamp: error[0],
          path: error[1],
          message: error[2],
          errorType: error[3],
          params: error[4] || {}
        });
      }
    }
    console.log(`Received ${errors.length} traced errors from ${agentRun.appName}`);
  } else {
    console.log(`Received ${errors.length} traced errors`);
  }

  res.json({ return_value: null });
}

/**
 * Handle error event data (error analytics)
 */
async function handleErrorEventData(req, res) {
  const payload = req.body;
  const agentRunId = Array.isArray(payload) ? payload[0] : null;
  const events = Array.isArray(payload) && payload[2] ? payload[2] : [];

  const agentRun = store.getAgentRun(agentRunId);
  if (agentRun) {
    store.recordErrorEvents(agentRun.applicationId, events.length);
    console.log(`Received ${events.length} error events from ${agentRun.appName}`);
  } else {
    console.log(`Received ${events.length} error events`);
  }

  res.json({ return_value: null });
}

/**
 * Handle transaction sample data (transaction traces)
 */
async function handleTransactionData(req, res) {
  const payload = req.body;
  const agentRunId = Array.isArray(payload) ? payload[0] : null;
  const traces = Array.isArray(payload) && payload[1] ? payload[1] : [];

  const agentRun = store.getAgentRun(agentRunId);
  if (agentRun) {
    console.log(`Received ${traces.length} transaction traces from ${agentRun.appName}`);
  } else {
    console.log(`Received ${traces.length} transaction traces`);
  }

  res.json({ return_value: null });
}

/**
 * Handle SQL trace data
 */
async function handleSqlTraceData(req, res) {
  const payload = req.body;
  const traces = Array.isArray(payload) && payload[1] ? payload[1] : [];
  console.log(`Received ${traces.length} SQL traces`);
  res.json({ return_value: null });
}

/**
 * Handle span event data (distributed tracing)
 */
async function handleSpanEventData(req, res) {
  const payload = req.body;
  const agentRunId = Array.isArray(payload) ? payload[0] : null;
  const spans = Array.isArray(payload) && payload[2] ? payload[2] : [];

  const agentRun = store.getAgentRun(agentRunId);
  if (agentRun) {
    console.log(`Received ${spans.length} span events from ${agentRun.appName}`);
  } else {
    console.log(`Received ${spans.length} span events`);
  }

  res.json({ return_value: null });
}

/**
 * Handle custom event data
 */
async function handleCustomEventData(req, res) {
  const payload = req.body;
  const events = Array.isArray(payload) && payload[2] ? payload[2] : [];
  console.log(`Received ${events.length} custom events`);
  res.json({ return_value: null });
}

/**
 * Handle log event data (logs in context)
 */
async function handleLogEventData(req, res) {
  const payload = req.body;
  const logs = Array.isArray(payload) && payload[1] ? payload[1] : [];
  console.log(`Received ${logs.length} log events`);
  res.json({ return_value: null });
}

/**
 * POST /connect
 * Simple connect endpoint for custom agents
 */
router.post('/connect', async (req, res) => {
  try {
    const { app_name, language, host, license_key } = req.body;

    if (!app_name) {
      return res.status(400).json({ error: 'app_name is required' });
    }

    // Check if app exists
    const apps = await Promise.resolve(store.getApplications());
    let app = apps.find(a => a.name === app_name);

    if (!app) {
      app = await Promise.resolve(store.createApplication({
        name: app_name,
        language: language || 'unknown',
        health_status: 'green',
        reporting: true
      }));
      console.log(`Registered new application via /connect: ${app_name} (ID: ${app.id})`);
    }

    res.json({
      success: true,
      application_id: app.id,
      application: app
    });
  } catch (err) {
    console.error('Connect error:', err);
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
