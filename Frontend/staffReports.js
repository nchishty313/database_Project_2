
(function () {
    "use strict";

    const API = "http://localhost:5050/api";

    // ==================================================
    // ALL 10 BUSINESS REPORTS
    // ==================================================

    const reports = [
        {
            id: "best",
            title: "1. Best Customers",
            path: "/admin/reports/best-customers",
            key: "customers",
            columns: [
                ["client_name", "Customer"],
                ["completed_projects", "Completed Projects"],
                ["total_amount_paid", "Total Amount Paid"]
            ]
        },
        {
            id: "window",
            title: "2. Window Shoppers",
            path: "/admin/reports/window-shoppers",
            key: "customers",
            columns: [
                ["client_name", "Customer"],
                ["email", "Email"],
                ["request_count", "Requests"]
            ]
        },
        {
            id: "monthly",
            title: "3. This Month's Flooring Sales",
            path: "/admin/reports/monthly-sales",
            key: "sales",
            columns: [
                ["client_name", "Customer"],
                ["project_id", "Project"],
                ["accepted_at", "Accepted Date"],
                ["quoted_amount", "Quoted Amount"],
                ["scheduled_start", "Installation Start"]
            ]
        },
        {
            id: "inactive",
            title: "4. Registered but Inactive Clients",
            path: "/admin/reports/inactive-clients",
            key: "customers",
            columns: [
                ["client_name", "Customer"],
                ["email", "Email"],
                ["phone", "Phone"],
                ["registered_at", "Registered"]
            ]
        },
        {
            id: "largest",
            title: "5. Largest Flooring Project",
            path: "/admin/reports/largest-projects",
            key: "projects",
            columns: [
                ["client_name", "Customer"],
                ["order_id", "Order"],
                ["total_installed_sqft", "Installed Sq. Ft."],
                ["completed_at", "Completion Date"],
                ["total_project_price", "Project Price"]
            ]
        },
        {
            id: "popular",
            title: "6. Most Popular Flooring Materials",
            path: "/admin/reports/popular-materials",
            key: "materials",
            columns: [
                ["product_name", "Product"],
                ["category", "Category"],
                ["brand", "Brand"],
                ["total_installed_sqft", "Installed Sq. Ft."]
            ]
        },
        {
            id: "material",
            title: "7. Material Cost Analysis",
            path: "/admin/reports/material-cost-analysis",
            key: "projects",
            columns: [
                ["client_name", "Customer"],
                ["product_name", "Product"],
                ["estimated_quantity", "Estimated"],
                ["actual_quantity", "Actual"],
                ["quantity_unit", "Unit"],
                ["percentage_difference", "Difference %"],
                ["additional_material_cost", "Additional Cost"]
            ]
        },
        {
            id: "overdue",
            title: "8. Overdue Bills",
            path: "/admin/reports/overdue-bills",
            key: "bills",
            columns: [
                ["client_name", "Customer"],
                ["bill_id", "Bill Number"],
                ["bill_date", "Bill Date"],
                ["amount_due", "Amount Due"],
                ["days_outstanding", "Days Outstanding"]
            ]
        },
        {
            id: "problem",
            title: "9. Problem Customers",
            path: "/admin/reports/problem-customers",
            key: "customers",
            columns: [
                ["client_name", "Customer"],
                ["email", "Email"],
                ["overdue_bill_count", "Overdue Bills"]
            ]
        },
        {
            id: "excellent",
            title: "10. Excellent Customers",
            path: "/admin/reports/excellent-customers",
            key: "customers",
            columns: [
                ["client_name", "Customer"],
                ["email", "Email"],
                ["number_of_bills", "Number of Bills"],
                ["total_amount_paid", "Total Amount Paid"],
                ["average_payment_hours", "Average Payment Hours"]
            ]
        }
    ];

    // ==================================================
    // STYLES
    // ==================================================

    const style = document.createElement("style");

    style.textContent = `
        #staffReports {
            margin-top: 25px;
        }

        .report-buttons {
            display: grid;
            grid-template-columns:
                repeat(auto-fit, minmax(220px, 1fr));
            gap: 12px;
            margin: 20px 0;
        }

        .report-button {
            padding: 13px;
            border: 1px solid #ccc;
            border-radius: 6px;
            background: #fff;
            color: #222;
            cursor: pointer;
            text-align: left;
            font-size: 14px;
        }

        .report-button:hover {
            background: #edf3fa;
        }

        .report-button.active {
            background: #e1ebf7;
            border-color: #376ba5;
        }

        .report-table-wrapper {
            overflow-x: auto;
            margin-top: 15px;
        }

        .report-table {
            width: 100%;
            border-collapse: collapse;
            min-width: 600px;
        }

        .report-table th,
        .report-table td {
            padding: 12px;
            border: 1px solid #ddd;
            text-align: left;
        }

        .report-table th {
            background: #f1f1f1;
        }

        .report-table tr:nth-child(even) {
            background: #fafafa;
        }

        #reportStatus {
            margin-top: 12px;
            font-weight: 500;
        }

        #reportMonth {
            width: 100%;
            box-sizing: border-box;
            padding: 9px;
            margin: 8px 0;
        }
    `;

    document.head.appendChild(style);

    // ==================================================
    // CREATE REPORT SECTION
    // ==================================================

    const main = document.querySelector("main");

    if (!main) {
        console.error("Staff dashboard main element not found.");
        return;
    }

    // Prevent duplicate report sections
    const existing = document.getElementById("staffReports");

    if (existing) {
        existing.remove();
    }

    const section = document.createElement("section");
    section.className = "card";
    section.id = "staffReports";

    const heading = document.createElement("h3");
    heading.textContent = "Anna's Business Reports";

    const description = document.createElement("p");
    description.textContent =
        "Select any report to view the latest database results.";

    const monthLabel = document.createElement("label");
    monthLabel.textContent = "Select month and year:";
    monthLabel.htmlFor = "reportMonth";
    monthLabel.hidden = true;

    const monthInput = document.createElement("input");
    monthInput.type = "month";
    monthInput.id = "reportMonth";
    monthInput.hidden = true;

    // ==================================================
    // FIX 1: SET DEFAULT MONTH AND YEAR CORRECTLY
    // ==================================================

    const now = new Date();

    const currentYear = now.getFullYear();

    const currentMonth = String(
        now.getMonth() + 1
    ).padStart(2, "0");

    monthInput.value =
        `currentYear-{currentMonth}`;

    const buttons = document.createElement("div");
    buttons.className = "report-buttons";

    const status = document.createElement("p");
    status.id = "reportStatus";
    status.setAttribute("role", "status");

    const results = document.createElement("div");
    results.id = "reportResults";

    section.appendChild(heading);
    section.appendChild(description);
    section.appendChild(monthLabel);
    section.appendChild(monthInput);
    section.appendChild(buttons);
    section.appendChild(status);
    section.appendChild(results);

    main.appendChild(section);

    // ==================================================
    // FORMAT VALUES
    // ==================================================

    function formatValue(key, value) {

        if (
            value === null ||
            value === undefined ||
            value === ""
        ) {
            return "-";
        }

        const moneyFields = [
            "total_amount_paid",
            "quoted_amount",
            "total_project_price",
            "additional_material_cost",
            "amount_due"
        ];

        if (moneyFields.includes(key)) {
            return "$" + Number(value).toFixed(2);
        }

        if (
            key.includes("date") ||
            key.includes("_at") ||
            key.includes("scheduled_start")
        ) {
            const date = new Date(value);

            if (!Number.isNaN(date.getTime())) {
                return date.toLocaleString();
            }
        }

        return String(value);
    }

    // ==================================================
    // DISPLAY REPORT RESULTS
    // ==================================================

    function displayResults(report, rows) {

        results.replaceChildren();

        if (!rows.length) {

            const empty = document.createElement("p");

            empty.textContent =
                "No records found for this report. " +
                "Add suitable sample data through the website.";

            results.appendChild(empty);
            return;
        }

        const wrapper = document.createElement("div");
        wrapper.className = "report-table-wrapper";

        const table = document.createElement("table");
        table.className = "report-table";

        const thead = document.createElement("thead");
        const headerRow = document.createElement("tr");

        report.columns.forEach((column) => {

            const th = document.createElement("th");

            th.textContent = column[1];

            headerRow.appendChild(th);
        });

        thead.appendChild(headerRow);
        table.appendChild(thead);

        const tbody = document.createElement("tbody");

        rows.forEach((record) => {

            const tr = document.createElement("tr");

            report.columns.forEach(([key]) => {

                const td = document.createElement("td");

                td.textContent = formatValue(
                    key,
                    record[key]
                );

                tr.appendChild(td);
            });

            tbody.appendChild(tr);
        });

        table.appendChild(tbody);

        wrapper.appendChild(table);

        results.appendChild(wrapper);

        const count = document.createElement("p");

        count.textContent =
            `Total records: ${rows.length}`;

        results.appendChild(count);
    }

    // ==================================================
    // LOAD SELECTED REPORT
    // ==================================================

    async function loadReport(report, button) {

        status.textContent = "Loading report...";

        results.replaceChildren();

        buttons.querySelectorAll("button").forEach((item) => {
            item.classList.remove("active");
        });

        button.classList.add("active");

        try {

            let url = API + report.path;

            // ==================================================
            // FIX 2: SEND CORRECT MONTH AND YEAR
            // ==================================================

            if (report.id === "monthly") {

                if (!monthInput.value) {

                    throw new Error(
                        "Please select a month and year."
                    );
                }

                const [year, month] =
                    monthInput.value.split("-");

                const params = new URLSearchParams({
                    month: month,
                    year: year
                });

                url += `?${params.toString()}`;
            }

            // ==================================================
            // SEND REQUEST TO BACKEND
            // ==================================================

            const response = await fetch(url, {

                method: "GET",

                credentials: "include",

                headers: {
                    "Accept": "application/json"
                }
            });

            const data = await response.json();

            if (response.status === 401) {

                throw new Error(
                    "Staff session expired. Please log in again."
                );
            }

            if (!response.ok) {

                throw new Error(
                    data.message || "Unable to load report."
                );
            }

            const rows = data[report.key];

            if (!Array.isArray(rows)) {

                throw new Error(
                    "Unexpected report response format."
                );
            }

            displayResults(report, rows);

            status.textContent =
                `${report.title} loaded successfully.`;

        } catch (error) {

            console.error("Report error:", error);

            status.textContent = error.message;

            const errorText = document.createElement("p");

            errorText.textContent =
                "Please check the server and try again.";

            results.replaceChildren(errorText);
        }
    }

    // ==================================================
    // CREATE ALL 10 REPORT BUTTONS
    // ==================================================

    reports.forEach((report) => {

        const button = document.createElement("button");

        button.type = "button";

        button.className = "report-button";

        button.textContent = report.title;

        button.addEventListener("click", () => {

            const isMonthly = report.id === "monthly";

            monthLabel.hidden = !isMonthly;

            monthInput.hidden = !isMonthly;

            loadReport(report, button);
        });

        buttons.appendChild(button);
    });

    console.log(
        "All 10 staff report controls initialized successfully."
    );

})();



