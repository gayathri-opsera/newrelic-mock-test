#!/usr/bin/env node
/**
 * DynamoDB Table Setup Script
 * Creates the single-table design for Mock New Relic API
 *
 * Usage: node scripts/setup-dynamodb.js
 *
 * Environment Variables:
 * - DYNAMODB_TABLE: Table name (default: nrmock-store)
 * - AWS_REGION: AWS region (default: us-west-2)
 */
const {
  DynamoDBClient,
  CreateTableCommand,
  DescribeTableCommand,
  waitUntilTableExists
} = require('@aws-sdk/client-dynamodb');

const TABLE_NAME = process.env.DYNAMODB_TABLE || 'nrmock-store';
const REGION = process.env.AWS_REGION || 'us-west-2';

const client = new DynamoDBClient({ region: REGION });

async function tableExists() {
  try {
    await client.send(new DescribeTableCommand({ TableName: TABLE_NAME }));
    return true;
  } catch (err) {
    if (err.name === 'ResourceNotFoundException') {
      return false;
    }
    throw err;
  }
}

async function createTable() {
  console.log(`Creating DynamoDB table: ${TABLE_NAME} in ${REGION}`);

  const params = {
    TableName: TABLE_NAME,
    KeySchema: [
      { AttributeName: 'PK', KeyType: 'HASH' },
      { AttributeName: 'SK', KeyType: 'RANGE' }
    ],
    AttributeDefinitions: [
      { AttributeName: 'PK', AttributeType: 'S' },
      { AttributeName: 'SK', AttributeType: 'S' },
      { AttributeName: 'GSI1PK', AttributeType: 'S' },
      { AttributeName: 'GSI1SK', AttributeType: 'S' }
    ],
    GlobalSecondaryIndexes: [
      {
        IndexName: 'GSI1',
        KeySchema: [
          { AttributeName: 'GSI1PK', KeyType: 'HASH' },
          { AttributeName: 'GSI1SK', KeyType: 'RANGE' }
        ],
        Projection: { ProjectionType: 'ALL' }
      }
    ],
    BillingMode: 'PAY_PER_REQUEST',  // On-demand pricing (cost-effective for low traffic)
    Tags: [
      { Key: 'Application', Value: 'mock-newrelic' },
      { Key: 'Environment', Value: process.env.ENVIRONMENT || 'development' }
    ]
  };

  try {
    await client.send(new CreateTableCommand(params));
    console.log('Table creation initiated. Waiting for table to become active...');

    await waitUntilTableExists(
      { client, maxWaitTime: 120 },
      { TableName: TABLE_NAME }
    );

    console.log(`Table ${TABLE_NAME} is now active!`);
    return true;
  } catch (err) {
    console.error('Error creating table:', err.message);
    throw err;
  }
}

async function seedInitialData() {
  console.log('Seeding initial data...');

  const { docClient, TABLE_NAME } = require('../src/data/dynamodb-client');
  const { PutCommand } = require('@aws-sdk/lib-dynamodb');

  // Seed default admin API key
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
      notes: 'Default admin key for API access',
      permissions: ['read', 'write', 'admin']
    }
  }));

  // Initialize counters
  await docClient.send(new PutCommand({
    TableName: TABLE_NAME,
    Item: { PK: 'COUNTER', SK: 'API_KEY', value: 1 }
  }));
  await docClient.send(new PutCommand({
    TableName: TABLE_NAME,
    Item: { PK: 'COUNTER', SK: 'APPLICATION', value: 2 }
  }));
  await docClient.send(new PutCommand({
    TableName: TABLE_NAME,
    Item: { PK: 'COUNTER', SK: 'ALERT_POLICY', value: 0 }
  }));
  await docClient.send(new PutCommand({
    TableName: TABLE_NAME,
    Item: { PK: 'COUNTER', SK: 'DEPLOYMENT', value: 0 }
  }));

  // Seed sample applications
  const apps = [
    {
      id: 1,
      name: 'Production Web App',
      language: 'nodejs',
      health_status: 'green',
      reporting: true,
      application_summary: {
        response_time: 45.2,
        throughput: 1250,
        error_rate: 0.5,
        apdex_target: 0.5,
        apdex_score: 0.95,
        host_count: 4,
        instance_count: 8
      },
      settings: {
        app_apdex_threshold: 0.5,
        end_user_apdex_threshold: 7.0,
        enable_real_user_monitoring: true,
        use_server_side_config: false
      }
    },
    {
      id: 2,
      name: 'API Gateway Service',
      language: 'java',
      health_status: 'yellow',
      reporting: true,
      application_summary: {
        response_time: 120.5,
        throughput: 850,
        error_rate: 2.1,
        apdex_target: 0.5,
        apdex_score: 0.82,
        host_count: 2,
        instance_count: 4
      },
      settings: {
        app_apdex_threshold: 0.5,
        end_user_apdex_threshold: 7.0,
        enable_real_user_monitoring: false,
        use_server_side_config: true
      }
    }
  ];

  for (const app of apps) {
    await docClient.send(new PutCommand({
      TableName: TABLE_NAME,
      Item: {
        PK: 'APPLICATION',
        SK: `APP#${app.id}`,
        GSI1PK: 'ACCOUNT#12345',
        GSI1SK: `APP#${app.id}`,
        ...app,
        last_reported_at: new Date().toISOString()
      }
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

  console.log('Initial data seeded successfully!');
}

async function main() {
  try {
    const exists = await tableExists();

    if (exists) {
      console.log(`Table ${TABLE_NAME} already exists.`);
    } else {
      await createTable();
    }

    // Ask if we should seed data
    if (process.argv.includes('--seed')) {
      await seedInitialData();
    }

    console.log('\nSetup complete!');
    console.log(`\nDefault API Key: NRAK-DEFAULTADMINKEY1234567890123`);
    console.log(`Table: ${TABLE_NAME}`);
    console.log(`Region: ${REGION}`);

  } catch (err) {
    console.error('Setup failed:', err);
    process.exit(1);
  }
}

main();
