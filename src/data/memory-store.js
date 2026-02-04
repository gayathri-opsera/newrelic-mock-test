/**
 * In-memory data store for Mock New Relic API
 * Clean, minimal test data
 */

// Helper to generate New Relic-style API keys
function generateApiKey(type) {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  const keyLength = 32;
  let key = '';
  for (let i = 0; i < keyLength; i++) {
    key += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  const prefixes = { USER: 'NRAK', INGEST: 'NRII', BROWSER: 'NRJS' };
  return `${prefixes[type] || 'NRAK'}-${key}`;
}

// Initial clean data
const initialData = {
  apiKeys: [
    {
      id: 1,
      key: 'NRAK-DEFAULTADMINKEY1234567890123',
      keyLastFour: '0123',
      name: 'Default Admin Key',
      type: 'USER',
      accountId: 12345,
      userId: 1001,
      createdAt: new Date().toISOString(),
      notes: 'Default admin key for API access',
      permissions: ['read', 'write', 'admin']
    }
  ],

  users: [
    { id: 1001, email: 'admin@example.com', name: 'Admin User', role: 'admin' }
  ],

  applications: [],

  // Agent tracking data
  agentRuns: {},  // agentRunId -> { applicationId, appName, language, host, connectedAt, ... }
  applicationMetrics: {},  // applicationId -> { totalRequests, totalErrors, totalResponseTime, ... }
  applicationErrors: {},  // applicationId -> [{ timestamp, path, message, errorType }, ...]

  alertPolicies: [],
  alertConditions: [],
  deployments: [],
  keyTransactions: [],
  entities: [],
  dashboards: [],
  nrqlConditions: [],

  metricsCatalog: {
    HttpDispatcher: { values: ['call_count', 'average_response_time', 'calls_per_minute'] },
    'Errors/all': { values: ['error_count', 'errors_per_minute'] },
    'Memory/Heap/Used': { values: ['used_mb_by_host'] },
    CPU: { values: ['percent'] },
    Apdex: { values: ['score', 's', 't', 'f', 'count'] },
    WebTransaction: { values: ['average_response_time', 'calls_per_minute', 'call_count'] },
    'External/all': { values: ['average_response_time', 'calls_per_minute', 'call_count'] },
    'Datastore/all': { values: ['average_response_time', 'calls_per_minute', 'call_count'] }
  }
};

// Current state
let data = JSON.parse(JSON.stringify(initialData));

// ID counters
let counters = {
  apiKey: 1,
  application: 0,
  alertPolicy: 0,
  alertCondition: 0,
  deployment: 0,
  keyTransaction: 0,
  dashboard: 0,
  nrqlCondition: 0
};

const store = {
  // ============ API Keys ============
  getApiKeys: (accountId) => {
    let keys = data.apiKeys;
    if (accountId) {
      keys = keys.filter(k => k.accountId === parseInt(accountId));
    }
    return keys.map(k => ({
      id: k.id,
      keyLastFour: k.keyLastFour,
      name: k.name,
      type: k.type,
      accountId: k.accountId,
      userId: k.userId,
      createdAt: k.createdAt,
      notes: k.notes,
      permissions: k.permissions
    }));
  },

  getApiKey: (id) => {
    const key = data.apiKeys.find(k => k.id === parseInt(id));
    if (!key) return null;
    return {
      id: key.id,
      keyLastFour: key.keyLastFour,
      name: key.name,
      type: key.type,
      accountId: key.accountId,
      userId: key.userId,
      createdAt: key.createdAt,
      notes: key.notes,
      permissions: key.permissions
    };
  },

  validateApiKey: (keyValue) => {
    // Support legacy test keys
    if (keyValue && (keyValue.startsWith('test-') || keyValue.startsWith('stats-'))) {
      return {
        valid: true,
        key: {
          id: 0,
          name: 'Legacy Test Key',
          type: 'USER',
          accountId: 12345,
          permissions: ['read', 'write', 'admin']
        }
      };
    }

    const key = data.apiKeys.find(k => k.key === keyValue);
    if (!key) {
      return { valid: false, error: 'Invalid API key' };
    }
    return {
      valid: true,
      key: {
        id: key.id,
        name: key.name,
        type: key.type,
        accountId: key.accountId,
        userId: key.userId,
        permissions: key.permissions
      }
    };
  },

  createApiKey: (input) => {
    const keyType = input.type || 'USER';
    const newKeyValue = generateApiKey(keyType);

    const newKey = {
      id: ++counters.apiKey,
      key: newKeyValue,
      keyLastFour: newKeyValue.slice(-4),
      name: input.name || `API Key ${counters.apiKey}`,
      type: keyType,
      accountId: input.accountId || 12345,
      userId: input.userId || null,
      createdAt: new Date().toISOString(),
      notes: input.notes || '',
      permissions: input.permissions || (keyType === 'USER' ? ['read', 'write'] : [keyType.toLowerCase()])
    };

    data.apiKeys.push(newKey);

    return {
      id: newKey.id,
      key: newKey.key,
      keyLastFour: newKey.keyLastFour,
      name: newKey.name,
      type: newKey.type,
      accountId: newKey.accountId,
      userId: newKey.userId,
      createdAt: newKey.createdAt,
      notes: newKey.notes,
      permissions: newKey.permissions
    };
  },

  updateApiKey: (id, updates) => {
    const key = data.apiKeys.find(k => k.id === parseInt(id));
    if (!key) return null;
    if (updates.name) key.name = updates.name;
    if (updates.notes !== undefined) key.notes = updates.notes;
    return {
      id: key.id,
      keyLastFour: key.keyLastFour,
      name: key.name,
      type: key.type,
      accountId: key.accountId,
      userId: key.userId,
      createdAt: key.createdAt,
      notes: key.notes,
      permissions: key.permissions
    };
  },

  deleteApiKey: (id) => {
    const index = data.apiKeys.findIndex(k => k.id === parseInt(id));
    if (index > -1) {
      data.apiKeys.splice(index, 1);
      return true;
    }
    return false;
  },

  // ============ Users ============
  getUsers: () => data.users,
  getUser: (id) => data.users.find(u => u.id === parseInt(id)),

  // ============ Applications ============
  getApplications: () => data.applications,
  getApplication: (id) => data.applications.find(app => app.id === parseInt(id)),
  createApplication: (input) => {
    const newApp = {
      id: ++counters.application,
      name: input.name,
      language: input.language || 'unknown',
      health_status: input.health_status || 'gray',
      reporting: input.reporting !== false,
      last_reported_at: new Date().toISOString(),
      accountId: input.accountId || 12345,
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
    };
    data.applications.push(newApp);
    return newApp;
  },
  updateApplication: (id, updates) => {
    const app = data.applications.find(app => app.id === parseInt(id));
    if (app && updates.application && updates.application.settings) {
      app.settings = { ...app.settings, ...updates.application.settings };
    }
    return app;
  },

  // ============ Alert Policies ============
  getAlertPolicies: () => data.alertPolicies,
  getAlertPolicy: (id) => data.alertPolicies.find(p => p.id === parseInt(id)),
  createAlertPolicy: (policy) => {
    const newPolicy = {
      id: ++counters.alertPolicy,
      incident_preference: policy.policy?.incident_preference || 'PER_POLICY',
      name: policy.policy?.name || 'New Policy',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    };
    data.alertPolicies.push(newPolicy);
    return newPolicy;
  },
  updateAlertPolicy: (id, updates) => {
    const policy = data.alertPolicies.find(p => p.id === parseInt(id));
    if (policy && updates.policy) {
      if (updates.policy.name) policy.name = updates.policy.name;
      if (updates.policy.incident_preference) policy.incident_preference = updates.policy.incident_preference;
      policy.updated_at = new Date().toISOString();
    }
    return policy;
  },
  deleteAlertPolicy: (id) => {
    const index = data.alertPolicies.findIndex(p => p.id === parseInt(id));
    if (index > -1) {
      data.alertPolicies.splice(index, 1);
      return true;
    }
    return false;
  },

  // ============ Alert Conditions ============
  getAlertConditions: (policyId) => {
    if (policyId) {
      return data.alertConditions.filter(c => c.policy_id === parseInt(policyId));
    }
    return data.alertConditions;
  },
  createAlertCondition: (policyId, condition) => {
    const newCondition = {
      id: ++counters.alertCondition,
      ...condition.condition,
      policy_id: parseInt(policyId)
    };
    data.alertConditions.push(newCondition);
    return newCondition;
  },

  // ============ Deployments ============
  getDeployments: (applicationId) => {
    if (applicationId) {
      return data.deployments.filter(d => d.links?.application === parseInt(applicationId));
    }
    return data.deployments;
  },
  createDeployment: (deployment) => {
    const appId = deployment.deployment?.application_id || data.applications[0]?.id;
    const newDeployment = {
      id: ++counters.deployment,
      revision: deployment.deployment?.revision,
      changelog: deployment.deployment?.changelog || '',
      description: deployment.deployment?.description || '',
      user: deployment.deployment?.user || 'api',
      timestamp: new Date().toISOString(),
      links: { application: appId }
    };
    data.deployments.push(newDeployment);
    return newDeployment;
  },

  // ============ Key Transactions ============
  getKeyTransactions: () => data.keyTransactions,

  // ============ Entities ============
  getEntities: (query) => {
    let results = [...data.entities];
    if (query) {
      const lowerQuery = query.toLowerCase();
      results = results.filter(e =>
        e.name?.toLowerCase().includes(lowerQuery) ||
        e.type?.toLowerCase().includes(lowerQuery) ||
        e.domain?.toLowerCase().includes(lowerQuery)
      );
    }
    return results;
  },
  getEntity: (guid) => data.entities.find(e => e.guid === guid),

  // ============ Dashboards ============
  getDashboards: () => data.dashboards,
  getDashboard: (guid) => data.dashboards.find(d => d.guid === guid),
  createDashboard: (input) => {
    const newDashboard = {
      guid: `ZGFzaGJvYXJkfCR7Kytjb3VudGVycy5kYXNoYm9hcmR9`,
      name: input.name,
      description: input.description || '',
      accountId: input.accountId || 12345,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      permissions: input.permissions || 'PUBLIC_READ_WRITE',
      pages: input.pages || []
    };
    data.dashboards.push(newDashboard);
    return newDashboard;
  },
  updateDashboard: (guid, input) => {
    const dashboard = data.dashboards.find(d => d.guid === guid);
    if (dashboard) {
      if (input.name) dashboard.name = input.name;
      if (input.description) dashboard.description = input.description;
      if (input.permissions) dashboard.permissions = input.permissions;
      if (input.pages) dashboard.pages = input.pages;
      dashboard.updatedAt = new Date().toISOString();
    }
    return dashboard;
  },

  // ============ NRQL Conditions ============
  getNrqlConditions: (policyId) => {
    if (policyId) {
      return data.nrqlConditions.filter(c => c.policyId === parseInt(policyId));
    }
    return data.nrqlConditions;
  },
  createNrqlCondition: (accountId, policyId, condition) => {
    const newCondition = {
      id: ++counters.nrqlCondition,
      ...condition,
      accountId: parseInt(accountId),
      policyId: parseInt(policyId)
    };
    data.nrqlConditions.push(newCondition);
    return newCondition;
  },
  updateNrqlCondition: (accountId, id, condition) => {
    const existing = data.nrqlConditions.find(c => c.id === parseInt(id));
    if (existing) {
      Object.assign(existing, condition);
    }
    return existing;
  },

  // ============ Metrics Catalog ============
  getMetricsCatalog: () => data.metricsCatalog,

  // ============ Agent Runs ============
  registerAgentRun: (agentRunId, agentInfo) => {
    data.agentRuns[agentRunId] = {
      ...agentInfo,
      agentRunId: agentRunId
    };
  },

  getAgentRun: (agentRunId) => {
    return data.agentRuns[agentRunId] || null;
  },

  getAgentRuns: () => {
    return Object.values(data.agentRuns);
  },

  // ============ Application Metrics (from agent data) ============
  updateApplicationMetrics: (applicationId, metrics) => {
    if (!data.applicationMetrics[applicationId]) {
      data.applicationMetrics[applicationId] = {
        totalRequests: 0,
        totalErrors: 0,
        totalResponseTime: 0,
        analyticEvents: 0,
        errorEvents: 0,
        lastUpdated: null
      };
    }

    const appMetrics = data.applicationMetrics[applicationId];
    appMetrics.totalRequests += metrics.requestCount || 0;
    appMetrics.totalErrors += metrics.errorCount || 0;
    appMetrics.totalResponseTime += metrics.totalResponseTime || 0;
    appMetrics.lastUpdated = new Date().toISOString();

    // Update the application summary based on collected metrics
    const app = data.applications.find(a => a.id === parseInt(applicationId));
    if (app) {
      // Calculate average response time
      if (appMetrics.totalRequests > 0) {
        app.application_summary.response_time = (appMetrics.totalResponseTime / appMetrics.totalRequests) * 1000;
        app.application_summary.throughput = Math.round(appMetrics.totalRequests / 60); // Approximate RPM
      }

      // Calculate error rate
      if (appMetrics.totalRequests > 0) {
        app.application_summary.error_rate = (appMetrics.totalErrors / appMetrics.totalRequests) * 100;
      }

      // Update health status based on error rate
      if (app.application_summary.error_rate > 5) {
        app.health_status = 'red';
      } else if (app.application_summary.error_rate > 1) {
        app.health_status = 'yellow';
      } else {
        app.health_status = 'green';
      }

      app.last_reported_at = new Date().toISOString();
      app.reporting = true;
    }
  },

  getApplicationMetrics: (applicationId) => {
    return data.applicationMetrics[applicationId] || null;
  },

  recordAnalyticEvents: (applicationId, count) => {
    if (!data.applicationMetrics[applicationId]) {
      data.applicationMetrics[applicationId] = {
        totalRequests: 0,
        totalErrors: 0,
        totalResponseTime: 0,
        analyticEvents: 0,
        errorEvents: 0,
        lastUpdated: null
      };
    }
    data.applicationMetrics[applicationId].analyticEvents += count;
  },

  recordErrorEvents: (applicationId, count) => {
    if (!data.applicationMetrics[applicationId]) {
      data.applicationMetrics[applicationId] = {
        totalRequests: 0,
        totalErrors: 0,
        totalResponseTime: 0,
        analyticEvents: 0,
        errorEvents: 0,
        lastUpdated: null
      };
    }
    data.applicationMetrics[applicationId].errorEvents += count;
    data.applicationMetrics[applicationId].totalErrors += count;

    // Update error rate for application
    const app = data.applications.find(a => a.id === parseInt(applicationId));
    if (app) {
      const appMetrics = data.applicationMetrics[applicationId];
      if (appMetrics.totalRequests > 0) {
        app.application_summary.error_rate = (appMetrics.totalErrors / appMetrics.totalRequests) * 100;
      }
    }
  },

  // ============ Error Tracking ============
  recordError: (applicationId, errorInfo) => {
    if (!data.applicationErrors[applicationId]) {
      data.applicationErrors[applicationId] = [];
    }

    // Keep only last 100 errors per application
    if (data.applicationErrors[applicationId].length >= 100) {
      data.applicationErrors[applicationId].shift();
    }

    data.applicationErrors[applicationId].push({
      ...errorInfo,
      recordedAt: new Date().toISOString()
    });

    // Increment error count in metrics
    if (!data.applicationMetrics[applicationId]) {
      data.applicationMetrics[applicationId] = {
        totalRequests: 0,
        totalErrors: 0,
        totalResponseTime: 0,
        analyticEvents: 0,
        errorEvents: 0,
        lastUpdated: null
      };
    }
    data.applicationMetrics[applicationId].totalErrors += 1;
  },

  getApplicationErrors: (applicationId) => {
    return data.applicationErrors[applicationId] || [];
  },

  // ============ Metrics Query API (for canary analysis) ============
  getApplicationByName: (appName) => {
    return data.applications.find(a => a.name === appName) || null;
  },

  getErrorRateByAppName: (appName, windowMinutes = 5) => {
    const app = data.applications.find(a => a.name === appName);
    if (!app) {
      return null;
    }

    const appMetrics = data.applicationMetrics[app.id];
    if (!appMetrics) {
      // No metrics yet - return 0% error rate
      return {
        appName: appName,
        appId: app.id,
        errorRate: 0,
        totalErrors: 0,
        totalRequests: 0,
        window: windowMinutes,
        timestamp: new Date().toISOString()
      };
    }

    // Calculate error rate
    const errorRate = appMetrics.totalRequests > 0
      ? (appMetrics.totalErrors / appMetrics.totalRequests) * 100
      : 0;

    return {
      appName: appName,
      appId: app.id,
      errorRate: parseFloat(errorRate.toFixed(2)),
      totalErrors: appMetrics.totalErrors,
      totalRequests: appMetrics.totalRequests,
      window: windowMinutes,
      lastUpdated: appMetrics.lastUpdated,
      timestamp: new Date().toISOString()
    };
  },

  getMetricsByAppName: (appName, metricName) => {
    const app = data.applications.find(a => a.name === appName);
    if (!app) {
      return null;
    }

    const appMetrics = data.applicationMetrics[app.id];
    const summary = app.application_summary || {};

    // Return different metrics based on what's requested
    switch (metricName) {
      case 'errorRate':
        const errorRate = appMetrics && appMetrics.totalRequests > 0
          ? (appMetrics.totalErrors / appMetrics.totalRequests) * 100
          : (summary.error_rate || 0);
        return { errorRate: parseFloat(errorRate.toFixed(2)) };

      case 'responseTime':
        return { responseTime: summary.response_time || 0 };

      case 'throughput':
        return { throughput: summary.throughput || 0 };

      case 'apdex':
        return { apdex: summary.apdex_score || 1.0 };

      case 'all':
      default:
        return {
          errorRate: appMetrics && appMetrics.totalRequests > 0
            ? parseFloat(((appMetrics.totalErrors / appMetrics.totalRequests) * 100).toFixed(2))
            : (summary.error_rate || 0),
          responseTime: summary.response_time || 0,
          throughput: summary.throughput || 0,
          apdex: summary.apdex_score || 1.0,
          totalErrors: appMetrics?.totalErrors || 0,
          totalRequests: appMetrics?.totalRequests || 0
        };
    }
  },

  // ============ Reset ============
  reset: () => {
    data = JSON.parse(JSON.stringify(initialData));
    counters = {
      apiKey: 1,
      application: 0,
      alertPolicy: 0,
      alertCondition: 0,
      deployment: 0,
      keyTransaction: 0,
      dashboard: 0,
      nrqlCondition: 0
    };
  }
};

module.exports = store;
