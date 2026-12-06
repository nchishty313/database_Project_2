
const express = require("express");
const pool = require("./db");
const fs = require("fs");
const path = require("path");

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
// GET ALL CUSTOMER PROJECT REQUESTS
// --------------------------------------------------

router.get("/admin/projects", async (req, res) => {
    try {
        const [projects] = await pool.execute(`
            SELECT
                p.project_id,
                p.client_id,
                p.service_address,
                p.preferred_start,
                p.preferred_end,
                p.proposed_budget,
                p.total_area_sqft,
                p.notes,
                p.status,
                p.rejection_reason,
                p.submitted_at,
                c.first_name,
                c.last_name,
                c.email,
                c.phone
            FROM project_requests p
            JOIN clients c
                ON c.client_id = p.client_id
            ORDER BY p.project_id DESC
        `);

        if (projects.length === 0) {
            return res.json([]);
        }

        const [rooms] = await pool.execute(`
            SELECT
                r.room_id,
                r.project_id,
                r.room_name,
                r.length_ft,
                r.width_ft,
                r.area_sqft,
                r.existing_floor_type,
                r.removal_required,
                r.installation_pattern,
                r.product_id,
                f.product_name,
                f.category,
                f.unit_price,
                f.pricing_unit
            FROM project_rooms r
            JOIN flooring_products f
                ON f.product_id = r.product_id
            ORDER BY r.room_id
        `);

        const [photos] = await pool.execute(`
            SELECT
                photo_id,
                project_id,
                uploaded_at
            FROM project_photos
            ORDER BY photo_id
        `);

        const roomsByProject = new Map();
        const photosByProject = new Map();

        for (const room of rooms) {
            if (!roomsByProject.has(room.project_id)) {
                roomsByProject.set(room.project_id, []);
            }

            roomsByProject.get(room.project_id).push(room);
        }

        for (const photo of photos) {
            if (!photosByProject.has(photo.project_id)) {
                photosByProject.set(photo.project_id, []);
            }

            photosByProject.get(photo.project_id).push({
                photo_id: photo.photo_id,
                uploaded_at: photo.uploaded_at,
                url: `/api/admin/photos/${photo.photo_id}`
            });
        }

        const result = projects.map(project => ({
            ...project,
            rooms: roomsByProject.get(project.project_id) || [],
            photos: photosByProject.get(project.project_id) || []
        }));

        res.json(result);

    } catch (error) {
        console.error("Staff projects error:", error);

        res.status(500).json({
            message: "Unable to retrieve project requests."
        });
    }
});


// --------------------------------------------------
// VIEW PROJECT PHOTO - STAFF ONLY
// --------------------------------------------------

router.get("/admin/photos/:photoId", async (req, res) => {
    try {
        const photoId = Number(req.params.photoId);

        if (!Number.isSafeInteger(photoId) || photoId <= 0) {
            return res.status(400).json({
                message: "Invalid photo ID."
            });
        }

        const [rows] = await pool.execute(
            `SELECT storage_path
             FROM project_photos
             WHERE photo_id = ?`,
            [photoId]
        );

        if (rows.length === 0) {
            return res.status(404).json({
                message: "Photo not found."
            });
        }

        const storedPath = rows[0].storage_path.replace(/\\/g, "/");
        const filename = path.posix.basename(storedPath);

        if (
            !storedPath.startsWith("uploads/") ||
            !filename ||
            filename === "." ||
            filename === ".."
        ) {
            return res.status(400).json({
                message: "Invalid stored photo path."
            });
        }

        const filePath = path.join(
            __dirname,
            "uploads",
            filename
        );

        if (!fs.existsSync(filePath)) {
            return res.status(404).json({
                message: "Photo file not found on this server."
            });
        }

        const extension = path.extname(filename).toLowerCase();

        const mimeTypes = {
            ".jpg": "image/jpeg",
            ".jpeg": "image/jpeg",
            ".png": "image/png",
            ".webp": "image/webp"
        };

        if (!mimeTypes[extension]) {
            return res.status(415).json({
                message: "Unsupported photo format."
            });
        }

        res.setHeader("Content-Type", mimeTypes[extension]);
        res.setHeader("X-Content-Type-Options", "nosniff");
        res.setHeader("Cache-Control", "private, no-store");

        res.sendFile(filePath);

    } catch (error) {
        console.error("Photo access error:", error);

        res.status(500).json({
            message: "Unable to retrieve photo."
        });
    }
});


// --------------------------------------------------
// REJECT CUSTOMER PROJECT
// --------------------------------------------------

router.post("/admin/projects/:projectId/reject", async (req, res) => {
    try {
        const projectId = Number(req.params.projectId);
        const reason = req.body?.reason;

        if (!Number.isSafeInteger(projectId) || projectId <= 0) {
            return res.status(400).json({
                message: "Invalid project ID."
            });
        }

        if (
            typeof reason !== "string" ||
            reason.trim().length < 5 ||
            reason.trim().length > 2000
        ) {
            return res.status(400).json({
                message: "Please provide a rejection reason (5-2000 characters)."
            });
        }

        const [result] = await pool.execute(
            `UPDATE project_requests
             SET status = 'REJECTED',
                 rejection_reason = ?
             WHERE project_id = ?
               AND status = 'SUBMITTED'`,
            [reason.trim(), projectId]
        );

        if (result.affectedRows === 0) {
            return res.status(409).json({
                message: "Project not found or no longer awaiting review."
            });
        }

        res.json({
            message: "Project rejected successfully.",
            project_id: projectId,
            status: "REJECTED"
        });

    } catch (error) {
        console.error("Reject project error:", error);

        res.status(500).json({
            message: "Unable to reject project."
        });
    }
});


// ==================================================
// INSTALLATION MANAGEMENT
// ==================================================


// --------------------------------------------------
// GET ALL INSTALLATION ORDERS
// --------------------------------------------------

router.get("/admin/installation-orders", async (req, res) => {
    try {
        const [orders] = await pool.execute(`
            SELECT
                io.order_id,
                io.project_id,
                io.accepted_quote_id,
                io.service_address,
                io.agreed_price,
                io.scheduled_start,
                io.scheduled_end,
                io.actual_start,
                io.completed_at,
                io.status,
                io.completion_notes,
                c.first_name,
                c.last_name,
                c.email,
                c.phone
            FROM installation_orders io
            JOIN project_requests p
                ON p.project_id = io.project_id
            JOIN clients c
                ON c.client_id = p.client_id
            ORDER BY io.order_id DESC
        `);

        res.json(orders);

    } catch (error) {
        console.error("Installation orders error:", error);

        res.status(500).json({
            message: "Unable to retrieve installation orders."
        });
    }
});


// --------------------------------------------------
// DATE VALIDATION
// --------------------------------------------------

function normalizeDateTime(value) {
    if (typeof value !== "string") {
        return null;
    }

    const match = value.trim().match(
        /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?$/
    );

    if (!match) {
        return null;
    }

    const [
        ,
        year,
        month,
        day,
        hour = "00",
        minute = "00",
        second = "00"
    ] = match;

    const date = new Date(Date.UTC(
        Number(year),
        Number(month) - 1,
        Number(day),
        Number(hour),
        Number(minute),
        Number(second)
    ));

    if (
        date.getUTCFullYear() !== Number(year) ||
        date.getUTCMonth() !== Number(month) - 1 ||
        date.getUTCDate() !== Number(day) ||
        date.getUTCHours() !== Number(hour) ||
        date.getUTCMinutes() !== Number(minute) ||
        date.getUTCSeconds() !== Number(second)
    ) {
        return null;
    }

    return `year-{month}-${day} hour:{minute}:${second}`;
}


// --------------------------------------------------
// UPDATE INSTALLATION SCHEDULE
// --------------------------------------------------

router.patch(
    "/admin/installation-orders/:orderId/schedule",
    async (req, res) => {
        try {
            const orderId = Number(req.params.orderId);

            if (!Number.isSafeInteger(orderId) || orderId <= 0) {
                return res.status(400).json({
                    message: "Invalid installation order ID."
                });
            }

            const start = normalizeDateTime(
                req.body?.scheduled_start
            );

            const end = normalizeDateTime(
                req.body?.scheduled_end
            );

            if (!start || !end || start >= end) {
                return res.status(400).json({
                    message: "Please provide valid dates. End date must be after start date."
                });
            }

            const [result] = await pool.execute(
                `UPDATE installation_orders
                 SET scheduled_start = ?,
                     scheduled_end = ?
                 WHERE order_id = ?
                   AND status = 'SCHEDULED'`,
                [start, end, orderId]
            );

            if (result.affectedRows === 0) {
                const [existing] = await pool.execute(
                    `SELECT status
                     FROM installation_orders
                     WHERE order_id = ?`,
                    [orderId]
                );

                if (existing.length === 0) {
                    return res.status(404).json({
                        message: "Installation order not found."
                    });
                }

                return res.status(409).json({
                    message: "Only scheduled installations can be rescheduled."
                });
            }

            res.json({
                message: "Installation schedule updated successfully.",
                order_id: orderId,
                scheduled_start: start,
                scheduled_end: end
            });

        } catch (error) {
            console.error("Schedule update error:", error);

            res.status(500).json({
                message: "Unable to update installation schedule."
            });
        }
    }
);


// --------------------------------------------------
// UPDATE INSTALLATION STATUS
// --------------------------------------------------

router.patch(
    "/admin/installation-orders/:orderId/status",
    async (req, res) => {

        const orderId = Number(req.params.orderId);
        const { status, completion_notes } = req.body || {};

        if (!Number.isSafeInteger(orderId) || orderId <= 0) {
            return res.status(400).json({
                message: "Invalid installation order ID."
            });
        }

        const allowedStatuses = [
            "IN_PROGRESS",
            "COMPLETED",
            "CANCELED"
        ];

        if (!allowedStatuses.includes(status)) {
            return res.status(400).json({
                message: "Invalid installation status."
            });
        }

        if (
            completion_notes !== undefined &&
            (
                typeof completion_notes !== "string" ||
                completion_notes.length > 2000
            )
        ) {
            return res.status(400).json({
                message: "Completion notes must be 2000 characters or fewer."
            });
        }

        let connection;

        try {
            connection = await pool.getConnection();

            await connection.beginTransaction();

            const [orders] = await connection.execute(
                `SELECT order_id, status
                 FROM installation_orders
                 WHERE order_id = ?
                 FOR UPDATE`,
                [orderId]
            );

            if (orders.length === 0) {
                await connection.rollback();

                return res.status(404).json({
                    message: "Installation order not found."
                });
            }

            const currentStatus = orders[0].status;

            // SCHEDULED -> IN_PROGRESS

            if (
                currentStatus === "SCHEDULED" &&
                status === "IN_PROGRESS"
            ) {
                await connection.execute(
                    `UPDATE installation_orders
                     SET status = 'IN_PROGRESS',
                         actual_start = COALESCE(actual_start, NOW())
                     WHERE order_id = ?`,
                    [orderId]
                );
            }

            // IN_PROGRESS -> COMPLETED

            else if (
                currentStatus === "IN_PROGRESS" &&
                status === "COMPLETED"
            ) {
                await connection.execute(
                    `UPDATE installation_orders
                     SET status = 'COMPLETED',
                         completed_at = NOW(),
                         completion_notes = ?
                     WHERE order_id = ?`,
                    [
                        completion_notes?.trim() || null,
                        orderId
                    ]
                );
            }

            // SCHEDULED / IN_PROGRESS -> CANCELED

            else if (
                ["SCHEDULED", "IN_PROGRESS"].includes(currentStatus) &&
                status === "CANCELED"
            ) {
                await connection.execute(
                    `UPDATE installation_orders
                     SET status = 'CANCELED',
                         completion_notes = ?
                     WHERE order_id = ?`,
                    [
                        completion_notes?.trim() || null,
                        orderId
                    ]
                );
            }

            else {
                await connection.rollback();

                return res.status(409).json({
                    message: `Cannot change installation from ${currentStatus} to ${status}.`
                });
            }

            await connection.commit();

            res.json({
                message: "Installation status updated successfully.",
                order_id: orderId,
                status
            });

        } catch (error) {
            if (connection) {
                await connection.rollback();
            }

            console.error("Installation status error:", error);

            res.status(500).json({
                message: "Unable to update installation status."
            });

        } finally {
            if (connection) {
                connection.release();
            }
        }
    }
);


// --------------------------------------------------
// EXPORT ROUTER
// --------------------------------------------------

module.exports = router;



