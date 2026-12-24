const bcrypt = require("bcryptjs");
const {Client} = require("pg");

(async () => {
  const db = new Client();
  await db.connect();
  const t = await db.query(
      "INSERT INTO tenants (name) VALUES ('Demo Co') " +
      "ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name RETURNING id");
  await db.query(
      "INSERT INTO users (tenant_id, email, password_hash, full_name, role) " +
      "VALUES ($1, 'admin@demo.test', $2, 'Demo Admin', 'admin')",
      [t.rows[0].id, await bcrypt.hash(process.env.ADMIN_PASSWORD, 12)]);
  await db.end();
  console.log("Admin created");
})();
