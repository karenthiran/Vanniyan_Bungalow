# REST API

All routes are same-origin under /api. Except health and login, a valid session cookie is required. JSON errors have shape `{ "error": "message" }`. State-changing requests require application/json. The API returns 400 for invalid business data, 401 for authentication, 403 for permissions/origin, 409 for stale revision/duplicate, and 500 for unexpected server failures.

| Method | Path | Access |
|---|---|---|
| GET | /api/health | Public |
| POST | /api/auth/login | Public: email, password |
| GET | /api/auth/me | Signed in |
| POST | /api/auth/logout | Signed in |
| POST | /api/auth/password | Signed in: oldPassword, newPassword |
| GET | /api/state | Signed in: current normalized data + revision |
| PUT | /api/rooms/:roomId | Admin |
| POST | /api/rentals | Admin |
| PUT | /api/rentals/:rentalId | Admin |
| POST | /api/rentals/:rentalId/checkout | Admin |
| PUT | /api/meter-readings/:roomId/:month | Admin/staff |
| GET | /api/bills/preview?month=YYYY-MM | Admin |
| POST | /api/bills/generate | Admin |
| POST | /api/payments | Admin/staff |
| PUT | /api/solar/:month | Admin/staff |
| PUT | /api/settings | Admin |
| GET, POST | /api/admin/users | Admin |
| PUT | /api/admin/users/:id | Admin (staff targets only) |
| GET | /api/admin/activity | Admin |

Business mutations accept `{ revision: integer, input: object }`, where revision is the one returned by GET /api/state. Path parameters override matching input fields. The revision update and operational record updates commit together. On 409, fetch the state again before attempting the edit. The server determines invoice totals, payment balance, tenant snapshots and permission, never trusting calculated amounts from the frontend.

Example: PUT /api/meter-readings/1/2026-12
```json
{
  "revision": 4,
  "input": {
    "current": 2380.5,
    "date": "2026-12-27"
  }
}
```
Example: POST /api/bills/generate
```json
{
  "revision": 5,
  "input": { "month": "2026-12" }
}
```
Example: POST /api/payments
```json
{
  "revision": 6,
  "input": {
    "billId": "invoice-id-from-state",
    "amount": 10000,
    "date": "2026-12-27",
    "method": "Cash",
    "reference": "manual-receipt-number"
  }
}
```
