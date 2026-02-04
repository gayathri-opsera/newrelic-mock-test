# Mock New Relic API Server

A Node.js/Express mock server that simulates New Relic's public APIs for testing automation workflows.

## Quick Start

```bash
# Install dependencies
npm install

# Start the server
npm start

# Or with a custom port
PORT=8080 npm start
```

The server runs on port 3000 by default.

## API Endpoints

### REST API v2 (Base: `/v2`)

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/v2/applications.json` | GET | List all applications |
| `/v2/applications/{id}.json` | GET | Get specific application |
| `/v2/applications/{id}.json` | PUT | Update application settings |
| `/v2/applications/{id}/metrics.json` | GET | List available metrics |
| `/v2/applications/{id}/metrics/data.json` | GET | Get metric timeslice data |
| `/v2/alerts_policies.json` | GET | List alert policies |
| `/v2/alerts_policies.json` | POST | Create alert policy |
| `/v2/alerts_policies/{id}.json` | PUT | Update alert policy |
| `/v2/alerts_policies/{id}.json` | DELETE | Delete alert policy |
| `/v2/alerts_conditions.json` | GET | List alert conditions |
| `/v2/alerts_conditions/policies/{policy_id}.json` | POST | Create alert condition |
| `/v2/deployments.json` | GET | List deployments |
| `/v2/deployments.json` | POST | Record deployment |
| `/v2/key_transactions.json` | GET | List key transactions |

### NerdGraph GraphQL API (`/graphql`)

Supported queries and mutations:

**Queries:**
- `actor.account.nrql` - Execute NRQL queries
- `actor.accounts` - List accounts
- `actor.entities` - Query entities with filtering
- `actor.entity` - Get single entity by GUID
- `actor.user` - Get current user info

**Mutations:**
- `alertsNrqlConditionStaticCreate` - Create NRQL alert condition
- `alertsNrqlConditionStaticUpdate` - Update NRQL alert condition
- `dashboardCreate` - Create dashboard
- `dashboardUpdate` - Update dashboard

### Utility Endpoints

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/health` | GET | Health check (no auth required) |
| `/mock/reset` | POST | Reset data to initial state (no auth required) |

## Authentication

All API endpoints (except `/health` and `/mock/reset`) require authentication via API key header:

```bash
# Using Api-Key header
curl -H "Api-Key: your-api-key" http://localhost:3000/v2/applications.json

# Using X-Api-Key header
curl -H "X-Api-Key: your-api-key" http://localhost:3000/v2/applications.json
```

For testing purposes, any non-empty API key is accepted.

## Usage Examples

### List Applications

```bash
curl -H "Api-Key: test123" http://localhost:3000/v2/applications.json
```

### Get Specific Application

```bash
curl -H "Api-Key: test123" http://localhost:3000/v2/applications/12345678.json
```

### Create Alert Policy

```bash
curl -X POST http://localhost:3000/v2/alerts_policies.json \
  -H "Api-Key: test123" \
  -H "Content-Type: application/json" \
  -d '{
    "policy": {
      "name": "My Alert Policy",
      "incident_preference": "PER_POLICY"
    }
  }'
```

### Record Deployment

```bash
curl -X POST http://localhost:3000/v2/deployments.json \
  -H "Api-Key: test123" \
  -H "Content-Type: application/json" \
  -d '{
    "deployment": {
      "revision": "v1.2.3",
      "changelog": "Bug fixes",
      "description": "Production release",
      "user": "deploy-bot"
    }
  }'
```

### Execute NRQL Query (GraphQL)

```bash
curl -X POST http://localhost:3000/graphql \
  -H "Api-Key: test123" \
  -H "Content-Type: application/json" \
  -d '{
    "query": "{ actor { account(id: 12345) { nrql(query: \"SELECT count(*) FROM Transaction\") { results } } } }"
  }'
```

### Query Entities (GraphQL)

```bash
curl -X POST http://localhost:3000/graphql \
  -H "Api-Key: test123" \
  -H "Content-Type: application/json" \
  -d '{
    "query": "{ actor { entities(query: \"Production\") { guid name type domain alertSeverity } } }"
  }'
```

### Create NRQL Alert Condition (GraphQL)

```bash
curl -X POST http://localhost:3000/graphql \
  -H "Api-Key: test123" \
  -H "Content-Type: application/json" \
  -d '{
    "query": "mutation { alertsNrqlConditionStaticCreate(accountId: 12345, policyId: 100001, condition: { name: \"High Error Rate\", enabled: true, nrql: { query: \"SELECT count(*) FROM TransactionError\" }, terms: [{ threshold: 100, thresholdOccurrences: \"ALL\", thresholdDuration: 300, operator: \"ABOVE\", priority: \"CRITICAL\" }] }) { id name enabled } }"
  }'
```

### Create Dashboard (GraphQL)

```bash
curl -X POST http://localhost:3000/graphql \
  -H "Api-Key: test123" \
  -H "Content-Type: application/json" \
  -d '{
    "query": "mutation { dashboardCreate(accountId: 12345, dashboard: { name: \"My Dashboard\", description: \"Test dashboard\", permissions: \"PUBLIC_READ_WRITE\", pages: [{ name: \"Overview\" }] }) { entityResult { guid name } errors { type description } } }"
  }'
```

### Reset Mock Data

```bash
curl -X POST http://localhost:3000/mock/reset
```

## Pre-seeded Data

The mock server comes with pre-seeded data:

### Applications
- Production Web App (ID: 12345678)
- API Gateway Service (ID: 23456789)
- Background Worker (ID: 34567890)

### Alert Policies
- Production Critical Alerts (ID: 100001)
- API Performance Alerts (ID: 100002)
- Infrastructure Alerts (ID: 100003)

### Entities (for GraphQL)
- Production Web App (APM Application)
- API Gateway Service (APM Application)
- web-server-01 (Infrastructure Host)

## NRQL Support

The mock server parses basic NRQL queries and returns plausible mock data:

**Supported clauses:**
- `SELECT` - count(*), average(), percentile(), max(), min(), sum(), uniqueCount()
- `FROM` - Transaction, TransactionError, PageView, etc.
- `WHERE` - Basic conditions
- `SINCE` / `UNTIL` - Time ranges
- `LIMIT` - Result limits
- `FACET` - Group by fields
- `TIMESERIES` - Time series data

**Example queries:**
```sql
SELECT count(*) FROM Transaction
SELECT average(duration) FROM Transaction WHERE appName = 'MyApp'
SELECT count(*) FROM Transaction FACET name SINCE 1 hour ago LIMIT 10
SELECT count(*) FROM PageView TIMESERIES 5 minutes
```

## Project Structure

```
mock-newrelic/
├── package.json
├── README.md
└── src/
    ├── index.js              # Entry point, server setup
    ├── middleware/
    │   └── auth.js           # API key validation
    ├── routes/
    │   ├── v2/
    │   │   ├── applications.js
    │   │   ├── alerts.js
    │   │   ├── deployments.js
    │   │   ├── metrics.js
    │   │   └── keyTransactions.js
    │   └── graphql.js        # NerdGraph handler
    ├── data/
    │   └── store.js          # In-memory data store
    ├── graphql/
    │   ├── schema.js         # GraphQL schema
    │   └── resolvers.js      # GraphQL resolvers
    └── utils/
        └── nrql-parser.js    # NRQL query parser
```

## Development

```bash
# Start with file watching (Node.js 18+)
npm run dev
```

## License

MIT
