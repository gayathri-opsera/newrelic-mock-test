// Mock New Relic API Server - opseranr v1.3.0
const express = require('express');
const path = require('path');
const { graphqlHTTP } = require('express-graphql');
const { authMiddleware } = require('./middleware/auth');
const applicationsRouter = require('./routes/v2/applications');
const alertsRouter = require('./routes/v2/alerts');
const deploymentsRouter = require('./routes/v2/deployments');
const metricsRouter = require('./routes/v2/metrics');
const keyTransactionsRouter = require('./routes/v2/keyTransactions');
const apiKeysRouter = require('./routes/v2/apiKeys');
const agentRouter = require('./routes/agent');
const v1MetricsRouter = require('./routes/v1/metrics');
const { schema, rootResolver } = require('./routes/graphql');
const store = require('./data/store');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(express.json());

// Request logging
app.use((req, res, next) => {
  console.log(`${new Date().toISOString()} ${req.method} ${req.path}`);
  next();
});

// Serve static files (UI dashboard)
app.use(express.static(path.join(__dirname, 'public')));

// Health check (no auth required)
app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Mock reset endpoint (no auth required)
app.post('/mock/reset', (req, res) => {
  store.reset();
  res.json({ message: 'Store reset to initial state', timestamp: new Date().toISOString() });
});

// Seed endpoint - create test applications (no auth required)
app.post('/api/seed', async (req, res) => {
  try {
    const defaultApps = [
      { name: 'vote-dev', language: 'python' },
      { name: 'vote-qa', language: 'python' },
      { name: 'result-dev', language: 'nodejs' },
      { name: 'result-qa', language: 'nodejs' },
      { name: 'worker-dev', language: 'dotnet' },
      { name: 'worker-qa', language: 'dotnet' }
    ];

    const appsToSeed = req.body.applications || defaultApps;
    const seededApps = [];

    for (const appInput of appsToSeed) {
      const appName = typeof appInput === 'string' ? appInput : appInput.name;
      const language = typeof appInput === 'string' ? 'unknown' : (appInput.language || 'unknown');

      // Check if app already exists
      const existingApps = await Promise.resolve(store.getApplications());
      const existing = existingApps.find(a => a.name === appName);

      if (existing) {
        seededApps.push(existing);
      } else {
        const newApp = await Promise.resolve(store.createApplication({
          name: appName,
          language: language,
          health_status: 'green',
          reporting: true,
          application_summary: {
            response_time: Math.floor(Math.random() * 100) + 20,
            throughput: Math.floor(Math.random() * 500) + 100,
            error_rate: Math.random() * 2,
            apdex_target: 0.5,
            apdex_score: Math.random() * 0.2 + 0.8,
            host_count: 1,
            instance_count: 1
          }
        }));
        seededApps.push(newApp);
      }
    }

    res.json({
      seeded: true,
      count: seededApps.length,
      applications: seededApps
    });
  } catch (err) {
    console.error('Error seeding applications:', err);
    res.status(500).json({ error: err.message });
  }
});

// GET /api/seed - list what would be seeded
app.get('/api/seed', (req, res) => {
  res.json({
    message: 'POST to this endpoint to seed applications',
    default_applications: [
      { name: 'vote-dev', language: 'python' },
      { name: 'vote-qa', language: 'python' },
      { name: 'result-dev', language: 'nodejs' },
      { name: 'result-qa', language: 'nodejs' },
      { name: 'worker-dev', language: 'dotnet' },
      { name: 'worker-qa', language: 'dotnet' }
    ],
    example_request: {
      applications: ['my-app-dev', 'my-app-qa']
    }
  });
});

// Agent listener endpoints (uses license key, not API key)
app.use('/agent_listener', agentRouter);
app.use('/agent', agentRouter);

// V1 Metrics Query API (no auth - used by canary analysis)
app.use('/v1', v1MetricsRouter);

// Apply auth middleware to all API routes
app.use('/v2', authMiddleware);
app.use('/graphql', authMiddleware);

// Check for XML extension and return error
app.use('/v2', (req, res, next) => {
  if (req.path.endsWith('.xml')) {
    return res.status(400).json({
      error: {
        title: 'Unsupported format',
        message: 'XML format is not supported. Please use .json extension.'
      }
    });
  }
  next();
});

// REST API v2 routes
app.use('/v2', applicationsRouter);
app.use('/v2', alertsRouter);
app.use('/v2', deploymentsRouter);
app.use('/v2', metricsRouter);
app.use('/v2', keyTransactionsRouter);
app.use('/v2', apiKeysRouter);

// GraphQL endpoint
app.use('/graphql', graphqlHTTP({
  schema: schema,
  rootValue: rootResolver,
  graphiql: true
}));

// 404 handler
app.use((req, res) => {
  res.status(404).json({
    error: {
      title: 'Not Found',
      message: `The requested endpoint ${req.path} was not found`
    }
  });
});

// Error handler
app.use((err, req, res, next) => {
  console.error('Error:', err);
  res.status(500).json({
    error: {
      title: 'Internal Server Error',
      message: err.message
    }
  });
});

app.listen(PORT, () => {
  console.log(`Mock New Relic API v1.3.0 running on port ${PORT}`);
  console.log(`Dashboard: http://localhost:${PORT}/`);
  console.log(`REST API:  http://localhost:${PORT}/v2`);
  console.log(`GraphQL:   http://localhost:${PORT}/graphql`);
  console.log(`Agent:     http://localhost:${PORT}/agent_listener`);
  console.log(`Metrics:   http://localhost:${PORT}/v1/metrics?app={name}&metric=errorRate`);
  console.log(`Health:    http://localhost:${PORT}/health`);
  console.log(`Seed:      POST http://localhost:${PORT}/api/seed`);
  console.log(`Reset:     POST http://localhost:${PORT}/mock/reset`);
});

module.exports = app;
