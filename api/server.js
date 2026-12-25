const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const {Pool} = require("pg");
const {rateLimit} = require("express-rate-limit");

const app = express();
app.set("trust proxy", "loopback");
const db = new Pool();
app.use(express.json());

const loginLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  skipSuccessfulRequests: true,
  message: {error: "Too many attempts. Try again in 15 minutes."},
});

app.post("/api/login", loginLimit, async (req, res) => {
  const {email, password} = req.body || {};
  if (typeof email !== "string" || typeof password !== "string") {
    return res.status(400).json({error: "Email and password required"});
  }
  const {rows} = await db.query("SELECT * FROM users WHERE email = $1", [email.toLowerCase()]);
  const user = rows[0];
  if (!user || !(await bcrypt.compare(password, user.password_hash))) {
    return res.status(401).json({error: "Wrong email or password"});
  }
  const token = jwt.sign(
      {uid: user.id, tenantId: user.tenant_id, role: user.role},
      process.env.JWT_SECRET, {expiresIn: "1h"});
  res.json({token, user: {uid: user.id, email: user.email, displayName: user.full_name, role: user.role}});
});

function requireAuth(req, res, next) {
  try {
    const token = (req.headers.authorization || "").replace("Bearer ", "");
    req.user = jwt.verify(token, process.env.JWT_SECRET);
    next();
  } catch {
    res.status(401).json({error: "Please log in"});
  }
}

app.get("/api/me", requireAuth, (req, res) => res.json(req.user));

require("./routes")(app, db, requireAuth);
require("./files")(app, db, requireAuth);

app.listen(4000, () => console.log("API on http://localhost:4000"));
