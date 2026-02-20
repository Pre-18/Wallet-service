# Wallet Service

A high-integrity double-entry ledger wallet service built with Node.js and PostgreSQL.

## 🚀 Features

- **Double-Entry Ledger**: Every transaction is recorded as a debit and credit pair. Balances are derived from the sum of ledger entries (`SELECT SUM(amount)...`), ensuring auditability and zero-sum integrity.
- **Concurrency Control**: Robust locking mechanism (`SELECT FOR UPDATE`) prevents race conditions and double-spends.
- **Deadlock Avoidance**: Enforces a strict account locking order (ascending UUIDs) to ensure multiple concurrent transactions never deadlock.
- **Idempotency**: Supports `Idempotency-Key` headers to safely retry requests without side effects.
- **Dockerized**: Full environment (App + DB) spins up with a single command.

## 🛠 Tech Stack

- **Language**: **Node.js** (Express). Chosen for its non-blocking I/O, excellent JSON handling, and wide ecosystem.
- **Database**: **PostgreSQL**. Chosen for its ACID compliance, robust transactional support (`BEGIN`/`COMMIT`), and native locking primitives (`FOR UPDATE`) essential for financial correctness.
- **Library**: `pg` (node-postgres). We deliberately avoided ORMs (like Sequelize or TypeORM) to have direct control over SQL queries, transaction boundaries, and locking syntax, which is critical for this high-performance use case.

## ⚙️ Setup & Running

### Prerequisites
- Docker & Docker Compose

### Quick Start
1. **Spin up the stack**:
   ```bash
   docker-compose up --build
   ```
   This command starts the database, waits for it to be ready, runs the seed script, and starts the API server on port 3000.

### Manual Setup (Without Docker)
1. Install PostgreSQL and create a DB `wallet_db`.
2. Configure `.env` with your DB credentials.
3. Run `npm install`.
4. Run `npm run db:seed` to initialize the schema and data.
5. Run `npm start`.

## 🧪 Verification

I have included an automated verification suite:

1. **Functional Verification**:
   ```bash
   node scripts/verify.js
   ```
   Tests basic flows: Topup, Spend, Balance Check, Idempotency, Logic Errors (Insufficient funds).

2. **Concurrency ("Killer") Test**:
   ```bash
   node scripts/test_concurrency.js
   ```
   Simulates concurrent spend requests. Verifies that the system allows only one valid transaction and rejects double-spends.

3. **Idempotency Test**:
   ```bash
   node scripts/test_idempotency.js
   ```
   Verifies that duplicate keys return cached responses without re-processing.

4. **Ledger Integrity**:
   Check that the sum of all ledger entries is always 0.
   ```bash
   # If running via Docker
   docker exec dino-assignment-db-1 psql -U postgres -d wallet_db -c "SELECT SUM(amount) FROM ledger_entries;"
   ```

## 🧠 Concurrency Strategy

To satisfy the "Critical Constraints":

1. **Transaction Isolation**: All write operations run within a `BEGIN ... COMMIT` block.
2. **Pessimistic Locking**: We use `SELECT ... FOR UPDATE` to lock the account rows involved in a transaction. This prevents other transactions from reading stale balance data while a modification is in progress.
3. **Deadlock Prevention**: We accept a trade-off of latency for consistency by sorting the Account IDs before locking. Regardless of who initiates the transaction, we always lock `Account A` then `Account B` (where ID A < ID B). This makes circular wait conditions impossible.

## 📂 Project Structure

- `src/handlers`: HTTP Request entry points.
- `src/services`: Business logic, locking, and atomic transaction coordination.
- `src/repositories`: Raw SQL queries to the database.
- `src/middleware`: Idempotency interceptors.
