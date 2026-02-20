import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import pool from '../src/db.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function seed() {
    const client = await pool.connect();
    try {
        const seedPath = path.join(__dirname, '../seed-large.sql');
        const seedSql = fs.readFileSync(seedPath, 'utf8');

        console.log('Running large seed...');
        await client.query(seedSql);
        console.log('Seed completed successfully.');
    } catch (err) {
        console.error('Error seeding database:', err);
        process.exit(1);
    } finally {
        client.release();
        await pool.end();
    }
}

seed();
