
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
           
            return res.status(existing.response_status).json(existing.response_body);
        }

       
        const originalJson = res.json;
        res.json = function (body) {
           
            res.json = originalJson;

          
          
            (async () => {
                const saveClient = await pool.connect();
                try {
                    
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
