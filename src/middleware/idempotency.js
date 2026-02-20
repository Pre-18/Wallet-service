// src/middleware/idempotency.js
import pool from '../db.js';
import * as IdempotencyRepo from '../repositories/idempotency.repository.js';

export const idempotency = async (req, res, next) => {
    const key = req.get('Idempotency-Key');
    if (!key) {
        return next();
    }

    const client = await pool.connect();
    try {
        const existing = await IdempotencyRepo.findByKey(client, key);
        if (existing) {
            // Return cached response
            // existing.response_body is JSONB, pg returns it as object
            return res.status(existing.response_status).json(existing.response_body);
        }

        // Attach a method to response to save the result later
        const originalJson = res.json;
        res.json = function (body) {
            // Restore original to avoid infinite loop if we call it
            res.json = originalJson;

            // Store in DB asynchronously (fire and forget or wait? Better wait to ensure consistency)
            // Since we are interception the end of the request, we should probably wait.
            // NOTE: This runs AFTER the main transaction logic processing.
            // The main transaction logic (WalletService) committed its transaction.
            // We now save the idempotency key.
            // Race condition: If two requests come in parallel:
            // 1. Both check findByKey -> null
            // 2. Both process transaction.
            // 3. Both try to insert into idempotency_keys.
            // 4. One fails (Unique constraint on key).

            // BUT: The transaction table ALSO has a unique constraint on `idempotency_key`.
            // So strict consistency is enforced by the `transactions` table insert in WalletService.
            // If the second one tries to insert into `transactions`, it will fail with Unique Constraint error.

            // So we just need to catch that error in the handler or service and handle it?
            // Actually, if the service fails, we don't save idempotency key with "success".
            // Use cases:
            // A. Success -> Save key + response.
            // B. Application Error (Insufficient funds) -> Save key + error response? 
            //    Usually idempotency implies replaying the result. If it failed due to logical error, it should fail again.

            // Let's save it.

            // We need a fresh client or re-use? Pool is fine.
            (async () => {
                const saveClient = await pool.connect();
                try {
                    // Determine transaction ID if available. 
                    // It might be in the body if we standardized the response.
                    const txId = body.transactionId || null;

                    await IdempotencyRepo.create(saveClient, {
                        key,
                        transactionId: txId,
                        responseStatus: res.statusCode,
                        responseBody: body
                    });
                } catch (err) {
                    console.error('Failed to save idempotency key', err);
                } finally {
                    saveClient.release();
                }
            })();

            return originalJson.call(this, body);
        };

        next();
    } catch (err) {
        next(err);
    } finally {
        client.release();
    }
};
