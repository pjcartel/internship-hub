import { useAuth } from "../context/AuthContext";

export default function TaskActions({ task, onChange }) {
  const { role } = useAuth();
  const set = (status) => onChange(task.id, { status });
  const style = { display: "flex", gap: 10, alignItems: "center", margin: "10px 0 20px" };

  if (task.status === "completed") {
    return <div style={style}><small>Completed</small></div>;
  }

  if (role === "intern") {
    return (
      <div style={style}>
        {task.status === "submitted" ? (
          <small>Submitted, waiting for review</small>
        ) : (
          <button type="button" className="button primary"
            onClick={() => window.confirm("Submit this task for review?") && set("submitted")}>
            Submit work
          </button>
        )}
      </div>
    );
  }

  if (task.status !== "submitted") return null;

  return (
    <div style={style}>
      <button type="button" className="button primary" onClick={() => set("completed")}>Mark completed</button>
      <button type="button" className="button secondary" onClick={() => set("in-progress")}>Send back</button>
    </div>
  );
}
