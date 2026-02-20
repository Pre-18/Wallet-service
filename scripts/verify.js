
const BASE_URL = 'http://localhost:3000';
const ALICE_GOLD_ID = '00000000-0000-0000-0001-000000000001';

async function runTests() {
    console.log('Starting verification...');

    try {
        // 1. Get Balance
        console.log('\n[1] Get Balance (Alice Gold)');
        const res1 = await fetch(`${BASE_URL}/wallets/${ALICE_GOLD_ID}/balance`);
        const data1 = await res1.json();
        console.log(`Status: ${res1.status}, Balance: ${data1.balance}`);

        // Initial balance from seed: 1000
        if (data1.balance !== 1000) console.error('FAIL: Expected 1000');
        else console.log('PASS');

        // 2. Topup
        console.log('\n[2] Topup 100');
        const key2 = 'idemp-' + Date.now();
        const res2 = await fetch(`${BASE_URL}/transactions/topup`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Idempotency-Key': key2
            },
            body: JSON.stringify({ accountId: ALICE_GOLD_ID, amount: 100 })
        });
        const data2 = await res2.json();
        console.log(`Status: ${res2.status}, New Balance: ${data2.balance}`);

        // 1000 + 100 = 1100
        if (data2.balance !== 1100) console.error('FAIL: Expected 1100');
        else console.log('PASS');

        // 3. Idempotency Retry
        console.log('\n[3] Topup Retry (Same Key)');
        const res3 = await fetch(`${BASE_URL}/transactions/topup`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Idempotency-Key': key2
            },
            body: JSON.stringify({ accountId: ALICE_GOLD_ID, amount: 100 })
        });
        const data3 = await res3.json();
        console.log(`Status: ${res3.status}, Balance: ${data3.balance}`);
        // Should be same as data2
        if (data3.balance !== 1100) console.error('FAIL: Expected 1100 (Idempotent)');
        else console.log('PASS');

        // 4. Spend
        console.log('\n[4] Spend 200');
        // Unique key for spend
        const key4 = 'spend-' + Date.now();
        const res4 = await fetch(`${BASE_URL}/transactions/spend`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Idempotency-Key': key4
            },
            body: JSON.stringify({ accountId: ALICE_GOLD_ID, amount: 200 })
        });
        const data4 = await res4.json();
        console.log(`Status: ${res4.status}, Start Balance: ${data4.balance}`);

        // 1100 - 200 = 900
        if (data4.balance !== 900) console.error('FAIL: Expected 900');
        else console.log('PASS');

        // 5. Insufficient Funds
        console.log('\n[5] Spend 5000 (Fail)');
        const key5 = 'fail-' + Date.now();
        const res5 = await fetch(`${BASE_URL}/transactions/spend`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Idempotency-Key': key5
            },
            body: JSON.stringify({ accountId: ALICE_GOLD_ID, amount: 5000 })
        });
        const data5 = await res5.json();
        console.log(`Status: ${res5.status}, Error: ${data5.error}`);

        if (res5.status !== 400) console.error('FAIL: Expected 400');
        else console.log('PASS');

    } catch (err) {
        console.error("Test Error:", err);
    }

    console.log('\nTests Completed.');
    process.exit(0);
}

// Check if server is up?
const checkServer = async () => {
    try {
        await fetch(`${BASE_URL}/wallets/${ALICE_GOLD_ID}/balance`);
        runTests();
    } catch (e) {
        console.log('Waiting for server...');
        setTimeout(checkServer, 1000);
    }
};

checkServer();
