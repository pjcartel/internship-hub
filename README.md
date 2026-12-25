# Internship Hub

A web app for managing interns and trainees: tasks, feedback, resources and notifications, with each institution's data kept separate.

## Features

| Role | Can do |
| --- | --- |
| Admin | Manage users and roles, plus everything a supervisor can |
| Supervisor | Assign tasks, give feedback, share resources, view analytics |
| Intern | Submit work, read feedback and resources, edit own profile |

## Tech stack

React, Node.js, Express, PostgreSQL, JWT login, bcrypt password hashing, Chart.js

## Setup

Requires Node.js 22 and PostgreSQL.

### 1. Database

```bash
sudo -u postgres createuser --pwprompt intern_app
sudo -u postgres createdb -O intern_app internship
for f in backend/schema.sql backend/0*.sql; do
  psql -h localhost -U intern_app -d internship -f "$f"
done
```

### 2. API

Create `api/.env` (never commit it):

```
PGHOST=localhost
PGUSER=intern_app
PGDATABASE=internship
PGPASSWORD=your-database-password
JWT_SECRET=a-long-random-string
```

Install, create the first admin (`admin@demo.test`) and start:

```bash
cd api
npm install
ADMIN_PASSWORD='choose-a-strong-password' node --env-file=.env seed.js
node --env-file=.env server.js
```

### 3. Web app

In a second terminal, from the project root:

```bash
npm install
npm start
```

Open http://localhost:3000.

## Current limitations

- Runs locally; not yet prepared for production hosting
- Resources store links and file names, not uploaded files
- No password reset or institution sign-up
- No rate limiting on login
- The login token is kept in localStorage
- No automated tests
