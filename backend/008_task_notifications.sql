-- Notify people when a task's status changes.
CREATE OR REPLACE FUNCTION notify_task_status() RETURNS trigger AS $$
BEGIN
  IF NEW.status = 'submitted' THEN
    INSERT INTO notifications (tenant_id, user_id, title, message, category)
    SELECT NEW.tenant_id, u.id, 'Work submitted',
           intern.full_name || ' submitted "' || NEW.title || '"', 'Task'
    FROM users u
    JOIN users intern ON intern.id = NEW.assigned_to AND intern.tenant_id = NEW.tenant_id
    WHERE u.tenant_id = NEW.tenant_id AND u.role IN ('admin', 'supervisor');
  ELSIF NEW.status = 'completed' THEN
    INSERT INTO notifications (tenant_id, user_id, title, message, category)
    VALUES (NEW.tenant_id, NEW.assigned_to, 'Task completed',
            '"' || NEW.title || '" was marked completed', 'Task');
  ELSIF OLD.status = 'submitted' AND NEW.status = 'in-progress' THEN
    INSERT INTO notifications (tenant_id, user_id, title, message, category)
    VALUES (NEW.tenant_id, NEW.assigned_to, 'Task sent back',
            '"' || NEW.title || '" needs more work', 'Task');
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS task_status_notification ON tasks;
CREATE TRIGGER task_status_notification
  AFTER UPDATE OF status ON tasks
  FOR EACH ROW WHEN (OLD.status IS DISTINCT FROM NEW.status)
  EXECUTE FUNCTION notify_task_status();
