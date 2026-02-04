const store = require('../data/store');
const { executeNrql } = require('../utils/nrql-parser');

const resolvers = {
  actor: () => ({
    account: ({ id }) => ({
      id,
      name: `Account ${id}`,
      nrql: ({ query }) => executeNrql(query)
    }),

    accounts: () => [
      { id: 12345, name: 'Production Account' },
      { id: 67890, name: 'Development Account' }
    ],

    entities: ({ query }) => {
      const entities = store.getEntities(query);
      return entities.map(entity => ({
        ...entity,
        account: {
          id: entity.accountId,
          name: `Account ${entity.accountId}`
        }
      }));
    },

    entity: ({ guid }) => {
      const entity = store.getEntity(guid);
      if (!entity) return null;
      return {
        ...entity,
        account: {
          id: entity.accountId,
          name: `Account ${entity.accountId}`
        }
      };
    },

    user: () => ({
      email: 'user@example.com',
      id: 1,
      name: 'Test User'
    })
  }),

  alertsNrqlConditionStaticCreate: ({ accountId, policyId, condition }) => {
    const newCondition = store.createNrqlCondition(accountId, policyId, {
      name: condition.name,
      enabled: condition.enabled !== false,
      nrql: condition.nrql,
      signal: condition.signal || {
        aggregationWindow: 60,
        aggregationMethod: 'EVENT_FLOW',
        aggregationDelay: 120
      },
      terms: condition.terms
    });

    return {
      id: newCondition.id,
      name: newCondition.name,
      enabled: newCondition.enabled,
      policyId: newCondition.policyId,
      nrql: newCondition.nrql,
      signal: newCondition.signal,
      terms: newCondition.terms,
      errors: []
    };
  },

  alertsNrqlConditionStaticUpdate: ({ accountId, id, condition }) => {
    const updated = store.updateNrqlCondition(accountId, id, {
      name: condition.name,
      enabled: condition.enabled !== false,
      nrql: condition.nrql,
      signal: condition.signal,
      terms: condition.terms
    });

    if (!updated) {
      return {
        errors: [{
          type: 'NOT_FOUND',
          description: `NRQL condition with ID ${id} not found`
        }]
      };
    }

    return {
      id: updated.id,
      name: updated.name,
      enabled: updated.enabled,
      policyId: updated.policyId,
      nrql: updated.nrql,
      signal: updated.signal,
      terms: updated.terms,
      errors: []
    };
  },

  dashboardCreate: ({ accountId, dashboard }) => {
    const newDashboard = store.createDashboard({
      ...dashboard,
      accountId
    });

    return {
      entityResult: newDashboard,
      errors: []
    };
  },

  dashboardUpdate: ({ guid, dashboard }) => {
    const updated = store.updateDashboard(guid, dashboard);

    if (!updated) {
      return {
        entityResult: null,
        errors: [{
          type: 'NOT_FOUND',
          description: `Dashboard with GUID ${guid} not found`
        }]
      };
    }

    return {
      entityResult: updated,
      errors: []
    };
  }
};

module.exports = resolvers;
