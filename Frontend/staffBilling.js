
// --------------------------------------------------
// STAFF BILLING MANAGEMENT
// --------------------------------------------------

const BILLING_API = "http://localhost:5050/api";

const readyOrdersContainer = document.getElementById("billingReadyOrders");
const billsTableBody = document.getElementById("billingBillsTable");
const billingMessage = document.getElementById("billingMessage");
const billDetailsContainer = document.getElementById("billingDetails");

// --------------------------------------------------
// HELPER FUNCTIONS
// --------------------------------------------------

function billingElement(tag, text, className) {
    const node = document.createElement(tag);

    if (text !== undefined && text !== null) {
        node.textContent = String(text);
    }

    if (className) {
        node.className = className;
    }

    return node;
}

function billingMoney(value) {
    const amount = Number(value);

    return Number.isFinite(amount)
        ? `$${amount.toFixed(2)}`
        : "—";
}

function billingDate(value) {
    if (!value) return "—";

    const date = new Date(value);

    return Number.isNaN(date.getTime())
        ? String(value)
        : date.toLocaleString();
}

function billingMessageText(message, isError = false) {
    if (!billingMessage) return;

    billingMessage.textContent = message;

    billingMessage.style.color = isError
        ? "#b33434"
        : "#16713c";
}

async function billingRequest(path, options = {}) {

    const response = await fetch(
        `${BILLING_API}${path}`,
        {
            credentials: "include",
            ...options
        }
    );

    const contentType =
        response.headers.get("content-type") || "";

    if (!contentType.includes("application/json")) {
        throw new Error(
            `Unexpected server response (HTTP ${response.status}).`
        );
    }

    const result = await response.json();

    if (!response.ok) {
        throw new Error(
            result.message || "Billing request failed."
        );
    }

    return result;
}

function billingButton(label, onClick) {

    const button = billingElement(
        "button",
        label,
        "status-button"
    );

    button.type = "button";

    button.addEventListener("click", onClick);

    return button;
}

function billingSection(title) {

    const section = billingElement(
        "section",
        undefined,
        "billing-detail-section"
    );

    section.appendChild(
        billingElement("h4", title)
    );

    return section;
}

// --------------------------------------------------
// 1. COMPLETED ORDERS READY FOR BILLING
// --------------------------------------------------

async function loadBillingReadyOrders() {

    readyOrdersContainer.replaceChildren();

    try {

        const result = await billingRequest(
            "/admin/billing/orders/ready"
        );

        const orders = result.orders || [];

        if (orders.length === 0) {

            readyOrdersContainer.appendChild(
                billingElement(
                    "p",
                    "No completed orders are waiting for a bill."
                )
            );

            return;
        }

        orders.forEach(order => {

            const card = billingElement(
                "div",
                undefined,
                "billing-item-card"
            );

            const customer =
                `${order.first_name || ""} ${order.last_name || ""}`.trim();

            card.appendChild(
                billingElement("h4", `Order #${order.order_id}`)
            );

            card.appendChild(
                billingElement("p", `Project: #${order.project_id}`)
            );

            card.appendChild(
                billingElement("p", `Customer: ${customer || "—"}`)
            );

            card.appendChild(
                billingElement("p", `Email: ${order.email || "—"}`)
            );

            card.appendChild(
                billingElement(
                    "p",
                    `Agreed amount: ${billingMoney(order.agreed_price)}`
                )
            );

            card.appendChild(
                billingElement(
                    "p",
                    `Completed: ${billingDate(order.completed_at)}`
                )
            );

            const createButton = billingButton(
                "Generate Bill",
                async () => {

                    const amount = Number(order.agreed_price);

                    if (!Number.isFinite(amount) || amount < 0) {

                        billingMessageText(
                            "This order has an invalid agreed price.",
                            true
                        );

                        return;
                    }

                    const confirmed = window.confirm(
                        `Generate a bill for Order #${order.order_id} for ${billingMoney(amount)}?`
                    );

                    if (!confirmed) return;

                    createButton.disabled = true;

                    try {

                        const created = await billingRequest(
                            `/admin/billing/orders/${order.order_id}/bills`,
                            {
                                method: "POST",

                                headers: {
                                    "Content-Type": "application/json"
                                },

                                body: JSON.stringify({

                                    lines: [
                                        {
                                            charge_type: "OTHER",

                                            description:
                                                `Flooring installation for Order #${order.order_id}`,

                                            quantity: 1,

                                            unit_price: amount,

                                            amount: amount
                                        }
                                    ]

                                })
                            }
                        );

                        billingMessageText(
                            `${created.message} Bill #${created.bill_id}, total ${billingMoney(created.total_amount)}.`
                        );

                        await refreshBillingDashboard();

                    } catch (error) {

                        billingMessageText(
                            error.message,
                            true
                        );

                        createButton.disabled = false;
                    }
                }
            );

            card.appendChild(createButton);

            readyOrdersContainer.appendChild(card);

        });

    } catch (error) {

        readyOrdersContainer.appendChild(
            billingElement("p", error.message)
        );

        billingMessageText(error.message, true);
    }
}

// --------------------------------------------------
// 2. DISPLAY ALL CUSTOMER BILLS
// --------------------------------------------------

async function loadStaffBills() {

    billsTableBody.replaceChildren();

    try {

        const result = await billingRequest(
            "/admin/billing/bills"
        );

        const bills = result.bills || [];

        if (bills.length === 0) {

            const row = document.createElement("tr");

            const cell = billingElement(
                "td",
                "No bills found."
            );

            cell.colSpan = 9;

            row.appendChild(cell);

            billsTableBody.appendChild(row);

            return;
        }

        bills.forEach(bill => {

            const row = document.createElement("tr");

            const customer =
                `${bill.first_name || ""} ${bill.last_name || ""}`.trim();

            const values = [
                bill.bill_id,
                bill.order_id,
                bill.project_id,
                customer || "—",
                bill.status,
                billingMoney(bill.total_amount),
                billingMoney(bill.paid_amount),
                billingMoney(bill.balance)
            ];

            values.forEach(value => {

                row.appendChild(
                    billingElement("td", value)
                );

            });

            const actionCell = document.createElement("td");

            actionCell.appendChild(
                billingButton(
                    "View Details",
                    () => loadStaffBillDetails(bill.bill_id)
                )
            );

            row.appendChild(actionCell);

            billsTableBody.appendChild(row);

        });

    } catch (error) {

        billingMessageText(error.message, true);
    }
}

// --------------------------------------------------
// 3. BILL DETAILS
// --------------------------------------------------

async function loadStaffBillDetails(billId) {

    billDetailsContainer.replaceChildren();

    billDetailsContainer.appendChild(
        billingElement("p", "Loading bill details...")
    );

    try {

        const result = await billingRequest(
            `/admin/billing/bills/${billId}`
        );

        const bill = result.bill;

        billDetailsContainer.replaceChildren();

        billDetailsContainer.appendChild(
            billingElement(
                "h3",
                `Bill #${bill.bill_id} — Details`
            )
        );

        const details = [

            ["Customer",
                `${bill.first_name || ""} ${bill.last_name || ""}`.trim()],

            ["Email", bill.email],

            ["Project", `#${bill.project_id}`],

            ["Order", `#${bill.order_id}`],

            ["Status", bill.status],

            ["Current version", bill.current_version],

            ["Total", billingMoney(bill.total_amount)],

            ["Paid", billingMoney(bill.paid_amount)],

            ["Outstanding", billingMoney(bill.balance)],

            ["Issued", billingDate(bill.original_issued_at)],

            ["Fully paid", billingDate(bill.fully_paid_at)]

        ];

        details.forEach(([label, value]) => {

            const p = document.createElement("p");

            p.appendChild(
                billingElement("strong", `${label}: `)
            );

            p.appendChild(
                document.createTextNode(
                    value === null || value === undefined
                        ? "—"
                        : String(value)
                )
            );

            billDetailsContainer.appendChild(p);

        });

        // BILL LINES

        const linesSection = billingSection(
            "Current Bill Lines"
        );

        if (!bill.lines || bill.lines.length === 0) {

            linesSection.appendChild(
                billingElement("p", "No bill lines found.")
            );

        } else {

            const list = document.createElement("ul");

            bill.lines.forEach(line => {

                list.appendChild(
                    billingElement(
                        "li",
                        `${line.charge_type}: ${line.description || "—"} — ${billingMoney(line.amount)}`
                    )
                );

            });

            linesSection.appendChild(list);
        }

        billDetailsContainer.appendChild(linesSection);

        // PAYMENT HISTORY

        const paymentsSection = billingSection(
            "Payment History"
        );

        if (!bill.payments || bill.payments.length === 0) {

            paymentsSection.appendChild(
                billingElement("p", "No payments recorded.")
            );

        } else {

            bill.payments.forEach(payment => {

                paymentsSection.appendChild(
                    billingElement(
                        "div",
                        `Payment #${payment.payment_id}: ${billingMoney(payment.amount)} | ${payment.transaction_status} | ${billingDate(payment.paid_at)}`
                    )
                );

                if (payment.transaction_status === "SUCCEEDED") {

                    paymentsSection.appendChild(
                        billingButton(
                            "Record Full Simulated Refund",
                            async () => {

                                if (!window.confirm(
                                    `Record a full simulated refund of ${billingMoney(payment.amount)} for payment #${payment.payment_id}?`
                                )) return;

                                try {

                                    const response = await billingRequest(
                                        `/admin/billing/payments/${payment.payment_id}/refund`,
                                        {
                                            method: "POST"
                                        }
                                    );

                                    billingMessageText(
                                        response.message || "Refund recorded."
                                    );

                                    await loadStaffBillDetails(billId);

                                    await loadStaffBills();

                                } catch (error) {

                                    billingMessageText(
                                        error.message,
                                        true
                                    );
                                }
                            }
                        )
                    );
                }

            });
        }

        billDetailsContainer.appendChild(paymentsSection);

        // REVISION HISTORY

        const revisionsSection = billingSection(
            "Revision History"
        );

        if (!bill.revisions || bill.revisions.length === 0) {

            revisionsSection.appendChild(
                billingElement("p", "No revisions found.")
            );

        } else {

            bill.revisions.forEach(revision => {

                revisionsSection.appendChild(
                    billingElement(
                        "p",
                        `Version ${revision.version_no}: ${billingMoney(revision.total_amount)} | ${revision.revision_reason || "—"} | ${billingDate(revision.issued_at)}`
                    )
                );

            });
        }

        billDetailsContainer.appendChild(revisionsSection);

        // DISPUTE HISTORY

        const eventsSection = billingSection(
            "Dispute and Event History"
        );

        if (!bill.events || bill.events.length === 0) {

            eventsSection.appendChild(
                billingElement(
                    "p",
                    "No dispute or billing events recorded."
                )
            );

        } else {

            bill.events.forEach(event => {

                eventsSection.appendChild(
                    billingElement(
                        "p",
                        `${event.sender_role || "—"} — ${event.event_type || "—"}: ${event.message || ""} (${billingDate(event.created_at)})`
                    )
                );

            });
        }

        billDetailsContainer.appendChild(eventsSection);

        // STAFF ACTIONS

        const actionsSection = billingSection(
            "Staff Actions"
        );

        // RESPOND TO DISPUTE

        actionsSection.appendChild(
            billingButton(
                "Respond to Dispute",
                async () => {

                    const message = window.prompt(
                        "Enter your response to the customer:"
                    );

                    if (!message || !message.trim()) return;

                    try {

                        const response = await billingRequest(
                            `/admin/billing/bills/${billId}/events`,
                            {
                                method: "POST",

                                headers: {
                                    "Content-Type": "application/json"
                                },

                                body: JSON.stringify({

                                    event_type: "RESPONSE",

                                    message: message.trim()

                                })
                            }
                        );

                        billingMessageText(
                            response.message || "Response recorded."
                        );

                        await loadStaffBillDetails(billId);

                    } catch (error) {

                        billingMessageText(
                            error.message,
                            true
                        );
                    }
                }
            )
        );

        // RESOLVE DISPUTE

        actionsSection.appendChild(
            billingButton(
                "Resolve Dispute",
                async () => {

                    const message = window.prompt(
                        "Enter the resolution message:"
                    );

                    if (!message || !message.trim()) return;

                    try {

                        const response = await billingRequest(
                            `/admin/billing/bills/${billId}/events`,
                            {
                                method: "POST",

                                headers: {
                                    "Content-Type": "application/json"
                                },

                                body: JSON.stringify({

                                    event_type: "RESOLUTION",

                                    message: message.trim()

                                })
                            }
                        );

                        billingMessageText(
                            response.message || "Resolution recorded."
                        );

                        await loadStaffBillDetails(billId);

                        await loadStaffBills();

                    } catch (error) {

                        billingMessageText(
                            error.message,
                            true
                        );
                    }
                }
            )
        );

        // CREATE BILL REVISION

        actionsSection.appendChild(
            billingButton(
                "Create Bill Revision",
                async () => {

                    const amountText = window.prompt(
                        "Enter the new total bill amount (for example, 746.25):",
                        String(bill.total_amount)
                    );

                    if (amountText === null) return;

                    const amount = Number(amountText);

                    if (!Number.isFinite(amount) || amount < 0) {

                        billingMessageText(
                            "Enter a valid non-negative amount.",
                            true
                        );

                        return;
                    }

                    const reason = window.prompt(
                        "Enter the reason for this bill revision:"
                    );

                    if (!reason || !reason.trim()) return;

                    try {

                        const response = await billingRequest(
                            `/admin/billing/bills/${billId}/revisions`,
                            {
                                method: "POST",

                                headers: {
                                    "Content-Type": "application/json"
                                },

                                body: JSON.stringify({

                                    reason: reason.trim(),

                                    lines: [
                                        {
                                            charge_type: "OTHER",

                                            description: reason.trim(),

                                            quantity: 1,

                                            unit_price: amount,

                                            amount: amount
                                        }
                                    ]
                                })
                            }
                        );

                        billingMessageText(
                            response.message || "Bill revision created."
                        );

                        await loadStaffBillDetails(billId);

                        await loadStaffBills();

                    } catch (error) {

                        billingMessageText(
                            error.message,
                            true
                        );
                    }
                }
            )
        );

        billDetailsContainer.appendChild(actionsSection);

    } catch (error) {

        billDetailsContainer.replaceChildren(
            billingElement("p", error.message)
        );

        billingMessageText(error.message, true);
    }
}

// --------------------------------------------------
// 4. REFRESH BILLING DASHBOARD
// --------------------------------------------------

async function refreshBillingDashboard() {

    await Promise.all([
        loadBillingReadyOrders(),
        loadStaffBills()
    ]);
}

// --------------------------------------------------
// EVENT LISTENERS
// --------------------------------------------------

document.getElementById("refreshBillingButton")
    .addEventListener(
        "click",
        refreshBillingDashboard
    );

// --------------------------------------------------
// INITIALIZE
// --------------------------------------------------

refreshBillingDashboard();
