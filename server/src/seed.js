import bcrypt from "bcrypt";
import pool from "./db/pool.js";

const DEMO_PASSWORD = "Demo@123";
const DEFAULT_ADMIN_EMAIL = "admin@society.test";

const getArgValue = (name) => {
  const prefix = `--${name}=`;
  const arg = process.argv.find((value) => value.startsWith(prefix));
  return arg ? arg.slice(prefix.length) : "";
};

const normalizeEmail = (email) =>
  String(email || "")
    .trim()
    .toLowerCase();

const getSeedAdminEmail = () => {
  const email = normalizeEmail(
    getArgValue("admin-email") ||
      process.env.SEED_ADMIN_EMAIL ||
      process.env.ADMIN_EMAIL ||
      DEFAULT_ADMIN_EMAIL,
  );

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error("Seed admin email must be a valid email address.");
  }

  return email;
};

const monthOffset = (offset) => {
  const date = new Date();
  date.setDate(1);
  date.setMonth(date.getMonth() + offset);
  return { month: date.getMonth() + 1, year: date.getFullYear() };
};

const periodKey = ({ month, year }) => `${year}-${String(month).padStart(2, "0")}`;

const ensureUser = async (client, user, passwordHash) => {
  const result = await client.query(
    `INSERT INTO users
       (name, email, phone, password_hash, role, status, is_active)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     ON CONFLICT (email) DO UPDATE SET
       name = EXCLUDED.name,
       phone = EXCLUDED.phone,
       password_hash = EXCLUDED.password_hash,
       role = EXCLUDED.role,
       status = EXCLUDED.status,
       is_active = EXCLUDED.is_active
     RETURNING id, name, email, role, status, is_active`,
    [
      user.name,
      normalizeEmail(user.email),
      user.phone,
      passwordHash,
      user.role,
      user.status,
      user.is_active,
    ],
  );
  return result.rows[0];
};

const ensureFlat = async (client, flat) => {
  const existing = await client.query(
    `SELECT id
     FROM flats
     WHERE flat_number = $1 AND block = $2`,
    [flat.flat_number, flat.block],
  );

  if (existing.rowCount) {
    const updated = await client.query(
      `UPDATE flats
       SET floor = $2, flattype = $3, is_active = $4
       WHERE id = $1
       RETURNING id, flat_number, block, flattype, is_active`,
      [existing.rows[0].id, flat.floor, flat.flattype, flat.is_active],
    );
    return updated.rows[0];
  }

  const inserted = await client.query(
    `INSERT INTO flats (flat_number, block, floor, flattype, is_active)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id, flat_number, block, flattype, is_active`,
    [flat.flat_number, flat.block, flat.floor, flat.flattype, flat.is_active],
  );
  return inserted.rows[0];
};

const ensurePlanVersion = async (client, flatType, monthlyCost, isActive) => {
  if (isActive) {
    await client.query(
      `UPDATE subscription_plans
       SET is_active = false
       WHERE flat_type = $1 AND is_active = true`,
      [flatType],
    );
  }

  const existing = await client.query(
    `SELECT id
     FROM subscription_plans
     WHERE flat_type = $1 AND monthly_cost = $2
     ORDER BY id DESC
     LIMIT 1`,
    [flatType, monthlyCost],
  );

  if (existing.rowCount) {
    const updated = await client.query(
      `UPDATE subscription_plans
       SET is_active = $2
       WHERE id = $1
       RETURNING id, flat_type, monthly_cost, is_active`,
      [existing.rows[0].id, isActive],
    );
    return updated.rows[0];
  }

  const inserted = await client.query(
    `INSERT INTO subscription_plans (flat_type, monthly_cost, is_active)
     VALUES ($1, $2, $3)
     RETURNING id, flat_type, monthly_cost, is_active`,
    [flatType, monthlyCost, isActive],
  );
  return inserted.rows[0];
};

const ensureAssignment = async (
  client,
  { flatId, userId, role, startDate, endDate = null, isCurrent = false },
) => {
  if (isCurrent) {
    await client.query(
      `UPDATE flat_assignments
       SET is_current = false, end_date = COALESCE(end_date, NOW())
       WHERE is_current = true AND (flat_id = $1 OR user_id = $2)`,
      [flatId, userId],
    );
  }

  const existing = await client.query(
    `SELECT id
     FROM flat_assignments
     WHERE flat_id = $1 AND user_id = $2 AND start_date::date = $3::date
     ORDER BY id DESC
     LIMIT 1`,
    [flatId, userId, startDate],
  );

  if (existing.rowCount) {
    await client.query(
      `UPDATE flat_assignments
       SET role = $2, start_date = $3, end_date = $4, is_current = $5
       WHERE id = $1`,
      [existing.rows[0].id, role, startDate, endDate, isCurrent],
    );
    return;
  }

  await client.query(
    `INSERT INTO flat_assignments
       (flat_id, user_id, role, start_date, end_date, is_current)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [flatId, userId, role, startDate, endDate, isCurrent],
  );
};

const ensureMonthlyRecord = async (client, flatId, planId, period, amountDue) => {
  const result = await client.query(
    `INSERT INTO monthly_records
       (flat_id, plan_id, month, year, amount_due, status)
     VALUES ($1, $2, $3, $4, $5, 'pending')
     ON CONFLICT (flat_id, month, year) DO UPDATE SET
       plan_id = EXCLUDED.plan_id,
       amount_due = EXCLUDED.amount_due
     RETURNING id, flat_id, month, year, amount_due, status`,
    [flatId, planId, period.month, period.year, amountDue],
  );
  return result.rows[0];
};

const ensurePayment = async (client, recordId, userId, amount, mode, transactionId) => {
  const existing = await client.query(
    "SELECT id FROM payments WHERE monthly_record_id = $1",
    [recordId],
  );

  if (!existing.rowCount) {
    await client.query(
      `INSERT INTO payments
         (monthly_record_id, paid_by_user_id, amount, payment_mode, status, transaction_id)
       VALUES ($1, $2, $3, $4, 'approved', $5)`,
      [recordId, userId, amount, mode, transactionId],
    );
  }

  await client.query(
    "UPDATE monthly_records SET status = 'paid' WHERE id = $1",
    [recordId],
  );
};

const run = async () => {
  if (process.env.NODE_ENV === "production" && !process.argv.includes("--allow-production")) {
    throw new Error("Refusing to seed production. Pass --allow-production only if intentional.");
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);
    const seedAdminEmail = getSeedAdminEmail();

    const userRows = [
      ["admin", "Society Admin", seedAdminEmail, "9876500000", "admin", "approved", true],
      ["asha", "Asha Mehta", "asha@society.test", "9876500001", "resident", "approved", true],
      ["rohan", "Rohan Shah", "rohan@society.test", "9876500002", "resident", "approved", true],
      ["meera", "Meera Iyer", "meera@society.test", "9876500003", "resident", "approved", true],
      ["arjun", "Arjun Nair", "arjun@society.test", "9876500004", "resident", "approved", true],
      ["devika", "Devika Rao", "devika@society.test", "9876500005", "resident", "approved", true],
      ["kavya", "Kavya Singh", "kavya@society.test", "9876500006", "resident", "approved", true],
      ["nikhil", "Nikhil Jain", "nikhil@society.test", "9876500007", "resident", "pending", true],
      ["inactive", "Inactive Resident", "inactive@society.test", "9876500008", "resident", "rejected", false],
    ];
    const users = {};
    for (const [key, name, email, phone, role, status, is_active] of userRows) {
      users[key] = await ensureUser(
        client,
        { name, email, phone, role, status, is_active },
        passwordHash,
      );
    }

    const flatRows = [
      ["a101", "101", "A", 1, "1bhk", true],
      ["a102", "102", "A", 1, "2bhk", true],
      ["a103", "103", "A", 1, "1bhk", true],
      ["b201", "201", "B", 2, "2bhk", true],
      ["b202", "202", "B", 2, "3bhk", true],
      ["c301", "301", "C", 3, "3bhk", true],
      ["c404", "404", "C", 4, "2bhk", false],
    ];
    const flats = {};
    for (const [key, flat_number, block, floor, flattype, is_active] of flatRows) {
      flats[key] = await ensureFlat(client, { flat_number, block, floor, flattype, is_active });
    }

    const historical2bhk = await ensurePlanVersion(client, "2bhk", 2800, false);
    const plans = {
      "1bhk": await ensurePlanVersion(client, "1bhk", 2200, true),
      "2bhk": await ensurePlanVersion(client, "2bhk", 3200, true),
      "3bhk": await ensurePlanVersion(client, "3bhk", 4200, true),
    };

    await ensureAssignment(client, {
      flatId: flats.a102.id,
      userId: users.kavya.id,
      role: "tenant",
      startDate: "2025-01-01",
      endDate: "2025-12-31",
    });
    const currentAssignments = [
      ["a101", "asha", "owner"],
      ["a102", "rohan", "tenant"],
      ["b201", "meera", "owner"],
      ["b202", "arjun", "tenant"],
      ["c301", "devika", "owner"],
    ];
    for (const [flatKey, userKey, role] of currentAssignments) {
      await ensureAssignment(client, {
        flatId: flats[flatKey].id,
        userId: users[userKey].id,
        role,
        startDate: "2026-01-01",
        isCurrent: true,
      });
    }

    const periods = [monthOffset(-2), monthOffset(-1), monthOffset(0)];
    const activeFlats = flatRows.filter((row) => row[5]).map((row) => flats[row[0]]);
    const records = new Map();
    for (const period of periods) {
      for (const flat of activeFlats) {
        const plan = plans[flat.flattype];
        const record = await ensureMonthlyRecord(
          client,
          flat.id,
          plan.id,
          period,
          Number(plan.monthly_cost),
        );
        records.set(`${flat.id}:${periodKey(period)}`, record);
      }
    }

    const paidScenarios = [
      [-2, "a101", "asha", "cash"],
      [-2, "a102", "rohan", "upi"],
      [-2, "b201", "meera", "online"],
      [-2, "b202", "arjun", "upi"],
      [-2, "c301", "devika", "cash"],
      [-1, "a101", "asha", "online"],
      [-1, "a102", "rohan", "upi"],
      [-1, "b201", "meera", "cash"],
      [0, "a101", "asha", "online"],
    ];
    for (const [offset, flatKey, userKey, mode] of paidScenarios) {
      const period = monthOffset(offset);
      const record = records.get(`${flats[flatKey].id}:${periodKey(period)}`);
      await ensurePayment(
        client,
        record.id,
        users[userKey].id,
        record.amount_due,
        mode,
        `SEED-${flatKey.toUpperCase()}-${periodKey(period)}-${mode.toUpperCase()}`,
      );
    }

    await client.query("DELETE FROM notifications WHERE title LIKE '[Seed]%'");
    const notifications = [
      [users.asha.id, "[Seed] Welcome", "Your resident portal is ready."],
      [users.rohan.id, "[Seed] Maintenance reminder", "Please review your pending maintenance dues."],
      [users.meera.id, "[Seed] Society update", "The common-area inspection is scheduled this weekend."],
    ];
    for (const [userId, title, message] of notifications) {
      await client.query(
        `INSERT INTO notifications
           (users_id, title, message, created_by_admin_id, is_read, sent_at)
         VALUES ($1, $2, $3, $4, false, NOW())`,
        [userId, title, message, users.admin.id],
      );
    }

    await client.query("COMMIT");
    console.log("Seed complete.");
    console.log(`Seeded admin email: ${seedAdminEmail}`);
    if (seedAdminEmail === DEFAULT_ADMIN_EMAIL) {
      console.log("Set SEED_ADMIN_EMAIL in server/.env or pass --admin-email=you@gmail.com to seed your Google admin.");
    }
    console.log(`Demo password for seeded users: ${DEMO_PASSWORD}`);
    console.log(`Created sample periods: ${periods.map(periodKey).join(", ")}`);
    console.log(`Historical 2bhk plan retained as inactive: ${historical2bhk.monthly_cost}`);
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};

run()
  .catch((error) => {
    console.error("Seed failed:", error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
