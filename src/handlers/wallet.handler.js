// src/handlers/wallet.handler.js
import * as WalletService from '../services/wallet.service.js';
import * as TransactionService from '../services/transactionService.js';

export const getBalance = async (req, res, next) => {
    try {
        const { accountId } = req.params;
        const balance = await WalletService.getBalance(accountId);
        res.json({ accountId, balance });
    } catch (err) {
        next(err);
    }
};

const handleTransactionRequest = async (req, res, next, type) => {
    try {
        const { accountId, amount } = req.body;
        const idempotencyKey = req.get('Idempotency-Key');

        if (!idempotencyKey) {
            return res.status(400).json({ error: 'Idempotency-Key header is required' });
        }

        const result = await TransactionService.processTransaction({
            type,
            accountId,
            amount,
            idempotencyKey
        });

        res.status(result.status).json(result.body);

    } catch (err) {
        if (err.message === 'Insufficient funds') {
            return res.status(400).json({ error: 'Insufficient funds' });
        }
        if (err.message.includes('Account') && err.message.includes('not found')) {
            return res.status(404).json({ error: err.message });
        }
        next(err);
    }
};

export const topup = async (req, res, next) => {
    await handleTransactionRequest(req, res, next, 'topup');
};

export const bonus = async (req, res, next) => {
    await handleTransactionRequest(req, res, next, 'bonus');
};

export const spend = async (req, res, next) => {
    await handleTransactionRequest(req, res, next, 'spend');
};
