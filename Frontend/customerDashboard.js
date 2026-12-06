
const API = "http://localhost:5050/api";

let currentBills = [];
let paymentMethods = [];

// --------------------------------------------------
// COMMON HELPERS
// --------------------------------------------------

function showNotice(message, type = "success") {
    const notice = document.getElementById("notice");

    notice.className = "notice " + type;
    notice.textContent = message;
}

function money(value) {
    const amount = Number(value);
    return Number.isFinite(amount)
        ? "$" + amount.toFixed(2)
        : "$0.00";
}

function formatDate(value) {
    if (!value) return "Not available";

    const date = new Date(value);

    return Number.isNaN(date.getTime())
        ? String(value)
        : date.toLocaleString();
}

function createElement(tag, text, className) {
    const element = document.createElement(tag);

    if (text !== undefined && text !== null) {
        element.textContent = String(text);
    }

    if (className) {
        element.className = className;
    }

    return element;
}

function addInfo(container, label, value) {
    const p = document.createElement("p");
    const strong = createElement("strong", label + ": ");

    p.appendChild(strong);
    p.appendChild(document.createTextNode(
        value === null || value === undefined
            ? "Not available"
            : String(value)
    ));

    container.appendChild(p);
}

function addTable(container, headings, rows) {
    if (!rows || rows.length === 0) {
        container.appendChild(
            createElement("p", "No records available.")
        );
        return;
    }

    const table = document.createElement("table");
    const thead = document.createElement("thead");
    const headerRow = document.createElement("tr");

    headings.forEach(heading => {
        headerRow.appendChild(createElement("th", heading));
    });

    thead.appendChild(headerRow);
    table.appendChild(thead);

    const tbody = document.createElement("tbody");

    rows.forEach(row => {
        const tr = document.createElement("tr");

        row.forEach(value => {
            tr.appendChild(createElement("td", value));
        });

        tbody.appendChild(tr);
    });

    table.appendChild(tbody);
    container.appendChild(table);
}

// --------------------------------------------------
// API REQUEST HELPER
// --------------------------------------------------

async function apiRequest(path, options = {}) {
    const response = await fetch(API + path, {
        credentials: "include",
        ...options,
        headers: {
            "Content-Type": "application/json",
            ...(options.headers || {})
        }
    });

    const responseText = await response.text();

    let data = {};

    try {
        data = responseText ? JSON.parse(responseText) : {};
    } catch {
        data = { message: responseText };
    }

    if (response.status === 401) {
        window.location.href = "login.html";
        throw new Error("Please log in again.");
    }

    if (!response.ok) {
        throw new Error(
            data.message || "Something went wrong."
        );
    }

    return data;
}

// --------------------------------------------------
// CUSTOMER INFORMATION
// --------------------------------------------------

async function loadCustomer() {
    try {
        const customer = await apiRequest("/me");

        document.getElementById("customerName").textContent =
            "Hello, " + customer.first_name + " " +
            customer.last_name;

        document.getElementById("customerEmail").textContent =
            customer.email;

        await loadPaymentMethods();
        await loadBills();

    } catch (error) {
        showNotice(error.message, "error");
    }
}

// --------------------------------------------------
// CUSTOMER: VIEW BILLS
// --------------------------------------------------

async function loadBills() {
    try {
        const data = await apiRequest("/billing/my-bills");

        currentBills = data.bills || [];

        renderBills();

    } catch (error) {
        showNotice(error.message, "error");
    }
}

function renderBills() {
    const container = document.getElementById("billsContainer");

    container.replaceChildren();

    if (currentBills.length === 0) {
        container.appendChild(
            createElement("p", "You currently have no bills.")
        );
        return;
    }

    currentBills.forEach(bill => {
        const card = createElement("div", undefined, "bill-card");

        card.appendChild(
            createElement("h3", "Bill #" + bill.bill_id)
        );

        addInfo(card, "Project ID", bill.project_id);
        addInfo(card, "Order ID", bill.order_id);
        addInfo(card, "Bill Status", bill.status);
        addInfo(card, "Total Amount", money(bill.total_amount));
        addInfo(card, "Paid Amount", money(bill.paid_amount));
        addInfo(card, "Outstanding Balance", money(bill.balance));
        addInfo(card, "Issued Date", formatDate(bill.original_issued_at));

        const detailsButton = createElement(
            "button",
            "View Details"
        );

        detailsButton.type = "button";

        detailsButton.addEventListener("click", () => {
            loadBillDetails(bill.bill_id);
        });

        card.appendChild(detailsButton);

        // PAYMENT FORM

        if (Number(bill.balance) > 0) {
            card.appendChild(
                createPaymentForm(bill)
            );
        } else {
            card.appendChild(
                createElement("p", "This bill has been fully paid.")
            );
        }

        // DISPUTE FORM

        if (bill.status !== "DISPUTED") {
            card.appendChild(
                createDisputeForm(bill)
            );
        } else {
            card.appendChild(
                createElement("p", "This bill is currently under dispute.")
            );
        }

        container.appendChild(card);
    });
}

// --------------------------------------------------
// CUSTOMER: PAYMENT METHODS
// --------------------------------------------------

async function loadPaymentMethods() {
    try {
        const data = await apiRequest(
            "/billing/payment-methods"
        );

        paymentMethods = data.payment_methods || [];

        renderPaymentMethods();

    } catch (error) {
        showNotice(error.message, "error");
    }
}

function renderPaymentMethods() {
    const container = document.getElementById(
        "paymentMethodsContainer"
    );

    container.replaceChildren();

    if (paymentMethods.length === 0) {
        container.appendChild(
            createElement("p", "No payment methods added yet.")
        );
        return;
    }

    paymentMethods.forEach(method => {
        const card = createElement("div", undefined, "bill-card");

        card.appendChild(
            createElement(
                "h3",
                method.card_brand + " ending in " + method.last_four
            )
        );

        addInfo(
            card,
            "Expiry",
            method.expiry_month && method.expiry_year
                ? method.expiry_month + "/" + method.expiry_year
                : "Not provided"
        );

        container.appendChild(card);
    });
}

// ADD PAYMENT METHOD

document.getElementById("paymentMethodForm")
    .addEventListener("submit", async function(event) {
        event.preventDefault();

        try {
            const paymentMethod = {
                card_brand: document.getElementById("cardBrand").value,
                last_four: document.getElementById("lastFour").value,
                expiry_month:
                    document.getElementById("expiryMonth").value
                        ? Number(document.getElementById("expiryMonth").value)
                        : null,
                expiry_year:
                    document.getElementById("expiryYear").value
                        ? Number(document.getElementById("expiryYear").value)
                        : null
            };

            const result = await apiRequest(
                "/billing/payment-methods",
                {
                    method: "POST",
                    body: JSON.stringify(paymentMethod)
                }
            );

            showNotice(result.message);

            this.reset();

            await loadPaymentMethods();
            await loadBills();

        } catch (error) {
            showNotice(error.message, "error");
        }
    });

// --------------------------------------------------
// CUSTOMER: MAKE PAYMENT
// --------------------------------------------------

function createPaymentForm(bill) {
    const form = createElement(
        "form",
        undefined,
        "payment-form"
    );

    form.appendChild(
        createElement("h3", "Make a Payment")
    );

    if (paymentMethods.length === 0) {
        form.appendChild(
            createElement(
                "p",
                "Please add a payment method before making a payment."
            )
        );

        return form;
    }

    const methodLabel = createElement("label", "Payment Method");
    const methodSelect = document.createElement("select");

    methodSelect.required = true;

    const defaultOption = createElement(
        "option",
        "Select Payment Method"
    );

    defaultOption.value = "";

    methodSelect.appendChild(defaultOption);

    paymentMethods.forEach(method => {
        const option = createElement(
            "option",
            method.card_brand + " ending " + method.last_four
        );

        option.value = method.method_id;

        methodSelect.appendChild(option);
    });

    form.appendChild(methodLabel);
    form.appendChild(methodSelect);

    const amountLabel = createElement("label", "Payment Amount");

    const amountInput = document.createElement("input");

    amountInput.type = "number";
    amountInput.min = "0.01";
    amountInput.max = Number(bill.balance).toFixed(2);
    amountInput.step = "0.01";
    amountInput.value = Number(bill.balance).toFixed(2);
    amountInput.required = true;

    form.appendChild(amountLabel);
    form.appendChild(amountInput);

    const button = createElement("button", "Submit Payment");

    button.type = "submit";

    form.appendChild(button);

    form.addEventListener("submit", async function(event) {
        event.preventDefault();

        try {
            const result = await apiRequest(
                "/billing/my-bills/" + bill.bill_id + "/payments",
                {
                    method: "POST",
                    body: JSON.stringify({
                        method_id: Number(methodSelect.value),
                        amount: Number(amountInput.value)
                    })
                }
            );

            showNotice(result.message);

            await loadBills();

            await loadBillDetails(bill.bill_id);

        } catch (error) {
            showNotice(error.message, "error");
        }
    });

    return form;
}

// --------------------------------------------------
// CUSTOMER: SUBMIT BILL DISPUTE
// --------------------------------------------------

function createDisputeForm(bill) {
    const form = createElement(
        "form",
        undefined,
        "dispute-form"
    );

    form.appendChild(
        createElement("h3", "Dispute This Bill")
    );

    const label = createElement(
        "label",
        "Explain your concern"
    );

    const textarea = document.createElement("textarea");

    textarea.placeholder =
        "Explain why you have a concern about this bill.";

    textarea.required = true;
    textarea.maxLength = 2000;

    const button = createElement(
        "button",
        "Submit Dispute"
    );

    button.type = "submit";

    form.appendChild(label);
    form.appendChild(textarea);
    form.appendChild(button);

    form.addEventListener("submit", async function(event) {
        event.preventDefault();

        try {
            const result = await apiRequest(
                "/billing/my-bills/" + bill.bill_id + "/disputes",
                {
                    method: "POST",
                    body: JSON.stringify({
                        message: textarea.value.trim()
                    })
                }
            );

            showNotice(result.message);

            await loadBills();

            await loadBillDetails(bill.bill_id);

        } catch (error) {
            showNotice(error.message, "error");
        }
    });

    return form;
}

// --------------------------------------------------
// CUSTOMER: VIEW BILL DETAILS
// --------------------------------------------------

async function loadBillDetails(billId) {
    try {
        const data = await apiRequest(
            "/billing/my-bills/" + billId
        );

        renderBillDetails(data.bill);

    } catch (error) {
        showNotice(error.message, "error");
    }
}

function renderBillDetails(bill) {
    const container = document.getElementById(
        "billDetailsContainer"
    );

    container.replaceChildren();

    container.appendChild(
        createElement("h3", "Bill #" + bill.bill_id)
    );

    // BILL SUMMARY

    const summary = createElement(
        "div",
        undefined,
        "detail-section"
    );

    summary.appendChild(
        createElement("h3", "Bill Summary")
    );

    addInfo(summary, "Status", bill.status);
    addInfo(summary, "Project ID", bill.project_id);
    addInfo(summary, "Order ID", bill.order_id);
    addInfo(summary, "Address", bill.service_address);
    addInfo(summary, "Total Amount", money(bill.total_amount));
    addInfo(summary, "Paid Amount", money(bill.paid_amount));
    addInfo(summary, "Outstanding Balance", money(bill.balance));
    addInfo(summary, "Current Version", bill.current_version);

    container.appendChild(summary);

    // BILL LINES

    const lines = createElement(
        "div",
        undefined,
        "detail-section"
    );

    lines.appendChild(
        createElement("h3", "Bill Charges")
    );

    addTable(
        lines,
        ["Charge Type", "Description", "Quantity", "Unit Price", "Amount"],
        (bill.lines || []).map(line => [
            line.charge_type,
            line.description || "-",
            line.quantity || "-",
            money(line.unit_price),
            money(line.amount)
        ])
    );

    container.appendChild(lines);

    // BILL REVISIONS

    const revisions = createElement(
        "div",
        undefined,
        "detail-section"
    );

    revisions.appendChild(
        createElement("h3", "Bill Revision History")
    );

    addTable(
        revisions,
        ["Version", "Total", "Reason", "Date"],
        (bill.revisions || []).map(revision => [
            revision.version_no,
            money(revision.total_amount),
            revision.revision_reason || "-",
            formatDate(revision.issued_at)
        ])
    );

    container.appendChild(revisions);

    // PAYMENT HISTORY

    const payments = createElement(
        "div",
        undefined,
        "detail-section"
    );

    payments.appendChild(
        createElement("h3", "Payment History")
    );

    addTable(
        payments,
        ["Payment ID", "Amount", "Status", "Payment Date"],
        (bill.payments || []).map(payment => [
            payment.payment_id,
            money(payment.amount),
            payment.transaction_status,
            formatDate(payment.paid_at)
        ])
    );

    container.appendChild(payments);

    // DISPUTE AND COMMUNICATION HISTORY

    const events = createElement(
        "div",
        undefined,
        "detail-section"
    );

    events.appendChild(
        createElement("h3", "Dispute and Communication History")
    );

    addTable(
        events,
        ["Sender", "Event Type", "Message", "Date"],
        (bill.events || []).map(item => [
            item.sender_role,
            item.event_type,
            item.message,
            formatDate(item.created_at)
        ])
    );

    container.appendChild(events);
}

// --------------------------------------------------
// REFRESH BILLING INFORMATION
// --------------------------------------------------

document.getElementById("refreshBillingButton")
    .addEventListener("click", async function() {
        await loadPaymentMethods();
        await loadBills();

        showNotice("Billing information refreshed.");
    });

// --------------------------------------------------
// CUSTOMER LOGOUT
// --------------------------------------------------

document.getElementById("logoutButton")
    .addEventListener("click", async function() {
        try {
            await apiRequest("/logout", {
                method: "POST"
            });

            window.location.href = "login.html";

        } catch (error) {
            showNotice(error.message, "error");
        }
    });

// --------------------------------------------------
// INITIALIZE CUSTOMER DASHBOARD
// --------------------------------------------------

loadCustomer();
