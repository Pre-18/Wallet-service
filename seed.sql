-- =============================================================
-- WALLET SERVICE — Schema + Seed Data
-- Double-Entry Ledger Architecture
-- =============================================================

DROP TABLE IF EXISTS idempotency_keys  CASCADE;
DROP TABLE IF EXISTS ledger_entries    CASCADE;
DROP TABLE IF EXISTS transactions      CASCADE;
DROP TABLE IF EXISTS accounts          CASCADE;
DROP TABLE IF EXISTS asset_types       CASCADE;

-- 1. ASSET TYPES
CREATE TABLE asset_types (
    id          SERIAL       PRIMARY KEY,
    name        VARCHAR(50)  NOT NULL UNIQUE,
    symbol      VARCHAR(10)  NOT NULL UNIQUE,
    description TEXT,
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- 2. ACCOUNTS
--    No balance column. Balance is always derived from ledger.
--    Both system wallets and user wallets live here.
CREATE TABLE accounts (
    id             UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    display_name   VARCHAR(100) NOT NULL,
    account_type   VARCHAR(20)  NOT NULL CHECK (account_type IN ('system', 'user')),
    asset_type_id  INT          NOT NULL REFERENCES asset_types(id),
    created_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- 3. TRANSACTIONS
--    One row per logical event. The "header" record.
CREATE TABLE transactions (
    id               UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    type             VARCHAR(30)  NOT NULL CHECK (type IN ('topup', 'bonus', 'spend')),
    description      TEXT,
    idempotency_key  VARCHAR(255) UNIQUE,
    created_at       TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- 4. LEDGER ENTRIES
--    Two rows per transaction — one debit, one credit.
--    negative amount = debit (money leaving account)
--    positive amount = credit (money entering account)
--    SUM of all entries in entire table always = 0
CREATE TABLE ledger_entries (
    id              BIGSERIAL     PRIMARY KEY,
    transaction_id  UUID          NOT NULL REFERENCES transactions(id),
    account_id      UUID          NOT NULL REFERENCES accounts(id),
    asset_type_id   INT           NOT NULL REFERENCES asset_types(id),
    amount          NUMERIC(20,4) NOT NULL,
    created_at      TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);

-- 5. IDEMPOTENCY KEYS
--    Prevents duplicate processing on client retries.
CREATE TABLE idempotency_keys (
    key             VARCHAR(255) PRIMARY KEY,
    transaction_id  UUID         REFERENCES transactions(id),
    response_status INT          NOT NULL,
    response_body   JSONB        NOT NULL,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- Indexes for fast balance queries and history lookups
CREATE INDEX idx_ledger_account     ON ledger_entries(account_id);
CREATE INDEX idx_ledger_asset       ON ledger_entries(asset_type_id);
CREATE INDEX idx_ledger_transaction ON ledger_entries(transaction_id);


-- =============================================================
-- SEED DATA
-- =============================================================

INSERT INTO asset_types (name, symbol, description) VALUES
    ('Gold Coins',     'GLD', 'Primary in-game currency earned through gameplay'),
    ('Diamonds',       'DMD', 'Premium currency for exclusive items'),
    ('Loyalty Points', 'LPT', 'Earned through purchases, redeemable for rewards');

-- System treasury accounts (fixed UUIDs for deterministic seeding)
INSERT INTO accounts (id, display_name, account_type, asset_type_id) VALUES
    ('00000000-0000-0000-0000-000000000001', 'Gold Treasury',           'system', 1),
    ('00000000-0000-0000-0000-000000000002', 'Diamond Treasury',        'system', 2),
    ('00000000-0000-0000-0000-000000000003', 'Loyalty Points Treasury', 'system', 3);

-- User wallets (one per user per asset type)
INSERT INTO accounts (id, display_name, account_type, asset_type_id) VALUES
    ('00000000-0000-0000-0001-000000000001', 'Alice - Gold Coins',     'user', 1),
    ('00000000-0000-0000-0001-000000000002', 'Alice - Diamonds',       'user', 2),
    ('00000000-0000-0000-0001-000000000003', 'Alice - Loyalty Points', 'user', 3),
    ('00000000-0000-0000-0002-000000000001', 'Bob - Gold Coins',       'user', 1),
    ('00000000-0000-0000-0002-000000000002', 'Bob - Diamonds',         'user', 2),
    ('00000000-0000-0000-0002-000000000003', 'Bob - Loyalty Points',   'user', 3);

-- Opening balances via double-entry ledger
-- Alice: 1000 Gold, 50 Diamonds, 200 Loyalty Points
WITH tx AS (
    INSERT INTO transactions (id, type, description)
    VALUES ('10000000-0000-0000-0000-000000000001', 'bonus', 'Opening balance - Alice')
    RETURNING id
)
INSERT INTO ledger_entries (transaction_id, account_id, asset_type_id, amount) VALUES
    ((SELECT id FROM tx), '00000000-0000-0000-0000-000000000001', 1, -1000),
    ((SELECT id FROM tx), '00000000-0000-0000-0001-000000000001', 1,  1000),
    ((SELECT id FROM tx), '00000000-0000-0000-0000-000000000002', 2,   -50),
    ((SELECT id FROM tx), '00000000-0000-0000-0001-000000000002', 2,    50),
    ((SELECT id FROM tx), '00000000-0000-0000-0000-000000000003', 3,  -200),
    ((SELECT id FROM tx), '00000000-0000-0000-0001-000000000003', 3,   200);

-- Bob: 500 Gold, 20 Diamonds, 100 Loyalty Points
WITH tx AS (
    INSERT INTO transactions (id, type, description)
    VALUES ('10000000-0000-0000-0000-000000000002', 'bonus', 'Opening balance - Bob')
    RETURNING id
)
INSERT INTO ledger_entries (transaction_id, account_id, asset_type_id, amount) VALUES
    ((SELECT id FROM tx), '00000000-0000-0000-0000-000000000001', 1,  -500),
    ((SELECT id FROM tx), '00000000-0000-0000-0002-000000000001', 1,   500),
    ((SELECT id FROM tx), '00000000-0000-0000-0000-000000000002', 2,   -20),
    ((SELECT id FROM tx), '00000000-0000-0000-0002-000000000002', 2,    20),
    ((SELECT id FROM tx), '00000000-0000-0000-0000-000000000003', 3,  -100),
    ((SELECT id FROM tx), '00000000-0000-0000-0002-000000000003', 3,   100);

-- Sanity check query (runs after seed, prints derived balances)
SELECT
    a.display_name,
    a.account_type,
    at.symbol,
    SUM(le.amount) AS balance
FROM ledger_entries le
JOIN accounts    a  ON a.id  = le.account_id
JOIN asset_types at ON at.id = le.asset_type_id
GROUP BY a.display_name, a.account_type, at.symbol
ORDER BY a.account_type DESC, a.display_name, at.symbol;
