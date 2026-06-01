# Edge Cases Handled

## Authentication and Roles

- Public registration always creates a `resident` with `pending` status.
  Residents cannot self-register as admins.
- Resident login rejects inactive accounts and accounts that have not yet been
  approved by an admin.
- Admin and resident routes use separate cookies and middleware.
- Profile updates validate names, phone numbers, and password length.

## Flats and Assignment History

- Flats are soft-deleted with `is_active=false` so historical dues and payments
  remain queryable.
- Assigning a resident happens in a transaction.
- A new assignment closes the flat's previous current assignment and the
  resident's previous current assignment by setting `is_current=false` and an
  `end_date`.
- Only active flats, active users, and users with the `resident` role can be
  assigned.
- The assignment role is normalized and limited to `owner` or `tenant`.

## Subscription Plans and Monthly Billing

- A price change creates a new plan row instead of mutating the old plan.
- Only the active plan version can be updated. Updating stale history is
  rejected.
- Monthly dues copy the plan price into `monthly_records.amount_due`. Historical
  dues do not change when future plan prices change.
- Monthly generation uses `ON CONFLICT (flat_id, month, year) DO NOTHING`, so
  rerunning generation does not duplicate bills.
- Future months cannot be generated.
- Flats created after the first day of a billing month begin billing next month.
- Soft-deleted flats are excluded from new billing runs.

## Payments and Reports

- Payments are inserted together with the monthly-record status update inside a
  database transaction.
- The amount is taken from the bill snapshot, not trusted from client input.
- Duplicate payment attempts are rejected in the service and translated from
  PostgreSQL unique-constraint failures for concurrent requests.
- A due with a payment row cannot be marked unpaid.
- Resident payment access is scoped through the resident's current flat, so one
  resident cannot pay or inspect another flat's bills.
- Reports are derived from monthly records and approved payments instead of
  storing summary totals that can drift out of sync.

## Notifications

- Notifications can target all active residents, one active resident, or
  residents with pending dues.
- Duplicate resident IDs and device tokens are removed before push dispatch.
- Firebase multicast calls are split into batches of 500.
- A push-delivery failure does not erase the database notification.

## Seed Scenarios

The development seed deliberately includes:

- an approved admin;
- approved owners and tenants with current flat assignments;
- an unassigned pending resident who cannot log in yet;
- an inactive rejected resident;
- an inactive flat excluded from current billing;
- a former tenant assignment with an end date;
- an inactive historical `2bhk` plan and a newer active price;
- paid and pending dues across the current month and two previous months;
- cash, UPI, and online payments;
- resident-specific notifications.
