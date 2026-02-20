// src/repositories/ledger.repository.js

export const getBalance = async (client, accountId) => {
    const result = await client.query(
        'SELECT SUM(amount) as balance FROM ledger_entries WHERE account_id = $1',
        [accountId]
    );
    return result.rows[0].balance ? parseFloat(result.rows[0].balance) : 0;
};

export const createTransaction = async (client, { type, description, idempotencyKey }) => {
    const result = await client.query(
        `INSERT INTO transactions (type, description, idempotency_key)
     VALUES ($1, $2, $3)
     RETURNING id, created_at`,
        [type, description, idempotencyKey]
    );
    return result.rows[0];
};

export const insertLedgerEntries = async (client, entries) => {
    // transactions should be inserted within a transaction block in simple 1-query-per-row or multi-value insert
    // entries: [{ transactionId, accountId, assetTypeId, amount }]

    // Construct values for bulk insert
    const values = [];
    const placeholders = entries.map((_, i) =>
        `($${i * 4 + 1}, $${i * 4 + 2}, $${i * 4 + 3}, $${i * 4 + 4})`
    ).join(', ');

    entries.forEach(e => {
        values.push(e.transactionId, e.accountId, e.assetTypeId, e.amount);
    });

    const query = `
    INSERT INTO ledger_entries (transaction_id, account_id, asset_type_id, amount)
    VALUES ${placeholders}
    RETURNING *
  `;

    const result = await client.query(query, values);
    return result.rows;
};
