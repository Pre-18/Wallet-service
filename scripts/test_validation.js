
const URL = 'http://localhost:3000/transactions/spend';
const VALID_UUID = '00000000-0000-0000-0001-000000000001';

async function test(label, body, expectedStatus, expectedError) {
    console.log(`Testing: ${label}`);
    try {
        const res = await fetch(URL, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Idempotency-Key': 'val-test-' + Date.now()
            },
            body: JSON.stringify(body)
        });
        const data = await res.json();

        if (res.status === expectedStatus) {
            if (expectedError && data.error !== expectedError) {
                console.log(`❌ FAILED: Expected error "${expectedError}", got "${data.error}"`);
                return false;
            }
            console.log(`✅ PASSED: Got status ${res.status}`);
            return true;
        } else {
            console.log(`❌ FAILED: Expected status ${expectedStatus}, got ${res.status}`);
            console.log('Response:', data);
            return false;
        }
    } catch (e) {
        console.error('Network Error:', e);
        return false;
    }
}

async function run() {
    console.log('--- Input Validation Tests ---\n');

    // 1. Invalid UUID
    await test('Invalid UUID', { accountId: 'invalid-uuid', amount: 100 }, 400, 'Invalid account ID format');

    // 2. Negative Amount
    await test('Negative Amount', { accountId: VALID_UUID, amount: -50 }, 400, 'Amount must be a positive number');

    // 3. Zero Amount
    await test('Zero Amount', { accountId: VALID_UUID, amount: 0 }, 400, 'Amount must be a positive number');

    // 4. Excessive Amount
    await test('Excessive Amount', { accountId: VALID_UUID, amount: 2000000 }, 400, 'Amount exceeds maximum limit');

    // 5. Valid Request (Should fail with insufficient funds or succeed, but pass validation)
    // We expect 200 or 400 (Insufficient funds), but NOT "Invalid account ID" or "Amount must be..."
    console.log('Testing: Valid Input (Validation Pass Check)');
    const res = await fetch(URL, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Idempotency-Key': 'val-test-valid-' + Date.now()
        },
        body: JSON.stringify({ accountId: VALID_UUID, amount: 10 })
    });

    if (res.status === 200 || (res.status === 400 && (await res.json()).error === 'Insufficient funds')) {
        console.log('✅ PASSED: Validation passed for valid input.');
    } else {
        console.log(`❌ FAILED: Valid input rejected with status ${res.status}`);
    }
}

run();
