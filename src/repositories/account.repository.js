// src/repositories/account.repository.js

export const findById = async (client, id) => {
    const result = await client.query(
        'SELECT * FROM accounts WHERE id = $1',
        [id]
    );
    return result.rows[0];
};

export const findByIdForUpdate = async (client, id) => {
    const result = await client.query(
        'SELECT * FROM accounts WHERE id = $1 FOR UPDATE',
        [id]
    );
    return result.rows[0];
};
