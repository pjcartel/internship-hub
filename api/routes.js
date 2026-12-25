const bcrypt = require("bcryptjs");
const {rateLimit} = require("express-rate-limit");

const TASKS = `SELECT t.id::text AS id, t.title, t.description, t.status, t.priority,
  t.submission, t.assigned_to::text AS "assignedToUid", u.email AS "assignedTo",
  COALESCE(to_char(t.deadline, 'YYYY-MM-DD'), '') AS deadline, t.created_at AS "createdAt"
  FROM tasks t JOIN users u ON u.id = t.assigned_to AND u.tenant_id = t.tenant_id`;

module.exports = (app, db, requireAuth) => {
  const notify = (tenantId, userId, title, message, category) => db.query(
      `INSERT INTO notifications (tenant_id, user_id, title, message, category)
       SELECT tenant_id, id, $3, $4, $5 FROM users
       WHERE tenant_id = $1 AND ($2::int IS NULL OR id = $2)`,
      [tenantId, userId, title, message, category]);

  app.get("/api/notifications", requireAuth, async (req, res) => {
    const {rows} = await db.query(
        `SELECT id::text AS id, title, message, category, read, 'all' AS "recipientUid",
         created_at AS "createdAt" FROM notifications
         WHERE tenant_id = $1 AND user_id = $2 ORDER BY id DESC`,
        [req.user.tenantId, req.user.uid]);
    res.json(rows);
  });

  app.patch("/api/notifications/:id", requireAuth, async (req, res) => {
    await db.query("UPDATE notifications SET read = true WHERE id = $1 AND user_id = $2",
        [Number(req.params.id) || 0, req.user.uid]);
    res.json({ok: true});
  });

  app.delete("/api/notifications/:id", requireAuth, async (req, res) => {
    await db.query("DELETE FROM notifications WHERE id = $1 AND user_id = $2",
        [Number(req.params.id) || 0, req.user.uid]);
    res.json({ok: true});
  });

  app.get("/api/resources", requireAuth, async (req, res) => {
    const {rows} = await db.query(
        `SELECT id::text AS id, title, link, category, file_name AS "fileName",
         created_at AS "createdAt" FROM resources WHERE tenant_id = $1 ORDER BY id DESC`,
        [req.user.tenantId]);
    res.json(rows);
  });

  app.post("/api/resources", requireAuth, async (req, res) => {
    if (req.user.role === "intern") return res.status(403).json({error: "Not allowed"});
    const {title, link = "", category, fileName = ""} = req.body || {};
    if (!title || !category || (!link && !fileName) || (link && !/^https?:\/\//i.test(link))) {
      return res.status(400).json({error: "Title, category and a web link or file name required"});
    }
    await db.query(
        "INSERT INTO resources (tenant_id, title, link, category, file_name) VALUES ($1,$2,$3,$4,$5)",
        [req.user.tenantId, title, link, category, fileName]);
    await notify(req.user.tenantId, null, "Resource Published", `${title} was added.`, "Resource Updates");
    res.status(201).json({ok: true});
  });

  app.get("/api/users", requireAuth, async (req, res) => {
    if (req.user.role === "intern") return res.status(403).json({error: "Not allowed"});
    const {rows} = await db.query(
        `SELECT id::text AS uid, email, full_name AS "fullName", role, department
         FROM users WHERE tenant_id = $1 ORDER BY full_name`, [req.user.tenantId]);
    res.json(rows);
  });

  app.post("/api/users", requireAuth, async (req, res) => {
    if (req.user.role !== "admin") return res.status(403).json({error: "Admins only"});
    const {email, password, fullName, role, department = ""} = req.body || {};
    if (typeof email !== "string" || typeof password !== "string" || password.length < 8 ||
        !fullName || !["admin", "supervisor", "intern"].includes(role)) {
      return res.status(400).json({error: "Invalid user details"});
    }
    const {rows} = await db.query(
        "INSERT INTO users (tenant_id, email, password_hash, full_name, role, department) " +
        "VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (email) DO NOTHING RETURNING id, email, role",
        [req.user.tenantId, email.toLowerCase(), await bcrypt.hash(password, 12), fullName, role, department]);
    if (!rows[0]) return res.status(409).json({error: "Email already used"});
    res.status(201).json(rows[0]);
  });

  app.patch("/api/users/:id", requireAuth, async (req, res) => {
    const {role} = req.body || {};
    const id = Number(req.params.id) || 0;
    if (req.user.role !== "admin") return res.status(403).json({error: "Admins only"});
    if (id === req.user.uid) return res.status(400).json({error: "You cannot change your own role"});
    if (!["admin", "supervisor", "intern"].includes(role)) {
      return res.status(400).json({error: "Invalid role"});
    }
    const {rowCount} = await db.query(
        "UPDATE users SET role = $1 WHERE id = $2 AND tenant_id = $3", [role, id, req.user.tenantId]);
    if (!rowCount) return res.status(404).json({error: "User not found"});
    res.json({ok: true});
  });

  app.get("/api/feedback", requireAuth, async (req, res) => {
    const {tenantId, uid, role} = req.user;
    const {rows} = await db.query(
        `SELECT f.id::text AS id, f.task_id::text AS "taskId", f.comment, f.rating,
         f.created_at AS "createdAt" FROM feedback f
         JOIN tasks t ON t.id = f.task_id AND t.tenant_id = f.tenant_id
         WHERE f.tenant_id = $1 AND ($2 OR t.assigned_to = $3) ORDER BY f.id DESC`,
        [tenantId, role !== "intern", uid]);
    res.json(rows);
  });

  app.post("/api/feedback", requireAuth, async (req, res) => {
    if (req.user.role === "intern") return res.status(403).json({error: "Not allowed"});
    const {taskId, comment, rating} = req.body || {};
    if (typeof comment !== "string" || !comment.trim() ||
        !Number.isInteger(rating) || rating < 1 || rating > 5) {
      return res.status(400).json({error: "Comment and a rating of 1 to 5 required"});
    }
    const {rowCount} = await db.query(
        `INSERT INTO feedback (tenant_id, task_id, author_id, comment, rating)
         SELECT tenant_id, id, $3, $4, $5 FROM tasks WHERE tenant_id = $1 AND id = $2`,
        [req.user.tenantId, Number(taskId) || 0, req.user.uid, comment.trim(), rating]);
    if (!rowCount) return res.status(404).json({error: "Task not found"});
    const task = (await db.query("SELECT assigned_to, title FROM tasks WHERE tenant_id = $1 AND id = $2",
        [req.user.tenantId, Number(taskId)])).rows[0];
    await notify(req.user.tenantId, task.assigned_to, "Feedback Added", task.title, "Feedback Alerts");
    res.status(201).json({ok: true});
  });

  app.get("/api/profile", requireAuth, async (req, res) => {
    const {rows} = await db.query(
        `SELECT email, full_name AS "fullName", department, phone, bio
         FROM users WHERE id = $1 AND tenant_id = $2`, [req.user.uid, req.user.tenantId]);
    res.json(rows[0]);
  });

  app.patch("/api/profile", requireAuth, async (req, res) => {
    const {fullName, department = "", phone = "", bio = ""} = req.body || {};
    if (typeof fullName !== "string" || !fullName.trim()) {
      return res.status(400).json({error: "Full name is required"});
    }
    await db.query(
        `UPDATE users SET full_name = $1, department = $2, phone = $3, bio = $4
         WHERE id = $5 AND tenant_id = $6`,
        [fullName.trim(), department, phone, bio, req.user.uid, req.user.tenantId]);
    res.json({ok: true});
  });

  const passwordLimit = rateLimit({
    windowMs: 15 * 60 * 1000, limit: 5, skipSuccessfulRequests: true,
    message: {error: "Too many attempts. Try again in 15 minutes."},
  });

  app.post("/api/password", passwordLimit, requireAuth, async (req, res) => {
    const {current, next} = req.body || {};
    if (typeof current !== "string" || typeof next !== "string" || next.length < 8) {
      return res.status(400).json({error: "New password needs at least 8 characters"});
    }
    const {rows} = await db.query("SELECT password_hash FROM users WHERE id = $1 AND tenant_id = $2",
        [req.user.uid, req.user.tenantId]);
    if (!rows[0] || !(await bcrypt.compare(current, rows[0].password_hash))) {
      return res.status(400).json({error: "Current password is wrong"});
    }
    await db.query("UPDATE users SET password_hash = $1 WHERE id = $2 AND tenant_id = $3",
        [await bcrypt.hash(next, 12), req.user.uid, req.user.tenantId]);
    res.json({ok: true});
  });

  app.get("/api/tasks", requireAuth, async (req, res) => {
    const {tenantId, uid, role} = req.user;
    const {rows} = await db.query(
        `${TASKS} WHERE t.tenant_id = $1 AND ($2 OR t.assigned_to = $3) ORDER BY t.id`,
        [tenantId, role !== "intern", uid]);
    res.json(rows);
  });

  app.post("/api/tasks", requireAuth, async (req, res) => {
    if (req.user.role === "intern") return res.status(403).json({error: "Not allowed"});
    const {title, description = "", assignedToUid, deadline, priority = "Medium"} = req.body || {};
    if (!title || !Number.isInteger(Number(assignedToUid)) ||
        !["Low", "Medium", "High"].includes(priority) ||
        (deadline && !/^\d{4}-\d{2}-\d{2}$/.test(deadline))) {
      return res.status(400).json({error: "Invalid task details"});
    }
    const {rowCount} = await db.query(
        `INSERT INTO tasks (tenant_id, assigned_to, title, description, deadline, priority)
         SELECT tenant_id, id, $3, $4, $5, $6 FROM users
         WHERE tenant_id = $1 AND id = $2 AND role = 'intern'`,
        [req.user.tenantId, Number(assignedToUid), title, description, deadline || null, priority]);
    if (!rowCount) return res.status(400).json({error: "No such intern in your company"});
    await notify(req.user.tenantId, Number(assignedToUid), "New Task Assigned", title, "Task Alerts");
    res.status(201).json({ok: true});
  });

  app.patch("/api/tasks/:id", requireAuth, async (req, res) => {
    const {tenantId, uid, role} = req.user;
    const {submission, status} = req.body || {};
    const allowed = ["pending", "in-progress", "submitted"];
    if (role !== "intern") allowed.push("completed");
    if (typeof submission !== "string" || !allowed.includes(status)) {
      return res.status(400).json({error: "Invalid update"});
    }
    const {rowCount} = await db.query(
        `UPDATE tasks SET submission = $1, status = $2
         WHERE id = $3 AND tenant_id = $4 AND ($5 OR (assigned_to = $6 AND status <> 'completed'))`,
        [submission, status, Number(req.params.id) || 0, tenantId, role !== "intern", uid]);
    if (!rowCount) return res.status(404).json({error: "Task not found or locked"});
    res.json({ok: true});
  });
};
