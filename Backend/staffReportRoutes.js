
const express = require("express");
const pool = require("./db");
const router = express.Router();

// --------------------------------------------------
// STAFF AUTHENTICATION
// --------------------------------------------------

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
// REPORT 1: BEST CUSTOMERS
// --------------------------------------------------

router.get("/admin/reports/best-customers", async (req, res) => {
    try {
        const [customers] = await pool.execute(`
            SELECT
                c.client_id,
                CONCAT(c.first_name, ' ', c.last_name) AS client_name,
                COUNT(DISTINCT o.order_id) AS completed_projects,
                SUM(p.amount) AS total_amount_paid
            FROM clients c
            JOIN project_requests pr
                ON pr.client_id = c.client_id
            JOIN installation_orders o
                ON o.project_id = pr.project_id
                AND o.status = 'COMPLETED'
            JOIN bills b
                ON b.order_id = o.order_id
                AND b.status = 'PAID'
            JOIN payments p
                ON p.bill_id = b.bill_id
                AND p.client_id = c.client_id
                AND p.transaction_status = 'SUCCEEDED'
            GROUP BY
                c.client_id,
                c.first_name,
                c.last_name
            ORDER BY
                total_amount_paid DESC,
                completed_projects DESC,
                client_name ASC
        `);

        res.json({ customers });
    } catch (error) {
        console.error("Best customers report:", error);
        res.status(500).json({
            message: "Unable to retrieve best customers."
        });
    }
});

// --------------------------------------------------
// REPORT 2: WINDOW SHOPPERS
// --------------------------------------------------

router.get("/admin/reports/window-shoppers", async (req, res) => {
    try {
        const [customers] = await pool.execute(`
            SELECT
                c.client_id,
                CONCAT(c.first_name, ' ', c.last_name) AS client_name,
                c.email,
                COUNT(DISTINCT pr.project_id) AS request_count
            FROM clients c
            JOIN project_requests pr
                ON pr.client_id = c.client_id
            WHERE pr.submitted_at IS NOT NULL
            GROUP BY
                c.client_id,
                c.first_name,
                c.last_name,
                c.email
            HAVING COUNT(DISTINCT pr.project_id) >= 3
                AND NOT EXISTS (
                    SELECT 1
                    FROM project_requests pr2
                    JOIN quotes q
                        ON q.project_id = pr2.project_id
                    WHERE pr2.client_id = c.client_id
                      AND q.status = 'ACCEPTED'
                )
            ORDER BY request_count DESC
        `);

        res.json({ customers });
    } catch (error) {
        console.error("Window shoppers report:", error);
        res.status(500).json({
            message: "Unable to retrieve window shoppers."
        });
    }
});

// --------------------------------------------------
// REPORT 3: THIS MONTH'S FLOORING SALES
// User supplies month and year
// --------------------------------------------------

router.get("/admin/reports/monthly-sales", async (req, res) => {
    try {
        const month = Number(req.query.month);
        const year = Number(req.query.year);

        if (
            !Number.isInteger(month) ||
            month < 1 ||
            month > 12 ||
            !Number.isInteger(year) ||
            year < 2000 ||
            year > 9999
        ) {
            return res.status(400).json({
                message: "Valid month and year are required."
            });
        }

        // Retrieve accepted quotations for the selected month and year.
        // Use YEAR/MONTH directly so no date string is constructed.

        const [sales] = await pool.execute(
            `
            SELECT
                q.quote_id,
                c.client_id,
                CONCAT(c.first_name, ' ', c.last_name) AS client_name,
                pr.project_id,
                pr.service_address,
                q.accepted_at,
                q.total_price AS quoted_amount,
                o.scheduled_start,
                o.scheduled_end

            FROM quotes q

            JOIN project_requests pr
                ON pr.project_id = q.project_id

            JOIN clients c
                ON c.client_id = pr.client_id

            LEFT JOIN installation_orders o
                ON o.accepted_quote_id = q.quote_id

            WHERE q.status = 'ACCEPTED'
              AND YEAR(q.accepted_at) = ?
              AND MONTH(q.accepted_at) = ?

            ORDER BY q.accepted_at DESC
            `,
            [year, month]
        );

        res.json({
            month,
            year,
            sales
        });

    } catch (error) {
        console.error("Monthly sales report:", error);

        res.status(500).json({
            message: "Unable to retrieve monthly sales."
        });
    }
});

// --------------------------------------------------
// REPORT 4: REGISTERED BUT INACTIVE CLIENTS
// --------------------------------------------------

router.get("/admin/reports/inactive-clients", async (req, res) => {
    try {
        const [customers] = await pool.execute(`
            SELECT
                c.client_id,
                CONCAT(c.first_name, ' ', c.last_name) AS client_name,
                c.email,
                c.phone,
                c.registered_at
            FROM clients c
            WHERE NOT EXISTS (
                SELECT 1
                FROM project_requests pr
                WHERE pr.client_id = c.client_id
                  AND pr.submitted_at IS NOT NULL
            )
            ORDER BY c.registered_at DESC
        `);

        res.json({ customers });
    } catch (error) {
        console.error("Inactive clients report:", error);
        res.status(500).json({
            message: "Unable to retrieve inactive clients."
        });
    }
});

// --------------------------------------------------
// REPORT 5: LARGEST FLOORING PROJECT
// --------------------------------------------------

router.get("/admin/reports/largest-projects", async (req, res) => {
    try {
        const [projects] = await pool.execute(`
            WITH project_totals AS (
                SELECT
                    o.order_id,
                    o.project_id,
                    o.completed_at,
                    o.agreed_price,
                    SUM(COALESCE(iu.installed_area_sqft, 0))
                        AS total_installed_sqft
                FROM installation_orders o
                JOIN installation_usage iu
                    ON iu.order_id = o.order_id
                WHERE o.status = 'COMPLETED'
                GROUP BY
                    o.order_id,
                    o.project_id,
                    o.completed_at,
                    o.agreed_price
            )
            SELECT
                pt.order_id,
                pt.project_id,
                CONCAT(c.first_name, ' ', c.last_name) AS client_name,
                pr.service_address,
                pt.total_installed_sqft,
                pt.completed_at,
                pt.agreed_price AS total_project_price
            FROM project_totals pt
            JOIN project_requests pr
                ON pr.project_id = pt.project_id
            JOIN clients c
                ON c.client_id = pr.client_id
            WHERE pt.total_installed_sqft = (
                SELECT MAX(total_installed_sqft)
                FROM project_totals
            )
            ORDER BY pt.project_id
        `);

        res.json({ projects });
    } catch (error) {
        console.error("Largest projects report:", error);
        res.status(500).json({
            message: "Unable to retrieve largest projects."
        });
    }
});

// --------------------------------------------------
// REPORT 6: MOST POPULAR FLOORING MATERIALS
// --------------------------------------------------

router.get("/admin/reports/popular-materials", async (req, res) => {
    try {
        const [materials] = await pool.execute(`
            SELECT
                fp.product_id,
                fp.product_name,
                fp.category,
                fp.brand,
                COALESCE(u.total_installed_sqft, 0)
                    AS total_installed_sqft
            FROM flooring_products fp
            LEFT JOIN (
                SELECT
                    iu.product_id,
                    SUM(COALESCE(iu.installed_area_sqft, 0))
                        AS total_installed_sqft
                FROM installation_usage iu
                JOIN installation_orders o
                    ON o.order_id = iu.order_id
                WHERE o.status = 'COMPLETED'
                GROUP BY iu.product_id
            ) u
                ON u.product_id = fp.product_id
            ORDER BY
                total_installed_sqft DESC,
                fp.product_name ASC
        `);

        res.json({ materials });
    } catch (error) {
        console.error("Popular materials report:", error);
        res.status(500).json({
            message: "Unable to retrieve popular materials."
        });
    }
});

// --------------------------------------------------
// REPORT 7: MATERIAL COST ANALYSIS
// --------------------------------------------------

router.get("/admin/reports/material-cost-analysis", async (req, res) => {
    try {
        const [projects] = await pool.execute(`
            SELECT
                o.order_id,
                pr.project_id,
                CONCAT(c.first_name, ' ', c.last_name) AS client_name,
                fp.product_name,
                iu.quantity_unit,
                SUM(iu.estimated_quantity) AS estimated_quantity,
                SUM(iu.actual_quantity) AS actual_quantity,
                ROUND(
                    (
                        SUM(iu.actual_quantity) -
                        SUM(iu.estimated_quantity)
                    ) / SUM(iu.estimated_quantity) * 100,
                    2
                ) AS percentage_difference,
                ROUND(
                    SUM(
                        (iu.actual_quantity - iu.estimated_quantity)
                        * iu.estimated_unit_cost
                    ),
                    2
                ) AS additional_material_cost
            FROM installation_usage iu
            JOIN installation_orders o
                ON o.order_id = iu.order_id
            JOIN project_requests pr
                ON pr.project_id = o.project_id
            JOIN clients c
                ON c.client_id = pr.client_id
            JOIN flooring_products fp
                ON fp.product_id = iu.product_id
            WHERE o.status = 'COMPLETED'
              AND iu.actual_quantity IS NOT NULL
            GROUP BY
                o.order_id,
                pr.project_id,
                c.client_id,
                c.first_name,
                c.last_name,
                fp.product_id,
                fp.product_name,
                iu.quantity_unit
            HAVING SUM(iu.actual_quantity) >=
                   SUM(iu.estimated_quantity) * 1.10
            ORDER BY percentage_difference DESC
        `);

        res.json({ projects });
    } catch (error) {
        console.error("Material cost report:", error);
        res.status(500).json({
            message: "Unable to retrieve material cost analysis."
        });
    }
});

// --------------------------------------------------
// REPORT 8: OVERDUE BILLS
// More than 7 days outstanding
// --------------------------------------------------

router.get("/admin/reports/overdue-bills", async (req, res) => {
    try {
        const [bills] = await pool.execute(`
            WITH latest_revisions AS (
                SELECT
                    br.bill_id,
                    br.total_amount
                FROM bill_revisions br
                JOIN (
                    SELECT
                        bill_id,
                        MAX(version_no) AS max_version
                    FROM bill_revisions
                    GROUP BY bill_id
                ) latest
                    ON latest.bill_id = br.bill_id
                   AND latest.max_version = br.version_no
            ),
            successful_payments AS (
                SELECT
                    bill_id,
                    SUM(amount) AS paid_amount
                FROM payments
                WHERE transaction_status = 'SUCCEEDED'
                GROUP BY bill_id
            )
            SELECT
                b.bill_id,
                o.order_id,
                o.project_id,
                CONCAT(c.first_name, ' ', c.last_name) AS client_name,
                c.email,
                b.original_issued_at AS bill_date,
                ROUND(
                    GREATEST(
                        0,
                        COALESCE(lr.total_amount, 0) -
                        COALESCE(sp.paid_amount, 0)
                    ),
                    2
                ) AS amount_due,
                TIMESTAMPDIFF(
                    DAY,
                    b.original_issued_at,
                    CURRENT_TIMESTAMP
                ) AS days_outstanding
            FROM bills b
            JOIN installation_orders o
                ON o.order_id = b.order_id
            JOIN project_requests pr
                ON pr.project_id = o.project_id
            JOIN clients c
                ON c.client_id = pr.client_id
            LEFT JOIN latest_revisions lr
                ON lr.bill_id = b.bill_id
            LEFT JOIN successful_payments sp
                ON sp.bill_id = b.bill_id
            WHERE b.original_issued_at <
                  DATE_SUB(CURRENT_TIMESTAMP, INTERVAL 7 DAY)
              AND COALESCE(lr.total_amount, 0) -
                  COALESCE(sp.paid_amount, 0) > 0
            ORDER BY b.original_issued_at ASC
        `);

        res.json({ bills });
    } catch (error) {
        console.error("Overdue bills report:", error);
        res.status(500).json({
            message: "Unable to retrieve overdue bills."
        });
    }
});

// --------------------------------------------------
// REPORT 9: PROBLEM CUSTOMERS
// At least 2 overdue bills.
// Never paid an overdue bill within 7 days
// after it became overdue.
// --------------------------------------------------

router.get("/admin/reports/problem-customers", async (req, res) => {
    try {
        const [customers] = await pool.execute(`
            SELECT
                c.client_id,
                CONCAT(c.first_name, ' ', c.last_name) AS client_name,
                c.email,
                SUM(
                    CASE
                        WHEN b.original_issued_at <
                             DATE_SUB(CURRENT_TIMESTAMP, INTERVAL 7 DAY)
                         AND (
                             b.fully_paid_at IS NULL
                             OR b.fully_paid_at >
                                DATE_ADD(
                                    b.original_issued_at,
                                    INTERVAL 7 DAY
                                )
                         )
                        THEN 1
                        ELSE 0
                    END
                ) AS overdue_bill_count
            FROM clients c
            JOIN project_requests pr
                ON pr.client_id = c.client_id
            JOIN installation_orders o
                ON o.project_id = pr.project_id
            JOIN bills b
                ON b.order_id = o.order_id
            GROUP BY
                c.client_id,
                c.first_name,
                c.last_name,
                c.email
            HAVING overdue_bill_count >= 2
               AND SUM(
                    CASE
                        WHEN b.fully_paid_at >
                             DATE_ADD(
                                 b.original_issued_at,
                                 INTERVAL 7 DAY
                             )
                         AND b.fully_paid_at <=
                             DATE_ADD(
                                 b.original_issued_at,
                                 INTERVAL 14 DAY
                             )
                        THEN 1
                        ELSE 0
                    END
               ) = 0
            ORDER BY overdue_bill_count DESC
        `);

        res.json({ customers });
    } catch (error) {
        console.error("Problem customers report:", error);
        res.status(500).json({
            message: "Unable to retrieve problem customers."
        });
    }
});

// --------------------------------------------------
// REPORT 10: EXCELLENT CUSTOMERS
// Every bill paid within 24 hours.
// At least one bill required.
// --------------------------------------------------

router.get("/admin/reports/excellent-customers", async (req, res) => {
    try {
        const [customers] = await pool.execute(`
            WITH payment_totals AS (
                SELECT
                    bill_id,
                    SUM(amount) AS total_amount_paid
                FROM payments
                WHERE transaction_status = 'SUCCEEDED'
                GROUP BY bill_id
            )
            SELECT
                c.client_id,
                CONCAT(c.first_name, ' ', c.last_name) AS client_name,
                c.email,
                COUNT(b.bill_id) AS number_of_bills,
                ROUND(
                    SUM(COALESCE(pt.total_amount_paid, 0)),
                    2
                ) AS total_amount_paid,
                ROUND(
                    AVG(
                        TIMESTAMPDIFF(
                            SECOND,
                            b.original_issued_at,
                            b.fully_paid_at
                        ) / 3600.0
                    ),
                    2
                ) AS average_payment_hours
            FROM clients c
            JOIN project_requests pr
                ON pr.client_id = c.client_id
            JOIN installation_orders o
                ON o.project_id = pr.project_id
            JOIN bills b
                ON b.order_id = o.order_id
            LEFT JOIN payment_totals pt
                ON pt.bill_id = b.bill_id
            GROUP BY
                c.client_id,
                c.first_name,
                c.last_name,
                c.email
            HAVING COUNT(b.bill_id) >= 1
               AND SUM(
                    CASE
                        WHEN b.status = 'PAID'
                         AND b.fully_paid_at IS NOT NULL
                         AND b.fully_paid_at <=
                             DATE_ADD(
                                 b.original_issued_at,
                                 INTERVAL 24 HOUR
                             )
                        THEN 0
                        ELSE 1
                    END
               ) = 0
            ORDER BY total_amount_paid DESC
        `);

        res.json({ customers });
    } catch (error) {
        console.error("Excellent customers report:", error);
        res.status(500).json({
            message: "Unable to retrieve excellent customers."
        });
    }
});

// --------------------------------------------------
// EXPORT ROUTER
// --------------------------------------------------

module.exports = router;



