/**
 * Store Factory
 * Switches between in-memory and DynamoDB based on environment
 *
 * Set USE_DYNAMODB=true to use DynamoDB storage
 * Default: in-memory store for local development
 */

const USE_DYNAMODB = process.env.USE_DYNAMODB === 'true';

if (USE_DYNAMODB) {
  console.log('Using DynamoDB store');
  module.exports = require('./dynamodb-store');
} else {
  console.log('Using in-memory store');
  module.exports = require('./memory-store');
}
