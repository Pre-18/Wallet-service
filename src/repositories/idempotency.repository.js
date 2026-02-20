// src/repositories/idempotency.repository.js

export const findByKey = async (client, key) => {
    const result = await client.query(
        'SELECT * FROM idempotency_keys WHERE key = $1',
        [key]
    );
    return result.rows[0];
};

export const create = async (client, { key, transactionId, responseStatus, responseBody }) => {
    const result = await client.query(
        `INSERT INTO idempotency_keys (key, transaction_id, response_status, response_body)
     VALUES ($1, $2, $3, $4)
     RETURNING *`,
        [key, transactionId, responseStatus, responseBody]
    );
    return result.rows[0];
};
