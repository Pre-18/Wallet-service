import pool from '../db.js';
import * as AccountRepo from '../repositories/account.repository.js';
import * as LedgerRepo from '../repositories/ledger.repository.js';
import * as IdempotencyRepo from '../repositories/idempotency.repository.js';

// Hardcoded Treasury IDs as per requirements
const TREASURY_IDS = {
    1: '00000000-0000-0000-0000-000000000001', // Gold
    2: '00000000-0000-0000-0000-000000000002', // Diamonds
    3: '00000000-0000-0000-0000-000000000003'  // Loyalty Points
};

export const processTransaction = async ({
    type,
    accountId,
    amount,
    idempotencyKey
}) => {
    const client = await pool.connect();
    try {
        await client.query('BEGIN');

        // 1. Check idempotency key INSIDE transaction to prevent race conditions
        const existingIdempotency = await IdempotencyRepo.findByKey(client, idempotencyKey);
        if (existingIdempotency) {
            await client.query('ROLLBACK');
            return {
                status: existingIdempotency.response_status,
                body: existingIdempotency.response_body
            };
        }

        // 2. Validation
        if (!amount || amount <= 0) {
            throw new Error('Amount must be positive');
        }

        // 3. Fetch User Account to get Asset Type
        const userAccount = await AccountRepo.findById(client, accountId);
        if (!userAccount) {
            throw new Error(`Account ${accountId} not found`);
        }

        const assetTypeId = userAccount.asset_type_id;
        const treasuryId = TREASURY_IDS[assetTypeId];

        if (!treasuryId) {
            throw new Error(`No treasury defined for asset type ${assetTypeId}`);
        }

        // Determine Debit/Credit
        let debitAccountId, creditAccountId;
        if (type === 'topup' || type === 'bonus') {
            debitAccountId = treasuryId;
            creditAccountId = userAccount.id;
        } else if (type === 'spend') {
            debitAccountId = userAccount.id;
            creditAccountId = treasuryId;
        } else {
            throw new Error(`Invalid transaction type: ${type}`);
        }

        // 4. Lock Accounts (Ascending UUID Order)
        const firstLock = debitAccountId < creditAccountId ? debitAccountId : creditAccountId;
        const secondLock = debitAccountId < creditAccountId ? creditAccountId : debitAccountId;

        const acct1 = await AccountRepo.findByIdForUpdate(client, firstLock);
        if (!acct1) throw new Error(`Account ${firstLock} not found during lock`);

        let acct2;
        if (firstLock !== secondLock) {
            acct2 = await AccountRepo.findByIdForUpdate(client, secondLock);
            if (!acct2) throw new Error(`Account ${secondLock} not found during lock`);
        }

        // 5. For Spend: Verify Balance >= Amount AFTER lock
        if (type === 'spend') {
            const currentBalance = await LedgerRepo.getBalance(client, userAccount.id);
            if (currentBalance < amount) {
                const error = new Error('Insufficient funds');
                error.status = 400;
                throw error;
            }
        }

        // 6. Insert into transactions table
        const txn = await LedgerRepo.createTransaction(client, {
            type,
            description: `${type} transaction`,
            idempotencyKey
        });

        // 7. Insert ledger entries
        const entries = [
            {
                transactionId: txn.id,
                accountId: debitAccountId,
                assetTypeId: assetTypeId,
                amount: -amount
            },
            {
                transactionId: txn.id,
                accountId: creditAccountId,
                assetTypeId: assetTypeId,
                amount: amount
            }
        ];

        await LedgerRepo.insertLedgerEntries(client, entries);

        // 8. Store idempotency key + response (PENDING COMMIT)
        // We calculate balance first to store it in response
        const newBalance = await LedgerRepo.getBalance(client, userAccount.id);
        const stringAmount = amount.toFixed(4);

        const responseBody = {
            transactionId: txn.id,
            accountId: userAccount.id,
            balance: newBalance,
            amount: stringAmount,
            status: 'COMPLETED'
        };

        await IdempotencyRepo.create(client, {
            key: idempotencyKey,
            transactionId: txn.id,
            responseStatus: 200,
            responseBody
        });

        // 9. Commit Transaction
        await client.query('COMMIT');

        return {
            status: 200,
            body: responseBody
        };

    } catch (err) {
        try {
            await client.query('ROLLBACK');
        } catch (e) {
            // ignore rollback error
        }
        throw err;
    } finally {
        client.release();
    }
};
