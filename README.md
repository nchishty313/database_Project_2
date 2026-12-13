# Project 2 — Flooring Sales and Installation Management System

**Course:** Database Systems — Fall 2026  
**University:** Wayne State University

**Team Members:**
- Chaturya Yarradoddi
- Nawal Chishty

**GitHub Repository:** https://github.com/nchishty313/database_Project_2

## 1. Project Overview

For Project 2, we developed a web-based Flooring Sales and Installation Management System for Anna Johnson's flooring business.

The purpose of our project is to manage the daily activities of a flooring business, including customer requests, flooring products, quotations, installation orders, billing, payments, and business reporting.

We created separate customer and staff interfaces. Customers can register, log in, submit flooring requests, review quotations, negotiate prices, and manage their bills. Anna Johnson can use the staff dashboard to manage flooring products, customer projects, quotations, installations, billing, and business reports.

We used MySQL to store the information and maintain relationships between customers, projects, quotations, installation orders, bills, and payments.

This project was developed for educational purposes. All payment transactions are simulated.

## 2. Technologies Used

| Component | Technology |
|---|---|
| Frontend | HTML, CSS, JavaScript |
| Backend | Node.js, Express.js |
| Database | MySQL |
| Database Connection | mysql2 |
| Local Server | XAMPP, Apache |
| Database Management | phpMyAdmin |
| Version Control | Git and GitHub |
| Authentication | Customer/staff login and sessions |

## 3. Software Requirements

To run the project locally, the following software is required:

- XAMPP with Apache and MySQL
- Node.js and npm
- Google Chrome, Microsoft Edge, or another modern browser
- Visual Studio Code or another text editor
- Git (optional)

The project was developed and tested using Windows and XAMPP.

## 4. Installation Instructions

### Step 1: Download the Project

Clone the GitHub repository:

```bash
git clone https://github.com/nchishty313/database_Project_2.git
```

Place the project inside the XAMPP `htdocs` directory.

Our local project path is:

```text
C:\xampp\htdocs\flooring-project2
```

The folder should contain the `Backend`, `Frontend`, and database setup files.

### Step 2: Start Apache and MySQL

Open the XAMPP Control Panel and start:

- Apache
- MySQL

Open phpMyAdmin:

http://localhost/phpmyadmin/

### Step 3: Set Up the Database

Create a database named:

```sql
CREATE DATABASE flooring_project2;
```

Import the provided SQL database setup script using phpMyAdmin's Import or SQL feature.

The script creates the relational tables required for the application, including customers, flooring products, project requests, quotations, installation orders, bills, and payments.

The application can also work with an imported database named `flooring_project2_sync` when configured to use it.

Make sure the database name in the backend `.env` file matches the imported database.

### Step 4: Install Backend Dependencies

Open Command Prompt and navigate to the backend folder:

```cmd
cd /d C:\xampp\htdocs\flooring-project2\Backend
```

Install dependencies:

```cmd
npm install
```

### Step 5: Configure the Database

Inside the `Backend` folder, create a `.env` file with the following configuration:

```env
DB_HOST=localhost
DB_USER=root
DB_PASSWORD=
DB_NAME=flooring_project2
PORT=5050
SESSION_SECRET=replace-with-a-long-random-secret
```

If using the synchronized database, change the database name to:

```env
DB_NAME=flooring_project2_sync
```

The database username and password should match the local MySQL settings.

### Step 6: Start the Backend Server

Run:

```cmd
node app.js
```

The backend runs on port 5050.

Check the database connection by opening:

http://localhost:5050/api/health

Keep the terminal open while using the website.

## 5. Website URLs

| Page | URL |
|---|---|
| Customer Registration | http://localhost/flooring-project2/Frontend/register.html |
| Customer Login | http://localhost/flooring-project2/Frontend/login.html |
| Project Requests | http://localhost/flooring-project2/Frontend/projectRequest.html |
| Customer Dashboard | http://localhost/flooring-project2/Frontend/customerDashboard.html |
| Staff Login | http://localhost/flooring-project2/Frontend/staffLogin.html |
| Staff Dashboard | http://localhost/flooring-project2/Frontend/staffDashboard.html |

These URLs assume the folder is named `flooring-project2` inside XAMPP's `htdocs` directory.

## 6. Test Accounts

We created separate test accounts to demonstrate customer and staff functionality.

### Staff Account — Anna Johnson

**Username:** `stafftest`  
**Password:** `Annademo@2026`

**Login URL:** http://localhost/flooring-project2/Frontend/staffLogin.html

### Customer Account

**Email:** `testcustomer002@example.com`  
**Password:** `TestCustomer@2026`

**Login URL:** http://localhost/flooring-project2/Frontend/login.html

These accounts are intended only for local demonstration and testing. They should be used with the provided test database, not with real customer data.

## 7. Customer Features

Our customer interface supports the following functionality.

### Registration and Login

New customers can create an account using their personal details. After registration, they can log in to access the customer features.

### Flooring Product Selection

Customers can view the available flooring products and choose materials for their installation projects.

### Project Requests

Customers can submit flooring installation requests by entering the installation address, preferred dates, budget, and room information.

The system supports projects with multiple rooms.

### Quotation Review and Negotiation

After staff prepares a quotation, customers can review it and decide whether to accept, reject, or negotiate the proposed amount.

The system maintains quotation versions and negotiation records.

### Customer Dashboard

The customer dashboard displays billing information, including:

- Bill number
- Project and order details
- Total bill amount
- Amount paid
- Outstanding balance
- Payment status
- Bill and payment history

### Payments

Customers can use simulated payment methods to make payments toward their bills.

### Billing Disputes

Customers can dispute billing charges and review staff responses.

The system stores bill revisions and related communication history.

## 8. Staff Features

Anna Johnson can access the staff dashboard to manage business operations.

### Flooring Product Management

Staff can add flooring products and manage product availability.

### Project Management

Staff can review customer requests and the associated project details.

### Quotation Management

Staff can prepare quotations, manage quotation versions, and respond to customer negotiations.

### Installation Management

Once a quotation is accepted, the project can move into the installation stage.

Installation orders support the following statuses:

- SCHEDULED
- IN_PROGRESS
- COMPLETED
- CANCELED

### Billing Management

Staff can generate bills for completed installation orders.

The system supports billing details, payment history, disputes, bill adjustments, revisions, and simulated refunds.

### Business Reports

The staff dashboard provides ten business reports based on SQL queries.

These reports help Anna review business performance, customer activity, flooring installations, material usage, and payment behavior.

## 9. Anna Johnson's Ten SQL Reports

We implemented the ten SQL queries required for the project.

All ten reports are accessible through Anna's Business Reports section of the staff dashboard.

The SQL statements are included in `sql.txt`, with each query clearly numbered.

### Query 1 — Best Customers

Lists customers with the largest total spending on completed and paid flooring projects.

### Query 2 — Window Shoppers

Lists customers who submitted three or more flooring requests but never accepted a quotation.

### Query 3 — This Month's Flooring Sales

Displays accepted flooring quotations for a user-selected month and year.

### Query 4 — Registered but Inactive Clients

Lists customers who registered on the website but never submitted a flooring request.

### Query 5 — Largest Flooring Project

Identifies the completed flooring project or projects with the largest total installed square footage.

### Query 6 — Most Popular Flooring Materials

Displays total actual installed square footage for each flooring product, including products that have never been installed.

### Query 7 — Material Cost Analysis

Identifies completed projects where actual material usage exceeds the estimated quantity by at least 10%.

### Query 8 — Overdue Bills

Lists bills that have remained unpaid for more than seven days and still have an outstanding balance.

### Query 9 — Problem Customers

Identifies customers with at least two overdue bills who meet the required payment-history conditions.

### Query 10 — Excellent Customers

Lists customers who have paid every bill within 24 hours of generation and have at least one bill.

Each query is accessible through the website, and the reports display information retrieved from the database.

## 10. Database Design

We designed the database using a relational model.

The main entities include:

- Clients
- Staff Accounts
- Flooring Products
- Project Requests
- Project Rooms
- Project Photos
- Quotes
- Quote Lines
- Negotiation Events
- Installation Orders
- Installation Usage
- Bills
- Bill Revisions
- Bill Lines
- Bill Events
- Payment Methods
- Payments

The database uses primary keys, foreign keys, and constraints to maintain relationships and data consistency.

For example, a customer can submit multiple projects, a project can contain multiple rooms, and an accepted quotation can lead to an installation order.

Billing records are connected to completed installation orders, while payments and revisions are connected to the corresponding bills.

The relational schema and E-R diagram are included in the project submission materials.

## 11. Team Contributions

This project was completed by Chaturya Yarradoddi and Nawal Chishty.

We divided the implementation into different parts and collaborated to integrate and test the complete application.

### Chaturya Yarradoddi

Chaturya worked mainly on the billing functionality and its integration with the customer and staff interfaces.

Her contributions included:

- Bill generation for completed installation orders
- Customer bill details and payment history
- Simulated payment functionality
- Billing disputes and staff responses
- Bill adjustments and revision history
- Refund functionality
- Billing integration with customer accounts and installation orders
- Testing and debugging billing workflows

### Nawal Chishty

Nawal worked mainly on Anna Johnson's business reporting functionality.

Her contributions included:

- Implementing the ten SQL business reports
- Developing backend routes for SQL queries
- Connecting report results to the staff dashboard
- Displaying reports in the frontend
- Preparing the numbered queries in `sql.txt`
- Testing and verifying report results
- Supporting integration and debugging

### Work Completed Together

We collaborated on integrating the customer and staff functionality, resolving GitHub merge conflicts, checking database relationships, testing the complete application, and preparing the final presentation.

**Approximate hours spent working together: 50 hours**

This is an estimate of the time spent collaborating, including integration, debugging, testing, and project discussions.

## 12. Project Structure

The main project files are organized as follows:

```text
flooring-project2/
│
├── Backend/
│   ├── app.js
│   ├── db.js
│   ├── package.json
│   ├── clientRoutes.js
│   ├── productRoutes.js
│   ├── projectRoutes.js
│   ├── quoteRoutes.js
│   ├── staffRoutes.js
│   ├── staffProjectRoutes.js
│   ├── billingRoutes.js
│   └── staffReportRoutes.js
│
├── Frontend/
│   ├── register.html
│   ├── login.html
│   ├── projectRequest.html
│   ├── customerDashboard.html
│   ├── staffLogin.html
│   └── staffDashboard.html
│
├── sql.txt
├── schema.sql
└── README.md
```

Additional JavaScript, CSS, and supporting files are included in the complete project.

## 13. Demonstration Video

Both team members participate in the project demonstration.

The presentation covers the customer interface, staff functionality, quotations, installations, billing, simulated payments, and the ten SQL business reports.

**Presentation Video Link:  https://youtu.be/3Zw1KUM7F3s

## 14. Troubleshooting

### Website Does Not Open

Make sure Apache is running in XAMPP and the project folder is inside `htdocs`.

### Backend Server Does Not Start

Navigate to the Backend folder and run:

```cmd
npm install
node app.js
```

Make sure port 5050 is available.

### Database Connection Error

Confirm that MySQL is running and that the database credentials in `.env` are correct.

### Reports Show No Records

Confirm that the backend connects to the intended database and that the database contains records satisfying the query conditions.

### Changes Do Not Appear

Restart the backend after making backend code changes and refresh the website.

GitHub updates do not automatically transfer local MySQL records.

## 15. Submission Files

Our project submission includes:

1. A project PDF containing the title, team member information, presentation video URL, E-R diagram, and relational schema.
2. `sql.txt` containing the ten numbered SQL queries.
3. A ZIP file containing the frontend and backend source code, database setup scripts, and README.
4. A demonstration video with participation from both team members.

The complete project source code is also maintained in our GitHub repository.

## 16. Conclusion

Through this project, we developed a web-based system that supports the main activities of a flooring sales and installation business.

The system connects customer requests, quotations, installation management, billing, simulated payments, and SQL reporting through a relational database.

Working on this project helped us gain practical experience with database design, SQL, backend development, frontend integration, debugging, and teamwork using GitHub.

**Developed by Chaturya Yarradoddi and Nawal Chishty**  
**Wayne State University — Fall 2026**
