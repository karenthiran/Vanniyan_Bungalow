# Security & production checklist

- Keep your Atlas credentials and JWT signing secret strictly server-side. Use a database user restricted to this application's database.
- Use TLS/HTTPS in production. Configure COOKIE_SECURE=true; tokens are stored in HTTP-only, SameSite=Strict cookies, not localStorage.
- Set APP_ORIGIN to your actual externally visible HTTPS origin and trust only your host's known reverse proxy. Direct app hosting works on the same origin.
- Admin and staff accounts have separate capabilities enforced at the API. All staff can see operational business records; restrict account access to authorized personnel.
- Strong unique passwords; passwords are bcrypt-hashed. No default credentials, no public registration, and no login secrets in UI bundles.
- Configure reliable Atlas backups, secure backup storage, and regular reconciliation against your actual rent and utility records.
- Audit events record successful operational actions and account changes; not a complete tamper-proof or regulated ledger. Add independent retention/monitoring as required.
- Rate limits are in-process, appropriate for a small single-instance deployment. For multiple instances, use a shared rate-limit store or host-level security controls. Logout clears the browser cookie; a stolen token can remain valid until expiry or password/account revocation.
- Run dependency audits and integration tests in your environment. Restrict the network to the backend's egress IP or private endpoint.
- A live MongoDB Atlas transaction and database connectivity test are required before production. Test a fresh database, not live tenant data.
