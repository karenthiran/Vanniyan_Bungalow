# Vanniyan Bungalow Management — MERN edition

A complete independently hosted application for the 14 Vanniyan Bungalow monthly guest rooms. It retains the original branding/logo, dashboard design and core workflows, but replaces local JSON/Cloudflare D1 storage with MongoDB Atlas. All business mutations, financial calculations, validation and role checks run in the Express API.

## Technology stack

- MongoDB Atlas + Mongoose (separate collections, indexes, transactions)
- Express.js REST API on Node.js 22 or newer
- React 19 + Vite responsive frontend, original CSS, Lucide icons
- JWT session authentication in HTTP-only, same-site cookies; bcrypt password hashes
- Browser print styles for PDF invoices / receipts; CSV exports open in Excel

## 1. Create your MongoDB database

1. Open your existing MongoDB Atlas project and cluster.
2. In Data Explorer create database `vanniyan_bungalow` and first collection `rooms` (optional: initialization creates it if omitted).
3. Create a **database user** (not your Atlas website login) with read/write access to this database, including collection/index creation. Do not make the application user an organization administrator.
4. In the Atlas network access list, allow the IP address of your development computer or backend server. Use a bounded network access rule; avoid opening the database to the entire internet.
5. Open Cluster → Connect → Drivers → Node.js, and copy the connection string. Replace credentials and encode special characters in the username/password as URI components.
6. Use an Atlas replica set / deployment that supports transactions. The application uses transactions to preserve billing and payment consistency across collections.

## 2. Local setup (Windows or Linux/macOS)

Install Node.js 22 or later, unzip the project, then open the project folder in VS Code or a terminal.

```bash
npm ci
```

Create a private `.env` file using `.env.example` as the template:

Windows PowerShell:
```powershell
Copy-Item .env.example .env
```
Linux/macOS:
```bash
cp .env.example .env
```

Generate a random signing secret:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

Edit `.env`:

```dotenv
MONGODB_URI=mongodb+srv://YOUR_USER:YOUR_PASSWORD@YOUR_CLUSTER.mongodb.net/?retryWrites=true&w=majority
DB_NAME=vanniyan_bungalow
JWT_SECRET=PASTE_YOUR_GENERATED_SECRET
PORT=5000
COOKIE_SECURE=false
TRUST_PROXY=false
```

Never commit or share the actual .env. Never place the Atlas URI or signing secret in a React `VITE_` environment variable.

Initialize database collections, indexes and 14 room records (vacant; no demo data):

```bash
npm run db:init
```

Create your first administrator account. The script prompts for name, email, and password. Use a unique password of at least 12 characters.

```bash
npm run admin:create
```

Start frontend and backend together:

```bash
npm run dev
```

Open **http://127.0.0.1:5173** in your browser. Sign in with the admin email/password you created. The API also runs at port 5000; the Vite proxy keeps browser requests same-origin. No default account or embedded credentials are provided.

## 3. First month's workflow

1. Settings: set property name, contact details, **actual** electricity rate (LKR/kWh), any fixed room charge, and due day/month. Tariffs default to zero until explicitly configured.
2. Rooms: set each room's default rent, room type, and initial meter reading. Assign tenants and rental agreements. Only vacant rooms can receive a new tenancy.
3. Electricity meter readings: choose the intended billing month, record current kWh. Previous meter value is the last earlier recorded value, or the initial reading. Enter readings in order every month to avoid skipped periods.
4. Monthly bills: choose billing month, preview and generate. The server finds applicable rentals (including checked-out rentals that overlapped the month) and the room's reading. It calculates electricity, rent and total, and prevents duplicate invoices. Missing readings are skipped.
5. Pay: record full or partial payments. The server refuses overpayments and preserves past invoice snapshots. The system records internal payments; it does not collect online funds.
6. View an invoice or receipt → Print / Save PDF. Select the browser's “Save as PDF” destination.
7. Reports: view totals, export CSV. In Microsoft Excel, open the CSV file or use Data → From Text/CSV.
8. Solar plant: enter monthly generated/exported units and export rate; estimated export income is separate from room electricity charges.

## 4. Accounts & permissions

| Capability | Admin | Staff |
|---|---|---|
| View operational dashboard, rooms, rentals, bills, reports | Yes | Yes |
| Record/edit unbilled meter readings | Yes | Yes (configured tariff only) |
| Record payments and print invoices/receipts | Yes | Yes |
| Record/edit solar readings | Yes | Yes |
| Set rental terms / assign / check out | Yes | No |
| Set tariffs, generate invoices, business backup/CSV UI | Yes | No |
| Create/disable/reset staff accounts and view audit log | Yes | No |
| Change own password | Yes | Yes |

The administrator can create staff accounts from Staff Accounts. Administrators are created by the trusted command line script. Resetting a password or disabling a staff account revokes existing sessions. Passwords are hashed, never returned by APIs. The login route limits repeated sign-in attempts; JWTs expire after 8 hours. Operational information visible to staff can still be read/copied by staff.

## 5. MongoDB database structure

Database: `vanniyan_bungalow` (override via `DB_NAME`)

| Collection | Records and indexes |
|---|---|
| rooms | 14 unique numeric room IDs, type, status, default rent, initial reading |
| tenants | Tenant profile and contact details |
| rentals | History of room, tenant, start/end, monthly rent, deposit; unique active room/tenant indexes |
| meter_readings | Room + month unique, previous/current kWh, rate, fixed charge, date |
| bills | Room + month and invoice number unique; tenant/rent/electricity snapshots, issue/due dates |
| payments | Invoice reference, amount, date, method, reference |
| solar_readings | Month unique, generated/exported units, rate |
| settings | Property name, contacts, tariff and due day/month |
| users | Unique email, role, active state, bcrypt hash, session version |
| activity_logs | Timestamped administrative/operational events |
| app_meta | Internal revision for concurrent writes |

The API commits the revision, business updates and operational activity log in the same transaction. If two employees work with an outdated revision, the later write is rejected and data is refreshed. Every mutation is server-authorized; the browser never connects to Atlas.

## 6. Backup and migration

From Settings export your business data as JSON. It excludes account passwords and activity logs. For a full database backup, use your Atlas backup tooling or your organization's approved backup process.

To import a v2 business backup, point `DB_NAME` at a **fresh** database, configure `.env` and run:

```bash
npm run backup:import -- "path/to/backup.json"
```

Previous Vanniyan prototype v1 JSON backups are also supported:

```bash
npm run backup:import -- "path/to/old-backup.json" --legacy
```

The previous prototype did not retain full rental history. Legacy migration reconstructs historical tenant/rental periods from the available invoice snapshots (dates are estimates, not verified agreement dates). Existing bill IDs, totals, readings and payment records are preserved when valid. Review migrated tenancy dates and financial records before use. Invalid backups are rejected. The import command deliberately refuses to overwrite an already modified operational database. Existing hosted D1 records are not migrated automatically; export them from that application's Settings first. You still need to create admin accounts separately.

## 7. Production deployment

The simplest configuration serves the built React frontend and Express API from the same HTTPS origin. This preserves cookie-based authentication and the API origin checks.

```bash
npm ci
npm test
npm run build
npm start
```

For HTTPS production set `NODE_ENV=production`, `COOKIE_SECURE=true`, `APP_ORIGIN=https://your-actual-domain` (no trailing slash), `HOST=0.0.0.0` when running a container, and `TRUST_PROXY=true` only behind a trusted single-hop reverse proxy. Store `MONGODB_URI` and `JWT_SECRET` in your host's secret management configuration, not in source. Configure Atlas network access for the backend. `PORT` is read from the environment (default 5000). Use a persistent Atlas database; no local filesystem persistence is used by production.

A multi-stage Dockerfile is included for deployment on a Node/container host such as Google Cloud Run. The generated React bundle is served by Express. If separating Firebase Hosting and backend services, plan a same-origin API reverse proxy and adapt the host-specific cookie forwarding configuration; this ZIP is not preconfigured for a specific Firebase project or Cloud Run service.

Do not expose Vite's development server to the internet. Before production, validate your server's exact proxy settings, Atlas user access, backups, billing terms and actual tariff, and implement any required organizational data/privacy policies. Perform a live test with your Atlas cluster and a fresh test database before using real tenant data.

## 8. Project structure

```
Vanniyan_Bungalow_MERN/
  client/                 React + Vite frontend and original logo
    public/logo.png
    src/main.jsx          React views, forms, navigation, invoices
    src/api.js            API requests / CSV downloads
    src/styles.css        Responsive design
  server/
    index.js              Express startup
    app.js                REST API, role checks, security middleware
    models.js             Mongoose schemas and indexes
    db.js                 MongoDB transactions and revision checks
    users.js              Account service and password handling
    config.js             Environment validation
    backup.js             Backup validation / legacy conversion
  shared/domain.js        Validated server-side business rules
  scripts/                DB initialization, admin setup, backup import
  tests/                  Domain, model and HTTP API tests
  .env.example             Safe connection template
  Dockerfile
  package.json
  package-lock.json
```

See API.md for endpoints and SECURITY.md for deployment considerations.

## Verification and limitations

`npm test` covers the business rules, model validation/index definitions, and authenticated Express endpoints using an in-memory test repository. `npm run build` verifies the production React bundle. The built React interface was also exercised in a local browser with a test-only in-memory repository: sign-in, meter reading, invoice generation, partial payment and invoice details all passed. No actual Atlas credentials were supplied; a live database connection and hosted deployment must be verified in your own account.

- Monthly bills are generated on demand, not automatically. One tenant/room invoice per billing month; no automatic rent proration, mid-month split or meter reset. The system prevents a new lease starting in the same billing month as a prior lease for a room.
- Existing bill totals, payments and billed meter readings cannot be removed/edited via the UI. Future correction / credit-note and payment reversal workflows require an explicit audited implementation.
- Rates are internally configured, not fetched from an electricity provider. Solar income is an estimate, not bank settlement.
- CSV export rather than native XLSX; PDF printing rather than a separate PDF rendering library.
- The initial database contains 14 vacant rooms with zero rent and no sample financial data.
