CREATE UNIQUE INDEX IF NOT EXISTS tasks_tenant_id_id ON tasks (tenant_id, id);

CREATE TABLE IF NOT EXISTS task_files (
  id          SERIAL PRIMARY KEY,
  tenant_id   INTEGER NOT NULL,
  task_id     INTEGER NOT NULL,
  uploaded_by INTEGER NOT NULL,
  name        TEXT NOT NULL,
  data        BYTEA NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (tenant_id, task_id) REFERENCES tasks (tenant_id, id) ON DELETE CASCADE,
  FOREIGN KEY (tenant_id, uploaded_by) REFERENCES users (tenant_id, id)
);
