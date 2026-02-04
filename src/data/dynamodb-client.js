/**
 * DynamoDB Client Configuration
 * Lightweight single-table design for Mock New Relic API
 */
const { DynamoDBClient } = require('@aws-sdk/client-dynamodb');
const { DynamoDBDocumentClient } = require('@aws-sdk/lib-dynamodb');

// Table name from environment or default
const TABLE_NAME = process.env.DYNAMODB_TABLE || 'nrmock-store';

// Create DynamoDB client
const client = new DynamoDBClient({
  region: process.env.AWS_REGION || 'us-west-2',
  // Credentials come from environment or IAM role
});

// Create document client for easier JSON handling
const docClient = DynamoDBDocumentClient.from(client, {
  marshallOptions: {
    removeUndefinedValues: true,
    convertEmptyValues: true
  }
});

module.exports = {
  docClient,
  TABLE_NAME
};
