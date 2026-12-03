# AWS schema verification

Checked **2026-12-03 at 23:08 UTC** against the live `srca_db` database, connected as `query_editor_admin` through the local tunnel with certificate verification enabled.

**Result: no differences found** between AWS and a fresh, isolated PostgreSQL database built from `sql/test/base-schema.sql`, followed by every migration from `001` through `015` in filename order.

| Check | AWS | Rebuilt SQL | Differences |
| --- | ---: | ---: | ---: |
| Tables | 33 | 33 | 0 |
| Sequences | 21 | 21 | 0 |
| Columns, including types, nullability, defaults and identity settings | 269 | 269 | 0 |
| Constraints, including definitions and validation status | 119 | 119 | 0 |
| Indexes | 60 | 60 | 0 |
| Effective table permission checks for `srca_app` | 231 | 231 | 0 |
| Effective sequence permission checks for `srca_app` | 63 | 63 | 0 |
| Custom triggers / row security policies | 0 / 0 | 0 / 0 | 0 |

Migration 015 adds saved university reviews and is applied to AWS. The standalone migrations and combined deliverable both match the resulting live schema.

Migration 014 is also confirmed: `audit_event.details` is non-null JSONB with an empty-object default, both audit indexes match, and `srca_app` can SELECT and INSERT audit events but cannot UPDATE, DELETE or TRUNCATE them.

The AWS catalog queries ran in a read-only transaction. No application records were read or AWS schema/data changes made. The local comparison cluster was stopped afterward. AWS runs PostgreSQL 17.9; the local comparison used PostgreSQL 17.11. Constraint names and column ordering were excluded from comparison; constraint definitions were compared.

This verifies schema and effective table/sequence permissions, not lookup-row contents, application data, backups/restores, ownership, routines, database-wide grants, or deployment behavior. `docs/database/proposed-schema.sql` is a separate design proposal and was not treated as the deployed schema. The older `current-live-schema.md` remains a historical snapshot.

Detailed evidence: [schema-verification.json](schema-verification.json).

To repeat on Windows with PostgreSQL 17 installed and the database tunnel open:

```powershell
node scripts/verify-database-schema.js
```

The script uses `.env` for the live connection and creates a separate temporary local PostgreSQL cluster on loopback port 55439. It never applies migrations to AWS. Set `VERIFY_PG_BIN` if the PostgreSQL binaries are installed elsewhere. Temporary cluster files are retained in the system temp directory for inspection.
