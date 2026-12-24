const bcrypt = require("bcryptjs");

module.exports = (app, db, requireAuth) => {
  app.post("/api/users", requireAuth, async (req, res) => {
    if (req.user.role !== "admin") return res.status(403).json({error: "Admins only"});
    const {email, password, fullName, role} = req.body || {};
    if (typeof email !== "string" || typeof password !== "string" || password.length < 8 ||
        !fullName || !["supervisor", "intern"].includes(role)) {
      return res.status(400).json({error: "Invalid user details"});
    }
    const {rows} = await db.query(
        "INSERT INTO users (tenant_id, email, password_hash, full_name, role) " +
        "VALUES ($1,$2,$3,$4,$5) ON CONFLICT (email) DO NOTHING RETURNING id, email, role",
        [req.user.tenantId, email.toLowerCase(), await bcrypt.hash(password, 12), fullName, role]);
    if (!rows[0]) return res.status(409).json({error: "Email already used"});
    res.status(201).json(rows[0]);
  });

  app.post("/api/tasks", requireAuth, async (req, res) => {
    if (req.user.role === "intern") return res.status(403).json({error: "Not allowed"});
    const {title, assignedTo} = req.body || {};
    if (!title || !Number.isInteger(assignedTo)) {
      return res.status(400).json({error: "Title and assignedTo required"});
    }
    try {
      const {rows} = await db.query(
          "INSERT INTO tasks (tenant_id, assigned_to, title) VALUES ($1,$2,$3) RETURNING *",
          [req.user.tenantId, assignedTo, title]);
      res.status(201).json(rows[0]);
    } catch (err) {
      if (err.code !== "23503") throw err;
      res.status(400).json({error: "No such user in your company"});
    }
  });

  app.get("/api/tasks", requireAuth, async (req, res) => {
    const {tenantId, uid, role} = req.user;
    const {rows} = await db.query(
        "SELECT * FROM tasks WHERE tenant_id = $1 AND ($2 OR assigned_to = $3) ORDER BY id",
        [tenantId, role !== "intern", uid]);
    res.json(rows);
  });
};
