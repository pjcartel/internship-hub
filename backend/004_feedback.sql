CREATE UNIQUE INDEX IF NOT EXISTS tasks_tenant_id_id ON tasks (tenant_id, id);

CREATE TABLE IF NOT EXISTS feedback (
  id         SERIAL PRIMARY KEY,
  tenant_id  INTEGER NOT NULL,
  task_id    INTEGER NOT NULL,
  author_id  INTEGER NOT NULL,
  comment    TEXT NOT NULL,
  rating     INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (tenant_id, task_id) REFERENCES tasks (tenant_id, id),
  FOREIGN KEY (tenant_id, author_id) REFERENCES users (tenant_id, id)
);
