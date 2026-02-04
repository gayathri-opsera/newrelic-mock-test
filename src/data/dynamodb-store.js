/**
 * DynamoDB Store for Mock New Relic API
 * Single-table design with PK/SK pattern
 *
 * Key Schema:
 * - PK: Entity type (API_KEY, APP, POLICY, etc.)
 * - SK: Entity ID or composite key
 *
 * GSI1: For queries by accountId
 * - GSI1PK: ACCOUNT#<accountId>
 * - GSI1SK: <EntityType>#<id>
 */
const {
  PutCommand,
  GetCommand,
  DeleteCommand,
  QueryCommand,
  ScanCommand,
  UpdateCommand
} = require('@aws-sdk/lib-dynamodb');
const { docClient, TABLE_NAME } = require('./dynamodb-client');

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

// Counter management (stored in DynamoDB)
async function getNextId(entityType) {
  const result = await docClient.send(new UpdateCommand({
    TableName: TABLE_NAME,
    Key: { PK: 'COUNTER', SK: entityType },
    UpdateExpression: 'SET #val = if_not_exists(#val, :start) + :inc',
    ExpressionAttributeNames: { '#val': 'value' },
    ExpressionAttributeValues: { ':start': 0, ':inc': 1 },
    ReturnValues: 'UPDATED_NEW'
  }));
  return result.Attributes.value;
}

const store = {
  // ============ API Keys ============
  getApiKeys: async (accountId) => {
    const params = {
      TableName: TABLE_NAME,
      KeyConditionExpression: 'PK = :pk',
      ExpressionAttributeValues: { ':pk': 'API_KEY' }
    };

    if (accountId) {
      params.FilterExpression = 'accountId = :aid';
      params.ExpressionAttributeValues[':aid'] = parseInt(accountId);
    }

    const result = await docClient.send(new QueryCommand(params));
    return (result.Items || []).map(item => ({
      id: item.id,
      keyLastFour: item.keyLastFour,
      name: item.name,
      type: item.type,
      accountId: item.accountId,
      userId: item.userId,
      createdAt: item.createdAt,
      notes: item.notes,
      permissions: item.permissions
    }));
  },

  getApiKey: async (id) => {
    const result = await docClient.send(new GetCommand({
      TableName: TABLE_NAME,
      Key: { PK: 'API_KEY', SK: `KEY#${id}` }
    }));
    if (!result.Item) return null;
    const { key, ...rest } = result.Item;
    return rest;
  },

  validateApiKey: async (keyValue) => {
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

    // Query by key value using GSI
    const result = await docClient.send(new QueryCommand({
      TableName: TABLE_NAME,
      IndexName: 'GSI1',
      KeyConditionExpression: 'GSI1PK = :gsi1pk',
      ExpressionAttributeValues: { ':gsi1pk': `KEY_VALUE#${keyValue}` }
    }));

    if (!result.Items || result.Items.length === 0) {
      return { valid: false, error: 'Invalid API key' };
    }

    const item = result.Items[0];
    return {
      valid: true,
      key: {
        id: item.id,
        name: item.name,
        type: item.type,
        accountId: item.accountId,
        userId: item.userId,
        permissions: item.permissions
      }
    };
  },

  createApiKey: async (input) => {
    const keyType = input.type || 'USER';
    const newKeyValue = generateApiKey(keyType);
    const id = await getNextId('API_KEY');

    const newKey = {
      PK: 'API_KEY',
      SK: `KEY#${id}`,
      GSI1PK: `KEY_VALUE#${newKeyValue}`,
      GSI1SK: `KEY#${id}`,
      id,
      key: newKeyValue,
      keyLastFour: newKeyValue.slice(-4),
      name: input.name || `API Key ${id}`,
      type: keyType,
      accountId: input.accountId || 12345,
      userId: input.userId || null,
      createdAt: new Date().toISOString(),
      notes: input.notes || '',
      permissions: input.permissions || (keyType === 'USER' ? ['read', 'write'] : [keyType.toLowerCase()])
    };

    await docClient.send(new PutCommand({
      TableName: TABLE_NAME,
      Item: newKey
    }));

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

  updateApiKey: async (id, updates) => {
    const result = await docClient.send(new UpdateCommand({
      TableName: TABLE_NAME,
      Key: { PK: 'API_KEY', SK: `KEY#${id}` },
      UpdateExpression: 'SET #name = :name, notes = :notes',
      ExpressionAttributeNames: { '#name': 'name' },
      ExpressionAttributeValues: {
        ':name': updates.name,
        ':notes': updates.notes || ''
      },
      ReturnValues: 'ALL_NEW'
    }));

    if (!result.Attributes) return null;
    const { key, PK, SK, GSI1PK, GSI1SK, ...rest } = result.Attributes;
    return rest;
  },

  deleteApiKey: async (id) => {
    await docClient.send(new DeleteCommand({
      TableName: TABLE_NAME,
      Key: { PK: 'API_KEY', SK: `KEY#${id}` }
    }));
    return true;
  },

  // ============ Applications ============
  getApplications: async () => {
    const result = await docClient.send(new QueryCommand({
      TableName: TABLE_NAME,
      KeyConditionExpression: 'PK = :pk',
      ExpressionAttributeValues: { ':pk': 'APPLICATION' }
    }));
    return (result.Items || []).map(({ PK, SK, GSI1PK, GSI1SK, ...rest }) => rest);
  },

  getApplication: async (id) => {
    const result = await docClient.send(new GetCommand({
      TableName: TABLE_NAME,
      Key: { PK: 'APPLICATION', SK: `APP#${id}` }
    }));
    if (!result.Item) return null;
    const { PK, SK, GSI1PK, GSI1SK, ...rest } = result.Item;
    return rest;
  },

  createApplication: async (app) => {
    const id = await getNextId('APPLICATION');
    const newApp = {
      PK: 'APPLICATION',
      SK: `APP#${id}`,
      GSI1PK: `ACCOUNT#${app.accountId || 12345}`,
      GSI1SK: `APP#${id}`,
      id,
      ...app,
      last_reported_at: new Date().toISOString()
    };

    await docClient.send(new PutCommand({
      TableName: TABLE_NAME,
      Item: newApp
    }));

    const { PK, SK, GSI1PK, GSI1SK, ...rest } = newApp;
    return rest;
  },

  updateApplication: async (id, updates) => {
    const app = await store.getApplication(id);
    if (app && updates.application && updates.application.settings) {
      app.settings = { ...app.settings, ...updates.application.settings };
      await docClient.send(new PutCommand({
        TableName: TABLE_NAME,
        Item: {
          PK: 'APPLICATION',
          SK: `APP#${id}`,
          GSI1PK: `ACCOUNT#${app.accountId || 12345}`,
          GSI1SK: `APP#${id}`,
          ...app
        }
      }));
    }
    return app;
  },

  // ============ Alert Policies ============
  getAlertPolicies: async () => {
    const result = await docClient.send(new QueryCommand({
      TableName: TABLE_NAME,
      KeyConditionExpression: 'PK = :pk',
      ExpressionAttributeValues: { ':pk': 'ALERT_POLICY' }
    }));
    return (result.Items || []).map(({ PK, SK, GSI1PK, GSI1SK, ...rest }) => rest);
  },

  getAlertPolicy: async (id) => {
    const result = await docClient.send(new GetCommand({
      TableName: TABLE_NAME,
      Key: { PK: 'ALERT_POLICY', SK: `POLICY#${id}` }
    }));
    if (!result.Item) return null;
    const { PK, SK, GSI1PK, GSI1SK, ...rest } = result.Item;
    return rest;
  },

  createAlertPolicy: async (policy) => {
    const id = await getNextId('ALERT_POLICY');
    const newPolicy = {
      PK: 'ALERT_POLICY',
      SK: `POLICY#${id}`,
      id,
      incident_preference: policy.policy?.incident_preference || 'PER_POLICY',
      name: policy.policy?.name || 'New Policy',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    };

    await docClient.send(new PutCommand({
      TableName: TABLE_NAME,
      Item: newPolicy
    }));

    const { PK, SK, ...rest } = newPolicy;
    return rest;
  },

  updateAlertPolicy: async (id, updates) => {
    const policy = await store.getAlertPolicy(id);
    if (policy && updates.policy) {
      if (updates.policy.name) policy.name = updates.policy.name;
      if (updates.policy.incident_preference) policy.incident_preference = updates.policy.incident_preference;
      policy.updated_at = new Date().toISOString();

      await docClient.send(new PutCommand({
        TableName: TABLE_NAME,
        Item: { PK: 'ALERT_POLICY', SK: `POLICY#${id}`, ...policy }
      }));
    }
    return policy;
  },

  deleteAlertPolicy: async (id) => {
    await docClient.send(new DeleteCommand({
      TableName: TABLE_NAME,
      Key: { PK: 'ALERT_POLICY', SK: `POLICY#${id}` }
    }));
    return true;
  },

  // ============ Alert Conditions ============
  getAlertConditions: async (policyId) => {
    const result = await docClient.send(new QueryCommand({
      TableName: TABLE_NAME,
      KeyConditionExpression: 'PK = :pk',
      ExpressionAttributeValues: { ':pk': 'ALERT_CONDITION' }
    }));

    let items = result.Items || [];
    if (policyId) {
      items = items.filter(c => c.policy_id === parseInt(policyId));
    }
    return items.map(({ PK, SK, ...rest }) => rest);
  },

  createAlertCondition: async (policyId, condition) => {
    const id = await getNextId('ALERT_CONDITION');
    const newCondition = {
      PK: 'ALERT_CONDITION',
      SK: `CONDITION#${id}`,
      id,
      ...condition.condition,
      policy_id: parseInt(policyId)
    };

    await docClient.send(new PutCommand({
      TableName: TABLE_NAME,
      Item: newCondition
    }));

    const { PK, SK, ...rest } = newCondition;
    return rest;
  },

  // ============ Deployments ============
  getDeployments: async (applicationId) => {
    const result = await docClient.send(new QueryCommand({
      TableName: TABLE_NAME,
      KeyConditionExpression: 'PK = :pk',
      ExpressionAttributeValues: { ':pk': 'DEPLOYMENT' }
    }));

    let items = result.Items || [];
    if (applicationId) {
      items = items.filter(d => d.links?.application === parseInt(applicationId));
    }
    return items.map(({ PK, SK, ...rest }) => rest);
  },

  createDeployment: async (deployment) => {
    const id = await getNextId('DEPLOYMENT');
    const apps = await store.getApplications();
    const appId = deployment.deployment?.application_id || apps[0]?.id;

    const newDeployment = {
      PK: 'DEPLOYMENT',
      SK: `DEPLOY#${id}`,
      id,
      revision: deployment.deployment?.revision,
      changelog: deployment.deployment?.changelog || '',
      description: deployment.deployment?.description || '',
      user: deployment.deployment?.user || 'api',
      timestamp: new Date().toISOString(),
      links: { application: appId }
    };

    await docClient.send(new PutCommand({
      TableName: TABLE_NAME,
      Item: newDeployment
    }));

    const { PK, SK, ...rest } = newDeployment;
    return rest;
  },

  // ============ Key Transactions ============
  getKeyTransactions: async () => {
    const result = await docClient.send(new QueryCommand({
      TableName: TABLE_NAME,
      KeyConditionExpression: 'PK = :pk',
      ExpressionAttributeValues: { ':pk': 'KEY_TRANSACTION' }
    }));
    return (result.Items || []).map(({ PK, SK, ...rest }) => rest);
  },

  // ============ Entities ============
  getEntities: async (query) => {
    const result = await docClient.send(new QueryCommand({
      TableName: TABLE_NAME,
      KeyConditionExpression: 'PK = :pk',
      ExpressionAttributeValues: { ':pk': 'ENTITY' }
    }));

    let items = (result.Items || []).map(({ PK, SK, ...rest }) => rest);
    if (query) {
      const lowerQuery = query.toLowerCase();
      items = items.filter(e =>
        e.name?.toLowerCase().includes(lowerQuery) ||
        e.type?.toLowerCase().includes(lowerQuery) ||
        e.domain?.toLowerCase().includes(lowerQuery)
      );
    }
    return items;
  },

  getEntity: async (guid) => {
    const result = await docClient.send(new GetCommand({
      TableName: TABLE_NAME,
      Key: { PK: 'ENTITY', SK: `ENTITY#${guid}` }
    }));
    if (!result.Item) return null;
    const { PK, SK, ...rest } = result.Item;
    return rest;
  },

  // ============ Dashboards ============
  getDashboards: async () => {
    const result = await docClient.send(new QueryCommand({
      TableName: TABLE_NAME,
      KeyConditionExpression: 'PK = :pk',
      ExpressionAttributeValues: { ':pk': 'DASHBOARD' }
    }));
    return (result.Items || []).map(({ PK, SK, ...rest }) => rest);
  },

  getDashboard: async (guid) => {
    const result = await docClient.send(new GetCommand({
      TableName: TABLE_NAME,
      Key: { PK: 'DASHBOARD', SK: `DASH#${guid}` }
    }));
    if (!result.Item) return null;
    const { PK, SK, ...rest } = result.Item;
    return rest;
  },

  createDashboard: async (input) => {
    const id = await getNextId('DASHBOARD');
    const guid = `ZGFzaGJvYXJkfCR7${id}}`;

    const newDashboard = {
      PK: 'DASHBOARD',
      SK: `DASH#${guid}`,
      guid,
      name: input.name,
      description: input.description || '',
      accountId: input.accountId || 12345,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      permissions: input.permissions || 'PUBLIC_READ_WRITE',
      pages: input.pages || []
    };

    await docClient.send(new PutCommand({
      TableName: TABLE_NAME,
      Item: newDashboard
    }));

    const { PK, SK, ...rest } = newDashboard;
    return rest;
  },

  updateDashboard: async (guid, input) => {
    const dashboard = await store.getDashboard(guid);
    if (dashboard) {
      if (input.name) dashboard.name = input.name;
      if (input.description) dashboard.description = input.description;
      if (input.permissions) dashboard.permissions = input.permissions;
      if (input.pages) dashboard.pages = input.pages;
      dashboard.updatedAt = new Date().toISOString();

      await docClient.send(new PutCommand({
        TableName: TABLE_NAME,
        Item: { PK: 'DASHBOARD', SK: `DASH#${guid}`, ...dashboard }
      }));
    }
    return dashboard;
  },

  // ============ NRQL Conditions ============
  getNrqlConditions: async (policyId) => {
    const result = await docClient.send(new QueryCommand({
      TableName: TABLE_NAME,
      KeyConditionExpression: 'PK = :pk',
      ExpressionAttributeValues: { ':pk': 'NRQL_CONDITION' }
    }));

    let items = result.Items || [];
    if (policyId) {
      items = items.filter(c => c.policyId === parseInt(policyId));
    }
    return items.map(({ PK, SK, ...rest }) => rest);
  },

  createNrqlCondition: async (accountId, policyId, condition) => {
    const id = await getNextId('NRQL_CONDITION');
    const newCondition = {
      PK: 'NRQL_CONDITION',
      SK: `NRQL#${id}`,
      id,
      ...condition,
      accountId: parseInt(accountId),
      policyId: parseInt(policyId)
    };

    await docClient.send(new PutCommand({
      TableName: TABLE_NAME,
      Item: newCondition
    }));

    const { PK, SK, ...rest } = newCondition;
    return rest;
  },

  updateNrqlCondition: async (accountId, id, condition) => {
    const result = await docClient.send(new GetCommand({
      TableName: TABLE_NAME,
      Key: { PK: 'NRQL_CONDITION', SK: `NRQL#${id}` }
    }));

    if (result.Item) {
      const updated = { ...result.Item, ...condition };
      await docClient.send(new PutCommand({
        TableName: TABLE_NAME,
        Item: updated
      }));
      const { PK, SK, ...rest } = updated;
      return rest;
    }
    return null;
  },

  // ============ Metrics Catalog ============
  getMetricsCatalog: async () => {
    const result = await docClient.send(new GetCommand({
      TableName: TABLE_NAME,
      Key: { PK: 'CONFIG', SK: 'METRICS_CATALOG' }
    }));

    if (result.Item) {
      return result.Item.catalog;
    }

    // Return default catalog
    return {
      HttpDispatcher: { values: ['call_count', 'average_response_time', 'calls_per_minute'] },
      'Errors/all': { values: ['error_count', 'errors_per_minute'] },
      'Memory/Heap/Used': { values: ['used_mb_by_host'] },
      CPU: { values: ['percent'] },
      Apdex: { values: ['score', 's', 't', 'f', 'count'] },
      WebTransaction: { values: ['average_response_time', 'calls_per_minute', 'call_count'] },
      'External/all': { values: ['average_response_time', 'calls_per_minute', 'call_count'] },
      'Datastore/all': { values: ['average_response_time', 'calls_per_minute', 'call_count'] }
    };
  },

  // ============ Users ============
  getUsers: async () => {
    const result = await docClient.send(new QueryCommand({
      TableName: TABLE_NAME,
      KeyConditionExpression: 'PK = :pk',
      ExpressionAttributeValues: { ':pk': 'USER' }
    }));
    return (result.Items || []).map(({ PK, SK, ...rest }) => rest);
  },

  getUser: async (id) => {
    const result = await docClient.send(new GetCommand({
      TableName: TABLE_NAME,
      Key: { PK: 'USER', SK: `USER#${id}` }
    }));
    if (!result.Item) return null;
    const { PK, SK, ...rest } = result.Item;
    return rest;
  },

  // ============ Reset (Seed Data) ============
  reset: async () => {
    // Note: In production, you'd want to be careful with this
    // For now, this just seeds initial data
    console.log('Seeding initial data to DynamoDB...');
    await store.seedInitialData();
  },

  seedInitialData: async () => {
    // Seed default API key
    const existingKeys = await store.getApiKeys();
    if (existingKeys.length === 0) {
      // Create default admin key
      await docClient.send(new PutCommand({
        TableName: TABLE_NAME,
        Item: {
          PK: 'API_KEY',
          SK: 'KEY#1',
          GSI1PK: 'KEY_VALUE#NRAK-DEFAULTADMINKEY1234567890123',
          GSI1SK: 'KEY#1',
          id: 1,
          key: 'NRAK-DEFAULTADMINKEY1234567890123',
          keyLastFour: '0123',
          name: 'Default Admin Key',
          type: 'USER',
          accountId: 12345,
          userId: 1001,
          createdAt: new Date().toISOString(),
          notes: 'Default admin key for testing',
          permissions: ['read', 'write', 'admin']
        }
      }));

      // Initialize counter
      await docClient.send(new PutCommand({
        TableName: TABLE_NAME,
        Item: { PK: 'COUNTER', SK: 'API_KEY', value: 1 }
      }));
    }

    // Seed metrics catalog
    await docClient.send(new PutCommand({
      TableName: TABLE_NAME,
      Item: {
        PK: 'CONFIG',
        SK: 'METRICS_CATALOG',
        catalog: {
          HttpDispatcher: { values: ['call_count', 'average_response_time', 'calls_per_minute'] },
          'Errors/all': { values: ['error_count', 'errors_per_minute'] },
          'Memory/Heap/Used': { values: ['used_mb_by_host'] },
          CPU: { values: ['percent'] },
          Apdex: { values: ['score', 's', 't', 'f', 'count'] },
          WebTransaction: { values: ['average_response_time', 'calls_per_minute', 'call_count'] },
          'External/all': { values: ['average_response_time', 'calls_per_minute', 'call_count'] },
          'Datastore/all': { values: ['average_response_time', 'calls_per_minute', 'call_count'] }
        }
      }
    }));

    console.log('Initial data seeded successfully');
  }
};

module.exports = store;
