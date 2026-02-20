export const validateTransaction = (req, res, next) => {
    const { accountId, amount } = req.body;

    // Validate UUID format
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!accountId || !uuidRegex.test(accountId)) {
        return res.status(400).json({ error: 'Invalid account ID format' });
    }

    // Validate amount
    if (typeof amount !== 'number' || amount <= 0 || !isFinite(amount)) {
        return res.status(400).json({ error: 'Amount must be a positive number' });
    }

    if (amount > 1000000) {
        return res.status(400).json({ error: 'Amount exceeds maximum limit' });
    }

    next();
};

export const validateAccountId = (req, res, next) => {
    const { accountId } = req.params;
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

    if (!uuidRegex.test(accountId)) {
        return res.status(400).json({ error: 'Invalid account ID format' });
    }

    next();
};
