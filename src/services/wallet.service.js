// src/services/wallet.service.js
import pool from '../db.js';
import * as AccountRepo from '../repositories/account.repository.js';
import * as LedgerRepo from '../repositories/ledger.repository.js';
import { v4 as uuidv4 } from 'uuid';

export const getBalance = async (accountId) => {
    const client = await pool.connect();
    try {
        return await LedgerRepo.getBalance(client, accountId);
    } finally {
        client.release();
    }
};

const getTreasuryAccount = async (client, assetTypeId) => {
    // Hardcoded IDs from seed for simplicity, or look up by type
    // In a real app, we might query by account_type='system' and asset_type_id
    const result = await client.query(
        "SELECT id FROM accounts WHERE account_type = 'system' AND asset_type_id = $1",
        [assetTypeId]
    );
    if (result.rows.length === 0) throw new Error(`Treasury not found for asset type ${assetTypeId}`);
    return result.rows[0];
};

export const processTransaction = async ({
    type,
    accountId,
    amount,
    idempotencyKey,
    description
}) => {
    const client = await pool.connect();
    try {
        await client.query('BEGIN');

        // 1. Validate Amount
        if (amount <= 0) throw new Error('Amount must be positive');

        // 2. Fetch User Account to get Asset Type
        const userAccount = await AccountRepo.findById(client, accountId);
        if (!userAccount) throw new Error('Account not found');

        // 3. Identify Counterparty (Treasury)
        const treasuryAccount = await getTreasuryAccount(client, userAccount.asset_type_id);

        // 4. Determine Debit/Credit sides based on transaction type
        let debitAccountId, creditAccountId;
        if (type === 'topup' || type === 'bonus') {
            debitAccountId = treasuryAccount.id;
            creditAccountId = userAccount.id;
        } else if (type === 'spend') {
            debitAccountId = userAccount.id;
            creditAccountId = treasuryAccount.id;
        } else {
            throw new Error('Invalid transaction type');
        }

        // 5. Locking Strategy: Sort UUIDs to prevent deadlocks
        const firstLock = debitAccountId < creditAccountId ? debitAccountId : creditAccountId;
        const secondLock = debitAccountId < creditAccountId ? creditAccountId : debitAccountId;

        await AccountRepo.findByIdForUpdate(client, firstLock);
        if (firstLock !== secondLock) {
            await AccountRepo.findByIdForUpdate(client, secondLock);
        }

        // 6. Check Balance for Debit Side (if it's a User spend)
        // We don't check treasury balance strictly as it's a system account (can go negative or is infinite source)
        // But if user is spending, we must check user balance.
        if (type === 'spend') {
            const currentBalance = await LedgerRepo.getBalance(client, userAccount.id);
            if (currentBalance < amount) {
                throw new Error('Insufficient funds');
            }
        }

        // 7. Create Transaction Record
        const transactionId = uuidv4();
        // We can reuse the repo provided CreateTransaction but we need to pass UUID if we want to determine it beforehand
        // Or let Repo generate it. Let's use Repo.
        // Actually Repo uses DEFAULT gen_random_uuid(), let's use that.
        // Wait, we need the ID for ledger entries.
        // Let's adjust LedgerRepo.createTransaction to return the ID.

        // However, we want to insert into `transactions` table first.
        // We'll call LedgerRepo.createTransaction but catch unique constraint violations for idempotencyKey??
        // Handled by middleware mostly, but DB constraint is final guard.

        // Note: Repository uses `RETURNING id` so we are good.
        const txnRecord = await client.query(
            `INSERT INTO transactions (type, description, idempotency_key)
             VALUES ($1, $2, $3)
             RETURNING id, created_at`,
            [type, description, idempotencyKey]
        ); // Doing raw query here to keep transaction context or move to repo? 
        // Better to use repo but allow passing client.
        // My repo design takes client. Good.
        // RE-READING Repo: LedgerRepo.createTransaction takes client.

        // Let's use the repo properly.
        // But wait, the previous `createTransaction` implementation didn't check for failure.
        // It's inside a transaction block here.

        // 8. Create Ledger Entries
        const entries = [
            {
                transactionId: txnRecord.rows[0].id,
                accountId: debitAccountId,
                assetTypeId: userAccount.asset_type_id,
                amount: -amount // Debit is negative
            },
            {
                transactionId: txnRecord.rows[0].id,
                accountId: creditAccountId,
                assetTypeId: userAccount.asset_type_id,
                amount: amount // Credit is positive
            }
        ];

        await LedgerRepo.insertLedgerEntries(client, entries);

        await client.query('COMMIT');

        // Return new balance
        const newBalance = await LedgerRepo.getBalance(client, userAccount.id);
        return {
            transactionId: txnRecord.rows[0].id,
            balance: newBalance,
            status: 'COMPLETED'
        };

    } catch (err) {
        await client.query('ROLLBACK');
        throw err;
    } finally {
        client.release();
    }
};
