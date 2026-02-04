/**
 * Simple NRQL query parser
 * Parses basic NRQL queries and returns structured information
 */

function parseNrql(query) {
  const result = {
    select: [],
    from: null,
    where: [],
    since: null,
    until: null,
    limit: null,
    facet: null,
    timeseries: null,
    raw: query
  };

  if (!query || typeof query !== 'string') {
    return result;
  }

  // Normalize query
  const normalizedQuery = query.trim();

  // Parse SELECT clause
  const selectMatch = normalizedQuery.match(/SELECT\s+(.+?)\s+FROM/i);
  if (selectMatch) {
    result.select = selectMatch[1]
      .split(',')
      .map(s => s.trim())
      .filter(s => s.length > 0);
  }

  // Parse FROM clause
  const fromMatch = normalizedQuery.match(/FROM\s+(\w+)/i);
  if (fromMatch) {
    result.from = fromMatch[1];
  }

  // Parse WHERE clause
  const whereMatch = normalizedQuery.match(/WHERE\s+(.+?)(?:\s+SINCE|\s+UNTIL|\s+LIMIT|\s+FACET|\s+TIMESERIES|$)/i);
  if (whereMatch) {
    // Simple parsing of WHERE conditions
    const whereClause = whereMatch[1];
    const conditions = whereClause.split(/\s+AND\s+/i);
    result.where = conditions.map(c => c.trim());
  }

  // Parse SINCE clause
  const sinceMatch = normalizedQuery.match(/SINCE\s+(.+?)(?:\s+UNTIL|\s+LIMIT|\s+FACET|\s+TIMESERIES|$)/i);
  if (sinceMatch) {
    result.since = sinceMatch[1].trim();
  }

  // Parse UNTIL clause
  const untilMatch = normalizedQuery.match(/UNTIL\s+(.+?)(?:\s+LIMIT|\s+FACET|\s+TIMESERIES|$)/i);
  if (untilMatch) {
    result.until = untilMatch[1].trim();
  }

  // Parse LIMIT clause
  const limitMatch = normalizedQuery.match(/LIMIT\s+(\d+)/i);
  if (limitMatch) {
    result.limit = parseInt(limitMatch[1]);
  }

  // Parse FACET clause
  const facetMatch = normalizedQuery.match(/FACET\s+(\w+)/i);
  if (facetMatch) {
    result.facet = facetMatch[1];
  }

  // Parse TIMESERIES clause
  const timeseriesMatch = normalizedQuery.match(/TIMESERIES(?:\s+(\d+)\s*(\w+))?/i);
  if (timeseriesMatch) {
    result.timeseries = {
      value: timeseriesMatch[1] ? parseInt(timeseriesMatch[1]) : 1,
      unit: timeseriesMatch[2] || 'minute'
    };
  }

  return result;
}

/**
 * Generate mock NRQL results based on parsed query
 */
function generateNrqlResults(parsedQuery) {
  const { select, from, facet, timeseries, limit } = parsedQuery;

  // Determine result count
  const resultCount = limit || (timeseries ? 30 : (facet ? 10 : 1));

  const results = [];

  for (let i = 0; i < resultCount; i++) {
    const result = {};

    // Generate values for each selected field
    select.forEach(field => {
      const lowerField = field.toLowerCase();

      if (lowerField.includes('count(*)') || lowerField === 'count(*)') {
        result['count'] = Math.floor(Math.random() * 10000) + 500;
      } else if (lowerField.includes('count')) {
        result[field] = Math.floor(Math.random() * 10000) + 100;
      } else if (lowerField.includes('percentage')) {
        // percentage(count(*), WHERE error IS true) returns error rate
        result[field] = Math.random() * 5; // 0-5% error rate
      } else if (lowerField.includes('average(duration)') || lowerField === 'average(duration)') {
        result['average.duration'] = Math.random() * 0.5 + 0.05; // 50-550ms in seconds
      } else if (lowerField.includes('average') || lowerField.includes('avg')) {
        result[field] = Math.random() * 500 + 10;
      } else if (lowerField.includes('percentile(duration')) {
        // percentile(duration, 95) - p95 latency
        result['percentile.duration'] = Math.random() * 1.5 + 0.1; // 100-1600ms in seconds
      } else if (lowerField.includes('percentile')) {
        result[field] = Math.random() * 1000 + 50;
      } else if (lowerField.includes('max')) {
        result[field] = Math.random() * 2000 + 100;
      } else if (lowerField.includes('min')) {
        result[field] = Math.random() * 100;
      } else if (lowerField.includes('sum')) {
        result[field] = Math.floor(Math.random() * 100000) + 1000;
      } else if (lowerField.includes('rate')) {
        result[field] = Math.random() * 100;
      } else if (lowerField.includes('uniquecount')) {
        result[field] = Math.floor(Math.random() * 500) + 10;
      } else if (field === '*') {
        // For SELECT *, return common transaction fields
        result.timestamp = Date.now() - i * 60000;
        result.name = `WebTransaction/Controller/action${i}`;
        result.duration = Math.random() * 2;
        result.httpResponseCode = 200;
      } else {
        result[field] = Math.random() * 1000;
      }
    });

    // Add facet value if present
    if (facet) {
      result[facet] = generateFacetValue(facet, i);
    }

    // Add timestamp for timeseries
    if (timeseries) {
      const now = Date.now();
      const intervalMs = getIntervalMs(timeseries);
      result.beginTimeSeconds = Math.floor((now - (resultCount - i) * intervalMs) / 1000);
      result.endTimeSeconds = result.beginTimeSeconds + Math.floor(intervalMs / 1000);
    }

    results.push(result);
  }

  return results;
}

/**
 * Generate a plausible facet value
 */
function generateFacetValue(facet, index) {
  const lowerFacet = facet.toLowerCase();

  if (lowerFacet.includes('appname') || lowerFacet.includes('app')) {
    const apps = ['Production Web App', 'API Gateway Service', 'Background Worker', 'Mobile Backend'];
    return apps[index % apps.length];
  }

  if (lowerFacet.includes('host')) {
    return `web-server-${(index % 5) + 1}.example.com`;
  }

  if (lowerFacet.includes('name') || lowerFacet.includes('transaction')) {
    const transactions = [
      'WebTransaction/Controller/home',
      'WebTransaction/Controller/api/users',
      'WebTransaction/Controller/api/orders',
      'WebTransaction/Controller/checkout',
      'WebTransaction/Controller/login'
    ];
    return transactions[index % transactions.length];
  }

  if (lowerFacet.includes('error') || lowerFacet.includes('message')) {
    const errors = [
      'Connection timeout',
      'Database error',
      'Invalid input',
      'Authentication failed',
      'Rate limit exceeded'
    ];
    return errors[index % errors.length];
  }

  if (lowerFacet.includes('response') || lowerFacet.includes('status') || lowerFacet.includes('code')) {
    const codes = [200, 201, 400, 404, 500];
    return codes[index % codes.length];
  }

  return `${facet}_value_${index}`;
}

/**
 * Get interval in milliseconds from timeseries config
 */
function getIntervalMs(timeseries) {
  const { value, unit } = timeseries;
  const unitLower = unit.toLowerCase();

  if (unitLower.includes('second')) return value * 1000;
  if (unitLower.includes('minute')) return value * 60 * 1000;
  if (unitLower.includes('hour')) return value * 60 * 60 * 1000;
  if (unitLower.includes('day')) return value * 24 * 60 * 60 * 1000;

  return value * 60 * 1000; // Default to minutes
}

/**
 * Execute a mock NRQL query and return results
 */
function executeNrql(query) {
  const parsed = parseNrql(query);
  const results = generateNrqlResults(parsed);

  return {
    results,
    metadata: {
      eventTypes: parsed.from ? [parsed.from] : [],
      eventType: parsed.from,
      openEnded: !parsed.until,
      beginTime: parsed.since || '30 minutes ago',
      endTime: parsed.until || 'now',
      beginTimeMillis: Date.now() - 30 * 60 * 1000,
      endTimeMillis: Date.now(),
      rawSince: parsed.since,
      rawUntil: parsed.until,
      rawCompareWith: null,
      facet: parsed.facet,
      timeSeries: parsed.timeseries ? {
        begin: Date.now() - 30 * 60 * 1000,
        end: Date.now(),
        step: getIntervalMs(parsed.timeseries)
      } : null
    }
  };
}

module.exports = {
  parseNrql,
  generateNrqlResults,
  executeNrql
};
