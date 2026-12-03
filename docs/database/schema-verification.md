# AWS schema verification

Checked **2026-12-03 at 23:54 UTC** against the live `srca_db` database, connected as `query_editor_admin` through the local tunnel with certificate verification enabled.

**Result: no differences found** between AWS and a fresh, isolated PostgreSQL database built from `sql/srca-complete-schema.sql`, containing the base schema and migrations `001` through `016`.

| Check | AWS | Rebuilt SQL | Differences |
| --- | ---: | ---: | ---: |
| Tables | 34 | 34 | 0 |
| Sequences | 22 | 22 | 0 |
| Columns, including types, nullability, defaults and identity settings | 286 | 286 | 0 |
| Constraints, including definitions and validation status | 128 | 128 | 0 |
| Indexes | 62 | 62 | 0 |
| Effective table permission checks for `srca_app` | 238 | 238 | 0 |
| Effective sequence permission checks for `srca_app` | 66 | 66 | 0 |
| Custom triggers / row security policies | 0 / 0 | 0 / 0 | 0 |

Migration 016 adds the persistent register for 33 existing website photos and is applied to AWS. The combined deliverable matches the resulting live schema. Migration 015 (saved university reviews) is also applied.

Migration 014 is also confirmed: `audit_event.details` is non-null JSONB with an empty-object default, both audit indexes match, and `srca_app` can SELECT and INSERT audit events but cannot UPDATE, DELETE or TRUNCATE them.

The AWS catalog queries ran in a read-only transaction. No application records were read or AWS schema/data changes made. The local comparison cluster was stopped afterward. AWS runs PostgreSQL 17.9; the local comparison used PostgreSQL 17.11. Constraint names and column ordering were excluded from comparison; constraint definitions were compared.

This verifies schema and effective table/sequence permissions, not lookup-row contents, application data, backups/restores, ownership, routines, database-wide grants, or deployment behavior. `docs/database/proposed-schema.sql` is a separate design proposal and was not treated as the deployed schema. The older `current-live-schema.md` remains a historical snapshot.

Current evidence: [combined-schema-verification.json](combined-schema-verification.json). The previous source-by-source check through migration 015 is retained in [schema-verification.json](schema-verification.json).

To repeat on Windows with PostgreSQL 17 installed and the database tunnel open:

```powershell
node scripts/verify-database-schema.js
```

The script uses `.env` for the live connection and creates a separate temporary local PostgreSQL cluster on loopback port 55439. It never applies migrations to AWS. Set `VERIFY_PG_BIN` if the PostgreSQL binaries are installed elsewhere. Temporary cluster files are retained in the system temp directory for inspection.
