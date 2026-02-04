const schema = require('../graphql/schema');
const resolvers = require('../graphql/resolvers');

// Combine schema and resolvers for express-graphql
const rootResolver = {
  ...resolvers
};

module.exports = {
  schema,
  rootResolver
};
