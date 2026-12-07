
require("dotenv").config();

const express = require("express");
const cors = require("cors");
const session = require("express-session");
const pool = require("./db");

// Customer and product routes
const productRoutes = require("./productRoutes");
const clientRoutes = require("./clientRoutes");
const projectRoutes = require("./projectRoutes");

// Staff routes
const staffRoutes = require("./staffRoutes");
const staffProjectRoutes = require("./staffProjectRoutes");

// Quotation routes
const quoteRoutes = require("./quoteRoutes");

// Billing and payment routes
const billingRoutes = require("./billingRoutes");

// Staff reports
const staffReportRoutes = require("./staffReportRoutes");

const app = express();

// --------------------------------------------------
// CORS CONFIGURATION
// --------------------------------------------------

app.use(cors({
    origin: "http://localhost",
    credentials: true
}));

// --------------------------------------------------
// MIDDLEWARE
// --------------------------------------------------

app.use(express.json());

app.use(session({
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
        httpOnly: true,
        sameSite: "lax"
    }
}));

// --------------------------------------------------
// REGISTER API ROUTES
// --------------------------------------------------

// Customer and product routes
app.use("/api", productRoutes);
app.use("/api", clientRoutes);
app.use("/api", projectRoutes);

// Staff authentication
app.use("/api", staffRoutes);

// Quotation routes
app.use("/api", quoteRoutes);

// IMPORTANT:
// Register billing before staffProjectRoutes.
// This prevents staffProjectRoutes middleware
// from intercepting billing requests.

app.use("/api", billingRoutes);

// Staff reports
app.use("/api", staffReportRoutes);

// Staff project and installation management
app.use("/api", staffProjectRoutes);

// --------------------------------------------------
// DATABASE HEALTH CHECK
// --------------------------------------------------

app.get("/api/health", async (req, res) => {
    try {
        const [rows] = await pool.query(
            "SELECT 1 AS connected"
        );

        res.json({
            status: "ok",
            database:
                rows[0].connected === 1
                    ? "connected"
                    : "error"
        });

    } catch (error) {
        console.error(
            "Database connection error:",
            error.message
        );

        res.status(500).json({
            status: "error",
            database: "not connected"
        });
    }
});

// --------------------------------------------------
// START SERVER
// --------------------------------------------------

const PORT = process.env.PORT || 5050;

app.listen(PORT, () => {
    console.log(
        `Server running at http://localhost:${PORT}`
    );
});

