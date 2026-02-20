
const URL = 'http://localhost:3000/transactions/spend';
const ALICE = '00000000-0000-0000-0001-000000000001';
const KEY = 'duplicate-test-' + Date.now();
const AMOUNT = 50;

async function sendRequest(label) {
    console.log(`\nSending ${label}...`);
    try {
        const res = await fetch(URL, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Idempotency-Key': KEY
            },
            body: JSON.stringify({ accountId: ALICE, amount: AMOUNT })
        });
        const data = await res.json();
        console.log(`Status: ${res.status}`);
        console.log(`Body:`, JSON.stringify(data, null, 2));
        return { status: res.status, data };
    } catch (e) {
        console.error('Error:', e.message);
        return { error: e.message };
    }
}

async function run() {
    console.log('Starting Idempotency Test...');

    // 1. First Request
    const r1 = await sendRequest('Request 1');

    // 2. Second Request (Same Key)
    const r2 = await sendRequest('Request 2 (Duplicate Key)');

    if (r1.status === 200 && r2.status === 200) {
        if (JSON.stringify(r1.data) === JSON.stringify(r2.data)) {
            console.log('\n✅ TEST PASSED: Responses are identical.');

            // Start balance check?
            // r1.data.balance should match r2.data.balance
        } else {
            console.log('\n❌ TEST FAILED: Responses differ!');
        }
    } else {
        console.log('\n❌ TEST FAILED: Requests did not succeed as expected.');
    }
}

run();
