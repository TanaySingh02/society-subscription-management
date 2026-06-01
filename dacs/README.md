# Design and Edge-Case Notes

This folder explains why the Society Subscription Management System is more
than a CRUD demo. The application models financial history, resident movement,
billing snapshots, authorization boundaries, and notification targeting as
separate concerns.

## Documents

- [EDGE_CASES.md](./EDGE_CASES.md): implemented safeguards and the scenarios
  represented by the development seed.
- [ARCHITECTURE.md](./ARCHITECTURE.md): design decisions, query strategy, and
  future improvements.

## Demo Data

Run the rerunnable development seed from the server directory:

```bash
npm run seed
```

All seeded users use the password `Demo@123`. The seed refuses to run when
`NODE_ENV=production` unless `--allow-production` is explicitly supplied.

For a fresh PostgreSQL or Neon database, apply
[`server/sql/schema.sql`](../server/sql/schema.sql) before running the seed.
