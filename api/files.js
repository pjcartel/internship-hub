const express = require("express");

const ALLOWED = /\.(pdf|docx?|xlsx?|pptx?|txt|jpe?g|png|webp)$/i;
const MAX_FILES = 10;

module.exports = (app, db, requireAuth) => {
  // Interns reach only their own tasks; admins and supervisors reach any task in their tenant.
  const findTask = async (req, id) => {
    const {tenantId, uid, role} = req.user;
    const {rows} = await db.query(
        `SELECT id, status FROM tasks
         WHERE id = $1 AND tenant_id = $2 AND ($3 OR assigned_to = $4)`,
        [Number(id) || 0, tenantId, role !== "intern", uid]);
    return rows[0];
  };
  const locked = (req, task) => req.user.role === "intern" && task.status === "completed";

  app.get("/api/tasks/:id/files", requireAuth, async (req, res) => {
    const task = await findTask(req, req.params.id);
    if (!task) return res.status(404).json({error: "Task not found"});
    const {rows} = await db.query(
        `SELECT id, name, octet_length(data) AS size FROM task_files
         WHERE task_id = $1 AND tenant_id = $2 ORDER BY id`,
        [task.id, req.user.tenantId]);
    res.json(rows);
  });

  app.post("/api/tasks/:id/files", requireAuth,
      express.raw({type: "application/octet-stream", limit: "5mb"}),
      async (req, res) => {
        const task = await findTask(req, req.params.id);
        if (!task) return res.status(404).json({error: "Task not found"});
        if (locked(req, task)) return res.status(403).json({error: "Task is completed"});

        const name = String(req.query.name || "").replace(/[^\w .()-]/g, "_").slice(-100);
        if (!ALLOWED.test(name)) return res.status(400).json({error: "Only documents and photos are allowed"});
        if (!Buffer.isBuffer(req.body) || !req.body.length) return res.status(400).json({error: "File is empty"});

        const {rows} = await db.query("SELECT count(*)::int AS n FROM task_files WHERE task_id = $1", [task.id]);
        if (rows[0].n >= MAX_FILES) return res.status(400).json({error: "This task already has 10 files"});

        await db.query(
            `INSERT INTO task_files (tenant_id, task_id, uploaded_by, name, data)
             VALUES ($1, $2, $3, $4, $5)`,
            [req.user.tenantId, task.id, req.user.uid, name, req.body]);
        res.status(201).json({ok: true});
      });

  const findFile = async (req) => {
    const {rows} = await db.query(
        "SELECT id, task_id, uploaded_by, name, data FROM task_files WHERE id = $1 AND tenant_id = $2",
        [Number(req.params.id) || 0, req.user.tenantId]);
    const file = rows[0];
    const task = file && await findTask(req, file.task_id);
    return task ? {file, task} : null;
  };

  app.get("/api/files/:id", requireAuth, async (req, res) => {
    const found = await findFile(req);
    if (!found) return res.status(404).json({error: "File not found"});
    res.attachment(found.file.name);
    res.set("Content-Type", "application/octet-stream");
    res.set("X-Content-Type-Options", "nosniff");
    res.send(found.file.data);
  });

  app.delete("/api/files/:id", requireAuth, async (req, res) => {
    const found = await findFile(req);
    if (!found) return res.status(404).json({error: "File not found"});
    const {file, task} = found;
    if (req.user.role === "intern" && (file.uploaded_by !== req.user.uid || locked(req, task))) {
      return res.status(403).json({error: "You can't remove this file"});
    }
    await db.query("DELETE FROM task_files WHERE id = $1 AND tenant_id = $2", [file.id, req.user.tenantId]);
    res.json({ok: true});
  });

  app.use((err, req, res, next) => {
    if (err.type === "entity.too.large") return res.status(413).json({error: "File is larger than 5 MB"});
    next(err);
  });
};
