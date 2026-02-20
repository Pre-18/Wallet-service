
const URL = 'http://localhost:3000/transactions/spend';
const ALICE = '00000000-0000-0000-0001-000000000001';
const AMOUNT = 600;

// Alice starts with 1000 Gold (after seed)
// We try to spend 600 TWICE.
// Total attempted: 1200.
// Expected: One success (balance -> 400), One failure (Insufficient funds).

async function sendRequest(key) {
    try {
        const res = await fetch(URL, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Idempotency-Key': key
            },
            body: JSON.stringify({ accountId: ALICE, amount: AMOUNT })
        });
        const data = await res.json();
        return { status: res.status, data };
    } catch (e) {
        return { status: 'NETWORK_ERROR', error: e.message };
    }
}

async function run() {
    console.log('Starting Concurrency Test...');
    console.log(`Initial State: Alice has 1000 Gold. Attempting to spend 600 twice concurrently.`);

    // Fire requests in parallel
    const p1 = sendRequest('conc-test-1-' + Date.now());
    const p2 = sendRequest('conc-test-2-' + Date.now());

    const results = await Promise.all([p1, p2]);

    console.log('\n--- Results ---');
    console.log('Request 1:', JSON.stringify(results[0]));
    console.log('Request 2:', JSON.stringify(results[1]));

    const successes = results.filter(r => r.status === 200).length;
    const failures = results.filter(r => r.status === 400 && r.data.error === 'Insufficient funds').length;

    console.log(`\nSuccesses: ${successes}`);
    console.log(`Failures (Insufficient funds): ${failures}`);

    if (successes === 1 && failures === 1) {
        console.log('\n✅ TEST PASSED: Concurrency handled correctly. No double spend.');
    } else if (successes === 2) {
        console.log('\n❌ TEST FAILED: DOUBLE SPEND DETECTED! Balance went negative!');
    } else {
        console.log('\n❌ TEST FAILED: Unexpected outcome.');
    }
}

run();
