import express from 'express';
import * as WalletHandler from './handlers/wallet.handler.js';
import { validateTransaction, validateAccountId } from './middleware/validation.js';

const app = express();
app.use(express.json());

// Routes
app.get('/wallets/:accountId/balance', validateAccountId, WalletHandler.getBalance);

app.post('/transactions/topup', validateTransaction, WalletHandler.topup);
app.post('/transactions/bonus', validateTransaction, WalletHandler.bonus);
app.post('/transactions/spend', validateTransaction, WalletHandler.spend);

// Health check
app.get('/health', (req, res) => {
    res.json({ status: 'healthy', timestamp: new Date().toISOString() });
});

// Error Handler
app.use((err, req, res, next) => {
    console.error(err);
    if (err.code === '23505') {
        if (err.constraint === 'transactions_idempotency_key_key') {
            return res.status(409).json({ error: 'Idempotency key conflict' });
        }
    }
    res.status(500).json({ error: err.message || 'Internal Server Error' });
});

export default app;
