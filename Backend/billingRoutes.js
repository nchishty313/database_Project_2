
const express = require("express");
const crypto = require("crypto");
const pool = require("./db");

const router = express.Router();

// --------------------------------------------------
// AUTHENTICATION
// --------------------------------------------------

function requireCustomer(req, res, next) {
    if (!req.session || !req.session.clientId) {
        return res.status(401).json({
            message: "Customer login required."
        });
    }
    next();
}

function requireStaff(req, res, next) {
    if (!req.session || !req.session.staffId) {
        return res.status(401).json({
            message: "Staff login required."
        });
    }
    next();
}

router.use("/admin", requireStaff);

// --------------------------------------------------
// HELPERS
// --------------------------------------------------

function validId(value) {
    const id = Number(value);
    return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function toCents(value) {
    const number = Number(value);

    if (!Number.isFinite(number)) {
        return null;
    }

    return Math.round(number * 100);
}

function money(cents) {
    return (cents / 100).toFixed(2);
}

const chargeTypes = [
    "MATERIAL",
    "LABOR",
    "REPAIR",
    "UPGRADE",
    "DELIVERY",
    "OTHER",
    "DISCOUNT",
    "CREDIT"
];

function validateLines(lines) {
    if (!Array.isArray(lines) || lines.length === 0) {
        return { error: "At least one bill line is required." };
    }

    const normalized = [];
    let totalCents = 0;

    for (const item of lines) {
        if (!chargeTypes.includes(item.charge_type)) {
            return { error: "Invalid charge type." };
        }

        const amountCents = toCents(item.amount);

        if (amountCents === null) {
            return { error: "Every bill line needs a valid amount." };
        }

        const isCredit = ["DISCOUNT", "CREDIT"].includes(
            item.charge_type
        );

        if (isCredit && amountCents > 0) {
            return { error: "Discounts and credits must be negative or zero." };
        }

        if (!isCredit && amountCents < 0) {
            return { error: "Charges cannot have negative amounts." };
        }

        const quantity =
            item.quantity === null ||
            item.quantity === undefined ||
            item.quantity === ""
                ? null
                : Number(item.quantity);

        const unitPrice =
            item.unit_price === null ||
            item.unit_price === undefined ||
            item.unit_price === ""
                ? null
                : Number(item.unit_price);

        if (
            (quantity !== null &&
                (!Number.isFinite(quantity) || quantity < 0)) ||
            (unitPrice !== null &&
                (!Number.isFinite(unitPrice) || unitPrice < 0))
        ) {
            return { error: "Invalid quantity or unit price." };
        }

        normalized.push({
            charge_type: item.charge_type,
            description: item.description || null,
            quantity,
            unit_price: unitPrice,
            amount: money(amountCents)
        });

        totalCents += amountCents;
    }

    if (totalCents < 0) {
        return { error: "The total bill cannot be negative." };
    }

    return { lines: normalized, totalCents };
}

async function insertBillLines(connection, revisionId, lines) {
    for (const line of lines) {
        await connection.execute(
            `INSERT INTO bill_lines
             (revision_id, charge_type, description,
              quantity, unit_price, amount)
             VALUES (?, ?, ?, ?, ?, ?)`,
            [
                revisionId,
                line.charge_type,
                line.description,
                line.quantity,
                line.unit_price,
                line.amount
            ]
        );
    }
}

// Calculate the current payable amount.
// Refunded payments are excluded because they are no longer successful.
async function getBillSnapshot(connection, billId) {
    const [rows] = await connection.execute(
        `SELECT
            b.bill_id,
            b.status,
            b.fully_paid_at,

            COALESCE((
                SELECT br.total_amount
                FROM bill_revisions br
                WHERE br.bill_id = b.bill_id
                ORDER BY br.version_no DESC
                LIMIT 1
            ), 0) AS total_amount,

            COALESCE((
                SELECT SUM(p.amount)
                FROM payments p
                WHERE p.bill_id = b.bill_id
                  AND p.transaction_status = 'SUCCEEDED'
            ), 0) AS paid_amount

         FROM bills b
         WHERE b.bill_id = ?
         FOR UPDATE`,
        [billId]
    );

    return rows[0] || null;
}

async function refreshBillStatus(connection, billId) {
    const bill = await getBillSnapshot(connection, billId);

    if (!bill) {
        return null;
    }

    const total = toCents(bill.total_amount);
    const paid = toCents(bill.paid_amount);

    const balance = total - paid;

    let status;

    if (balance <= 0) {
        status = "PAID";
    } else if (bill.status === "DISPUTED") {
        status = "DISPUTED";
    } else {
        status = "ISSUED";
    }

    await connection.execute(
        `UPDATE bills
         SET status = ?,
             fully_paid_at = CASE
                 WHEN ? = 'PAID'
                 THEN COALESCE(fully_paid_at, CURRENT_TIMESTAMP)
                 ELSE fully_paid_at
             END
         WHERE bill_id = ?`,
        [status, status, billId]
    );

    return {
        total_amount: money(total),
        paid_amount: money(paid),
        balance: money(Math.max(0, balance)),
        status
    };
}

async function getBillDetail(billId) {
    const [rows] = await pool.execute(
        `SELECT
            b.bill_id,
            b.order_id,
            b.original_issued_at,
            b.fully_paid_at,
            b.status,

            o.project_id,
            o.service_address,

            pr.client_id,

            c.first_name,
            c.last_name,
            c.email,

            (
                SELECT revision_id
                FROM bill_revisions
                WHERE bill_id = b.bill_id
                ORDER BY version_no DESC
                LIMIT 1
            ) AS current_revision_id,

            (
                SELECT version_no
                FROM bill_revisions
                WHERE bill_id = b.bill_id
                ORDER BY version_no DESC
                LIMIT 1
            ) AS current_version,

            COALESCE((
                SELECT total_amount
                FROM bill_revisions
                WHERE bill_id = b.bill_id
                ORDER BY version_no DESC
                LIMIT 1
            ), 0) AS total_amount,

            COALESCE((
                SELECT SUM(amount)
                FROM payments
                WHERE bill_id = b.bill_id
                  AND transaction_status = 'SUCCEEDED'
            ), 0) AS paid_amount

         FROM bills b
         JOIN installation_orders o
           ON o.order_id = b.order_id
         JOIN project_requests pr
           ON pr.project_id = o.project_id
         JOIN clients c
           ON c.client_id = pr.client_id
         WHERE b.bill_id = ?`,
        [billId]
    );

    if (rows.length === 0) {
        return null;
    }

    const bill = rows[0];

    const [lines] = await pool.execute(
        `SELECT *
         FROM bill_lines
         WHERE revision_id = ?
         ORDER BY bill_line_id`,
        [bill.current_revision_id]
    );

    const [revisions] = await pool.execute(
        `SELECT revision_id, version_no, issued_at,
                total_amount, revision_reason
         FROM bill_revisions
         WHERE bill_id = ?
         ORDER BY version_no DESC`,
        [billId]
    );

    const [events] = await pool.execute(
        `SELECT *
         FROM bill_events
         WHERE bill_id = ?
         ORDER BY created_at`,
        [billId]
    );

    const [payments] = await pool.execute(
        `SELECT payment_id, amount, paid_at,
                transaction_status, method_id
         FROM payments
         WHERE bill_id = ?
         ORDER BY payment_id DESC`,
        [billId]
    );

    const total = toCents(bill.total_amount);
    const paid = toCents(bill.paid_amount);

    return {
        ...bill,
        balance: money(Math.max(0, total - paid)),
        lines,
        revisions,
        events,
        payments
    };
}

// --------------------------------------------------
// CUSTOMER: LIST BILLS
// --------------------------------------------------

router.get("/billing/my-bills", requireCustomer, async (req, res) => {
    try {
        const [rows] = await pool.execute(
            `SELECT
                b.bill_id,
                b.order_id,
                b.original_issued_at,
                b.fully_paid_at,
                b.status,
                o.project_id,

                (
                    SELECT total_amount
                    FROM bill_revisions
                    WHERE bill_id = b.bill_id
                    ORDER BY version_no DESC
                    LIMIT 1
                ) AS total_amount,

                COALESCE((
                    SELECT SUM(amount)
                    FROM payments
                    WHERE bill_id = b.bill_id
                      AND transaction_status = 'SUCCEEDED'
                ), 0) AS paid_amount

             FROM bills b
             JOIN installation_orders o
               ON o.order_id = b.order_id
             JOIN project_requests pr
               ON pr.project_id = o.project_id
             WHERE pr.client_id = ?
             ORDER BY b.original_issued_at DESC`,
            [req.session.clientId]
        );

        const bills = rows.map(bill => {
            const total = toCents(bill.total_amount);
            const paid = toCents(bill.paid_amount);

            return {
                ...bill,
                balance: money(Math.max(0, total - paid))
            };
        });

        res.json({ bills });

    } catch (error) {
        console.error("Customer bill listing error:", error);

        res.status(500).json({
            message: "Unable to retrieve bills."
        });
    }
});

// --------------------------------------------------
// CUSTOMER: BILL DETAILS
// --------------------------------------------------

router.get(
    "/billing/my-bills/:billId",
    requireCustomer,
    async (req, res) => {
        try {
            const billId = validId(req.params.billId);

            if (!billId) {
                return res.status(400).json({
                    message: "Invalid bill ID."
                });
            }

            const [ownership] = await pool.execute(
                `SELECT b.bill_id
                 FROM bills b
                 JOIN installation_orders o
                   ON o.order_id = b.order_id
                 JOIN project_requests pr
                   ON pr.project_id = o.project_id
                 WHERE b.bill_id = ?
                   AND pr.client_id = ?`,
                [billId, req.session.clientId]
            );

            if (ownership.length === 0) {
                return res.status(404).json({
                    message: "Bill not found."
                });
            }

            const bill = await getBillDetail(billId);

            res.json({ bill });

        } catch (error) {
            console.error("Customer bill details error:", error);

            res.status(500).json({
                message: "Unable to retrieve bill details."
            });
        }
    }
);

// --------------------------------------------------
// CUSTOMER: REGISTER SIMULATED PAYMENT METHOD
// --------------------------------------------------

router.get(
    "/billing/payment-methods",
    requireCustomer,
    async (req, res) => {
        try {
            const [methods] = await pool.execute(
                `SELECT method_id, card_brand, last_four,
                        expiry_month, expiry_year
                 FROM payment_methods
                 WHERE client_id = ?
                 ORDER BY method_id DESC`,
                [req.session.clientId]
            );

            res.json({ payment_methods: methods });

        } catch (error) {
            console.error("Payment method listing error:", error);

            res.status(500).json({
                message: "Unable to retrieve payment methods."
            });
        }
    }
);

router.post(
    "/billing/payment-methods",
    requireCustomer,
    async (req, res) => {
        try {
            const {
                card_brand,
                last_four,
                expiry_month,
                expiry_year
            } = req.body || {};

            if (
                typeof last_four !== "string" ||
                !/^\d{4}$/.test(last_four)
            ) {
                return res.status(400).json({
                    message: "Enter the last four digits only."
                });
            }

            if (
                expiry_month != null &&
                (!Number.isInteger(Number(expiry_month)) ||
                    Number(expiry_month) < 1 ||
                    Number(expiry_month) > 12)
            ) {
                return res.status(400).json({
                    message: "Invalid expiry month."
                });
            }

            if (
                expiry_year != null &&
                (!Number.isInteger(Number(expiry_year)) ||
                    Number(expiry_year) < 2000 ||
                    Number(expiry_year) > 9999)
            ) {
                return res.status(400).json({
                    message: "Invalid expiry year."
                });
            }

            const token = "DEMO-" + crypto.randomUUID();

            const [result] = await pool.execute(
                `INSERT INTO payment_methods
                 (client_id, payment_token, card_brand,
                  last_four, expiry_month, expiry_year)
                 VALUES (?, ?, ?, ?, ?, ?)`,
                [
                    req.session.clientId,
                    token,
                    card_brand || "DEMO",
                    last_four,
                    expiry_month || null,
                    expiry_year || null
                ]
            );

            res.status(201).json({
                message: "Simulated payment method added.",
                method_id: result.insertId
            });

        } catch (error) {
            console.error("Payment method creation error:", error);

            res.status(500).json({
                message: "Unable to add payment method."
            });
        }
    }
);

// --------------------------------------------------
// CUSTOMER: MAKE SIMULATED PAYMENT
// --------------------------------------------------

router.post(
    "/billing/my-bills/:billId/payments",
    requireCustomer,
    async (req, res) => {
        let connection;
        let started = false;

        try {
            const billId = validId(req.params.billId);
            const methodId = validId(req.body.method_id);
            const amountCents = toCents(req.body.amount);

            if (
                !billId ||
                !methodId ||
                amountCents === null ||
                amountCents <= 0
            ) {
                return res.status(400).json({
                    message: "Valid bill, payment method and amount are required."
                });
            }

            connection = await pool.getConnection();
            await connection.beginTransaction();
            started = true;

            const [ownership] = await connection.execute(
                `SELECT b.bill_id
                 FROM bills b
                 JOIN installation_orders o
                   ON o.order_id = b.order_id
                 JOIN project_requests pr
                   ON pr.project_id = o.project_id
                 WHERE b.bill_id = ?
                   AND pr.client_id = ?
                 FOR UPDATE`,
                [billId, req.session.clientId]
            );

            if (ownership.length === 0) {
                await connection.rollback();
                started = false;

                return res.status(404).json({
                    message: "Bill not found."
                });
            }

            const [methods] = await connection.execute(
                `SELECT method_id
                 FROM payment_methods
                 WHERE method_id = ?
                   AND client_id = ?`,
                [methodId, req.session.clientId]
            );

            if (methods.length === 0) {
                await connection.rollback();
                started = false;

                return res.status(400).json({
                    message: "Invalid payment method."
                });
            }

            const snapshot = await getBillSnapshot(
                connection,
                billId
            );

            if (!snapshot) {
                await connection.rollback();
                started = false;

                return res.status(404).json({
                    message: "Bill not found."
                });
            }

            const balanceCents =
                toCents(snapshot.total_amount) -
                toCents(snapshot.paid_amount);

            if (balanceCents <= 0) {
                await connection.rollback();
                started = false;

                return res.status(400).json({
                    message: "This bill has already been fully paid."
                });
            }

            if (amountCents > balanceCents) {
                await connection.rollback();
                started = false;

                return res.status(400).json({
                    message: "Payment exceeds the outstanding balance.",
                    outstanding_balance: money(balanceCents)
                });
            }

            const transactionReference =
                "SIM-" + crypto.randomUUID();

            const [result] = await connection.execute(
                `INSERT INTO payments
                 (bill_id, client_id, method_id, amount,
                  paid_at, transaction_status, transaction_reference)
                 VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP, 'SUCCEEDED', ?)`,
                [
                    billId,
                    req.session.clientId,
                    methodId,
                    money(amountCents),
                    transactionReference
                ]
            );

            const updated = await refreshBillStatus(
                connection,
                billId
            );

            await connection.commit();
            started = false;

            res.status(201).json({
                message: "Simulated payment recorded successfully. No real card charge was processed.",
                payment_id: result.insertId,
                transaction_reference: transactionReference,
                payment: updated
            });

        } catch (error) {
            if (connection && started) {
                await connection.rollback();
            }

            console.error("Payment processing error:", error);

            res.status(500).json({
                message: "Unable to process payment."
            });

        } finally {
            if (connection) {
                connection.release();
            }
        }
    }
);

// --------------------------------------------------
// CUSTOMER: DISPUTE A BILL
// --------------------------------------------------

router.post(
    "/billing/my-bills/:billId/disputes",
    requireCustomer,
    async (req, res) => {
        let connection;
        let started = false;

        try {
            const billId = validId(req.params.billId);
            const message = req.body.message;

            if (
                !billId ||
                typeof message !== "string" ||
                !message.trim()
            ) {
                return res.status(400).json({
                    message: "A valid bill ID and dispute explanation are required."
                });
            }

            connection = await pool.getConnection();
            await connection.beginTransaction();
            started = true;

            const [bills] = await connection.execute(
                `SELECT b.bill_id, b.status
                 FROM bills b
                 JOIN installation_orders o
                   ON o.order_id = b.order_id
                 JOIN project_requests pr
                   ON pr.project_id = o.project_id
                 WHERE b.bill_id = ?
                   AND pr.client_id = ?
                 FOR UPDATE`,
                [billId, req.session.clientId]
            );

            if (bills.length === 0) {
                await connection.rollback();
                started = false;

                return res.status(404).json({
                    message: "Bill not found."
                });
            }

            const [revisions] = await connection.execute(
                `SELECT revision_id
                 FROM bill_revisions
                 WHERE bill_id = ?
                 ORDER BY version_no DESC
                 LIMIT 1`,
                [billId]
            );

            if (bills[0].status === "DISPUTED") {
                await connection.rollback();
                started = false;

                return res.status(409).json({
                    message: "This bill is already under dispute."
                });
            }

            await connection.execute(
                `INSERT INTO bill_events
                 (bill_id, revision_id, sender_role,
                  event_type, message)
                 VALUES (?, ?, 'CLIENT', 'DISPUTE', ?)`,
                [
                    billId,
                    revisions[0].revision_id,
                    message.trim()
                ]
            );

            await connection.execute(
                `UPDATE bills
                 SET status = 'DISPUTED'
                 WHERE bill_id = ?`,
                [billId]
            );

            await connection.commit();
            started = false;

            res.status(201).json({
                message: "Bill dispute submitted successfully."
            });

        } catch (error) {
            if (connection && started) {
                await connection.rollback();
            }

            console.error("Bill dispute error:", error);

            res.status(500).json({
                message: "Unable to submit dispute."
            });

        } finally {
            if (connection) {
                connection.release();
            }
        }
    }
);

// --------------------------------------------------
// ANNA: COMPLETED ORDERS READY FOR BILLING
// --------------------------------------------------

router.get(
    "/admin/billing/orders/ready",
    async (req, res) => {
        try {
            const [orders] = await pool.execute(
                `SELECT
                    o.order_id,
                    o.project_id,
                    o.agreed_price,
                    o.completed_at,
                    o.service_address,
                    pr.client_id,
                    c.first_name,
                    c.last_name,
                    c.email

                 FROM installation_orders o
                 JOIN project_requests pr
                   ON pr.project_id = o.project_id
                 JOIN clients c
                   ON c.client_id = pr.client_id
                 LEFT JOIN bills b
                   ON b.order_id = o.order_id

                 WHERE o.status = 'COMPLETED'
                   AND b.bill_id IS NULL
                 ORDER BY o.completed_at`,
                []
            );

            res.json({ orders });

        } catch (error) {
            console.error("Ready orders error:", error);

            res.status(500).json({
                message: "Unable to retrieve completed orders."
            });
        }
    }
);

// --------------------------------------------------
// ANNA: CREATE ORIGINAL BILL
// --------------------------------------------------

router.post(
    "/admin/billing/orders/:orderId/bills",
    async (req, res) => {
        let connection;
        let started = false;

        try {
            const orderId = validId(req.params.orderId);
            const validated = validateLines(req.body.lines);

            if (!orderId || validated.error) {
                return res.status(400).json({
                    message: validated.error || "Invalid order ID."
                });
            }

            connection = await pool.getConnection();
            await connection.beginTransaction();
            started = true;

            const [orders] = await connection.execute(
                `SELECT order_id
                 FROM installation_orders
                 WHERE order_id = ?
                   AND status = 'COMPLETED'
                 FOR UPDATE`,
                [orderId]
            );

            if (orders.length === 0) {
                await connection.rollback();
                started = false;

                return res.status(400).json({
                    message: "Only completed orders can be billed."
                });
            }

            const [existing] = await connection.execute(
                `SELECT bill_id
                 FROM bills
                 WHERE order_id = ?`,
                [orderId]
            );

            if (existing.length > 0) {
                await connection.rollback();
                started = false;

                return res.status(409).json({
                    message: "A bill already exists for this order."
                });
            }

            const [billResult] = await connection.execute(
                `INSERT INTO bills (order_id)
                 VALUES (?)`,
                [orderId]
            );

            const billId = billResult.insertId;

            const [revisionResult] = await connection.execute(
                `INSERT INTO bill_revisions
                 (bill_id, version_no, total_amount, revision_reason)
                 VALUES (?, 1, ?, 'Original bill')`,
                [
                    billId,
                    money(validated.totalCents)
                ]
            );

            await insertBillLines(
                connection,
                revisionResult.insertId,
                validated.lines
            );

            await refreshBillStatus(connection, billId);

            await connection.commit();
            started = false;

            res.status(201).json({
                message: "Bill created successfully.",
                bill_id: billId,
                total_amount: money(validated.totalCents)
            });

        } catch (error) {
            if (connection && started) {
                await connection.rollback();
            }

            console.error("Bill creation error:", error);

            if (error.code === "ER_DUP_ENTRY") {
                return res.status(409).json({
                    message: "A bill already exists for this order."
                });
            }

            res.status(500).json({
                message: "Unable to create bill."
            });

        } finally {
            if (connection) {
                connection.release();
            }
        }
    }
);

// --------------------------------------------------
// ANNA: LIST ALL BILLS
// --------------------------------------------------

router.get("/admin/billing/bills", async (req, res) => {
    try {
        const [rows] = await pool.execute(
            `SELECT
                b.bill_id,
                b.order_id,
                b.status,
                b.original_issued_at,
                b.fully_paid_at,
                o.project_id,
                c.first_name,
                c.last_name,
                c.email,

                (
                    SELECT total_amount
                    FROM bill_revisions
                    WHERE bill_id = b.bill_id
                    ORDER BY version_no DESC
                    LIMIT 1
                ) AS total_amount,

                COALESCE((
                    SELECT SUM(amount)
                    FROM payments
                    WHERE bill_id = b.bill_id
                      AND transaction_status = 'SUCCEEDED'
                ), 0) AS paid_amount

             FROM bills b
             JOIN installation_orders o
               ON o.order_id = b.order_id
             JOIN project_requests pr
               ON pr.project_id = o.project_id
             JOIN clients c
               ON c.client_id = pr.client_id
             ORDER BY b.original_issued_at DESC`,
            []
        );

        const bills = rows.map(bill => {
            const total = toCents(bill.total_amount);
            const paid = toCents(bill.paid_amount);

            return {
                ...bill,
                balance: money(Math.max(0, total - paid))
            };
        });

        res.json({ bills });

    } catch (error) {
        console.error("Staff bill listing error:", error);

        res.status(500).json({
            message: "Unable to retrieve bills."
        });
    }
});

// --------------------------------------------------
// ANNA: BILL DETAILS
// --------------------------------------------------

router.get(
    "/admin/billing/bills/:billId",
    async (req, res) => {
        try {
            const billId = validId(req.params.billId);

            if (!billId) {
                return res.status(400).json({
                    message: "Invalid bill ID."
                });
            }

            const bill = await getBillDetail(billId);

            if (!bill) {
                return res.status(404).json({
                    message: "Bill not found."
                });
            }

            res.json({ bill });

        } catch (error) {
            console.error("Staff bill details error:", error);

            res.status(500).json({
                message: "Unable to retrieve bill details."
            });
        }
    }
);

// --------------------------------------------------
// ANNA: RESPOND TO DISPUTES / EXPLAIN / RESOLVE
// --------------------------------------------------

router.post(
    "/admin/billing/bills/:billId/events",
    async (req, res) => {
        let connection;
        let started = false;

        try {
            const billId = validId(req.params.billId);
            const { event_type, message } = req.body || {};

            const allowedEvents = [
                "EXPLANATION",
                "RESPONSE",
                "RESOLUTION"
            ];

            if (
                !billId ||
                !allowedEvents.includes(event_type) ||
                typeof message !== "string" ||
                !message.trim()
            ) {
                return res.status(400).json({
                    message: "Valid event type and message are required."
                });
            }

            connection = await pool.getConnection();
            await connection.beginTransaction();
            started = true;

            const [bills] = await connection.execute(
                `SELECT bill_id
                 FROM bills
                 WHERE bill_id = ?
                 FOR UPDATE`,
                [billId]
            );

            if (bills.length === 0) {
                await connection.rollback();
                started = false;

                return res.status(404).json({
                    message: "Bill not found."
                });
            }

            const [revisions] = await connection.execute(
                `SELECT revision_id
                 FROM bill_revisions
                 WHERE bill_id = ?
                 ORDER BY version_no DESC
                 LIMIT 1`,
                [billId]
            );

            await connection.execute(
                `INSERT INTO bill_events
                 (bill_id, revision_id, sender_role,
                  event_type, message)
                 VALUES (?, ?, 'ANNA', ?, ?)`,
                [
                    billId,
                    revisions[0].revision_id,
                    event_type,
                    message.trim()
                ]
            );

            if (event_type === "RESOLUTION") {
                await connection.execute(
                    `UPDATE bills
                     SET status = 'ISSUED'
                     WHERE bill_id = ?`,
                    [billId]
                );

                await refreshBillStatus(connection, billId);
            }

            await connection.commit();
            started = false;

            res.status(201).json({
                message: "Bill event recorded successfully."
            });

        } catch (error) {
            if (connection && started) {
                await connection.rollback();
            }

            console.error("Bill event error:", error);

            res.status(500).json({
                message: "Unable to record bill event."
            });

        } finally {
            if (connection) {
                connection.release();
            }
        }
    }
);

// --------------------------------------------------
// ANNA: CREATE BILL REVISION / ADJUSTMENT
// --------------------------------------------------

router.post(
    "/admin/billing/bills/:billId/revisions",
    async (req, res) => {
        let connection;
        let started = false;

        try {
            const billId = validId(req.params.billId);
            const { reason } = req.body || {};
            const validated = validateLines(req.body.lines);

            if (!billId || validated.error) {
                return res.status(400).json({
                    message: validated.error || "Invalid bill ID."
                });
            }

            if (
                typeof reason !== "string" ||
                !reason.trim()
            ) {
                return res.status(400).json({
                    message: "An adjustment reason is required."
                });
            }

            connection = await pool.getConnection();
            await connection.beginTransaction();
            started = true;

            const [bills] = await connection.execute(
                `SELECT bill_id
                 FROM bills
                 WHERE bill_id = ?
                 FOR UPDATE`,
                [billId]
            );

            if (bills.length === 0) {
                await connection.rollback();
                started = false;

                return res.status(404).json({
                    message: "Bill not found."
                });
            }

            const [versions] = await connection.execute(
                `SELECT COALESCE(MAX(version_no), 0) AS latest_version
                 FROM bill_revisions
                 WHERE bill_id = ?`,
                [billId]
            );

            const nextVersion =
                Number(versions[0].latest_version) + 1;

            const [revision] = await connection.execute(
                `INSERT INTO bill_revisions
                 (bill_id, version_no, total_amount, revision_reason)
                 VALUES (?, ?, ?, ?)`,
                [
                    billId,
                    nextVersion,
                    money(validated.totalCents),
                    reason.trim()
                ]
            );

            await insertBillLines(
                connection,
                revision.insertId,
                validated.lines
            );

            await connection.execute(
                `INSERT INTO bill_events
                 (bill_id, revision_id, sender_role,
                  event_type, message)
                 VALUES (?, ?, 'ANNA', 'ADJUSTMENT', ?)`,
                [
                    billId,
                    revision.insertId,
                    reason.trim()
                ]
            );

            const updated = await refreshBillStatus(
                connection,
                billId
            );

            await connection.commit();
            started = false;

            res.status(201).json({
                message: "Bill revision created successfully.",
                version_no: nextVersion,
                revision_id: revision.insertId,
                total_amount: money(validated.totalCents),
                balance: updated.balance,
                status: updated.status
            });

        } catch (error) {
            if (connection && started) {
                await connection.rollback();
            }

            console.error("Bill revision error:", error);

            res.status(500).json({
                message: "Unable to create bill revision."
            });

        } finally {
            if (connection) {
                connection.release();
            }
        }
    }
);

// --------------------------------------------------
// ANNA: FULL PAYMENT REFUND
// --------------------------------------------------

router.post(
    "/admin/billing/payments/:paymentId/refund",
    async (req, res) => {
        let connection;
        let started = false;

        try {
            const paymentId = validId(req.params.paymentId);

            if (!paymentId) {
                return res.status(400).json({
                    message: "Invalid payment ID."
                });
            }

            connection = await pool.getConnection();
            await connection.beginTransaction();
            started = true;

            const [payments] = await connection.execute(
                `SELECT payment_id, bill_id, amount,
                        transaction_status
                 FROM payments
                 WHERE payment_id = ?
                 FOR UPDATE`,
                [paymentId]
            );

            if (payments.length === 0) {
                await connection.rollback();
                started = false;

                return res.status(404).json({
                    message: "Payment not found."
                });
            }

            const payment = payments[0];

            if (payment.transaction_status !== "SUCCEEDED") {
                await connection.rollback();
                started = false;

                return res.status(400).json({
                    message: "Only successful payments can be refunded."
                });
            }

            await connection.execute(
                `UPDATE payments
                 SET transaction_status = 'REFUNDED'
                 WHERE payment_id = ?`,
                [paymentId]
            );

            const [revisions] = await connection.execute(
                `SELECT revision_id
                 FROM bill_revisions
                 WHERE bill_id = ?
                 ORDER BY version_no DESC
                 LIMIT 1`,
                [payment.bill_id]
            );

            await connection.execute(
                `INSERT INTO bill_events
                 (bill_id, revision_id, sender_role,
                  event_type, message)
                 VALUES (?, ?, 'ANNA', 'ADJUSTMENT', ?)`,
                [
                    payment.bill_id,
                    revisions[0].revision_id,
                    `Full refund recorded for payment #${paymentId}, amount $${payment.amount}.`
                ]
            );

            const updated = await refreshBillStatus(
                connection,
                payment.bill_id
            );

            await connection.commit();
            started = false;

            res.json({
                message: "Full simulated refund recorded successfully.",
                payment_id: paymentId,
                refunded_amount: payment.amount,
                bill: updated
            });

        } catch (error) {
            if (connection && started) {
                await connection.rollback();
            }

            console.error("Payment refund error:", error);

            res.status(500).json({
                message: "Unable to refund payment."
            });

        } finally {
            if (connection) {
                connection.release();
            }
        }
    }
);

module.exports = router;
