# Architecture and Future Readiness

## Why This Is Not Just CRUD

The system separates master data from transactional history:

| Concern | Mutable master data | Historical transaction |
| --- | --- | --- |
| Flat pricing | `subscription_plans.is_active` | `monthly_records.amount_due` |
| Occupancy | current `flat_assignments` row | closed assignment rows with dates |
| Collection state | monthly-record status | immutable payment rows |
| Reporting | none | queries over dues and approved payments |

This matters because a maintenance system must explain what happened in an old
month even after a tenant moves out or a price changes.

## Existing Optimization Choices

- Billing is generated with one set-based `INSERT ... SELECT`, not one query per
  flat.
- Duplicate monthly bills are prevented by the database conflict key.
- Reports use grouped SQL aggregation rather than loading rows into Node.js.
- Dashboard payloads use focused queries and return only required fields.
- Notification pushes are batched to respect Firebase multicast limits.
- Parameterized queries are used throughout the model layer.

## Recommended Database Constraints

The code expects these constraints to exist in PostgreSQL. Keep them in a
versioned migration when migrations are added:

```sql
CREATE UNIQUE INDEX monthly_records_flat_period_uq
  ON monthly_records (flat_id, month, year);

CREATE UNIQUE INDEX payments_monthly_record_uq
  ON payments (monthly_record_id);

CREATE UNIQUE INDEX flats_block_number_uq
  ON flats (block, flat_number);

CREATE UNIQUE INDEX flat_assignments_one_current_flat_uq
  ON flat_assignments (flat_id)
  WHERE is_current = true;

CREATE UNIQUE INDEX flat_assignments_one_current_user_uq
  ON flat_assignments (user_id)
  WHERE is_current = true;
```

## Honest Current Limitations

- Database migrations are not committed yet. The schema should be versioned so
  a new environment can be created reproducibly.
- Admin JWT middleware verifies the token but does not reload the user role or
  active status on every request. Add a database-backed authorization check or
  short token lifetime if immediate revocation is required.
- The assignment model closes existing rows transactionally, but database
  partial unique indexes are still important for concurrent admin requests.
- Payment records are never deleted by the API, but production-grade audit
  trails should also restrict direct database deletes and record reversals as
  separate entries.
- Device-token saving exists as a route module but still needs authenticated
  mounting and token upsert behavior before production push registration.
- Notification read state is stored per recipient, but a resident read endpoint
  has not been added yet.

## Practical Next Steps

1. Add versioned SQL migrations with foreign keys, checks, and the indexes above.
2. Add integration tests for duplicate billing, concurrent payment attempts,
   resident authorization, plan versioning, and assignment moves.
3. Add audit metadata such as `created_by`, reversal records, and admin action
   logs.
4. Add pagination for payment history and notifications as data volume grows.
