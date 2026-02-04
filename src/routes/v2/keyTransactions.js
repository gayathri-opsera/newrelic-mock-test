const express = require('express');
const router = express.Router();
const store = require('../../data/store');

/**
 * GET /v2/key_transactions.json
 * List all key transactions
 */
router.get('/key_transactions.json', (req, res) => {
  let keyTransactions = store.getKeyTransactions();

  // Support filtering by name
  if (req.query.filter && req.query.filter.name) {
    const nameFilter = req.query.filter.name.toLowerCase();
    keyTransactions = keyTransactions.filter(kt =>
      kt.name.toLowerCase().includes(nameFilter)
    );
  }

  // Support filtering by application ID
  if (req.query.filter && req.query.filter.application_id) {
    const appId = parseInt(req.query.filter.application_id);
    keyTransactions = keyTransactions.filter(kt =>
      kt.links.application === appId
    );
  }

  // Pagination
  const page = parseInt(req.query.page) || 1;
  const perPage = Math.min(parseInt(req.query.per_page) || 25, 100);
  const startIndex = (page - 1) * perPage;
  const endIndex = startIndex + perPage;
  const paginatedKT = keyTransactions.slice(startIndex, endIndex);

  res.set({
    'X-Total-Count': keyTransactions.length.toString(),
    'X-Page': page.toString(),
    'X-Per-Page': perPage.toString()
  });

  res.json({
    key_transactions: paginatedKT
  });
});

module.exports = router;
