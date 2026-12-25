import { useCallback, useEffect, useState } from "react";
import { useAuth } from "../context/AuthContext";
import FileViewer, { canView } from "./FileViewer";

export default function TaskFiles({ task }) {
  const { token, role } = useAuth();
  const [files, setFiles] = useState([]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [viewing, setViewing] = useState(null);
  const close = useCallback(() => setViewing(null), []);
  const locked = role === "intern" && task.status === "completed";

  const call = useCallback(async (url, options = {}) => {
    const res = await fetch(url, {
      ...options,
      headers: { Authorization: `Bearer ${token}`, ...options.headers },
    });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body.error || "Something went wrong");
    }
    return res;
  }, [token]);

  const load = useCallback(async () => {
    try {
      const res = await call(`/api/tasks/${task.id}/files`);
      setFiles(await res.json());
    } catch (err) {
      setMessage(err.message);
    }
  }, [call, task.id]);

  useEffect(() => {
    load();
  }, [load]);

  const run = async (action) => {
    setMessage("");
    setBusy(true);
    try {
      await action();
    } catch (err) {
      setMessage(err.message);
    }
    setBusy(false);
  };

  const upload = (event) => {
    const input = event.target;
    const file = input.files[0];
    if (!file) return;
    run(async () => {
      if (file.size > 5 * 1024 * 1024) throw new Error("File is larger than 5 MB");
      await call(`/api/tasks/${task.id}/files?name=${encodeURIComponent(file.name)}`, {
        method: "POST",
        headers: { "Content-Type": "application/octet-stream" },
        body: file,
      });
      await load();
    });
    input.value = "";
  };

  const download = (file) => run(async () => {
    const res = await call(`/api/files/${file.id}`);
    const url = URL.createObjectURL(await res.blob());
    const link = document.createElement("a");
    link.href = url;
    link.download = file.name;
    link.click();
    URL.revokeObjectURL(url);
  });

  const open = (file) => {
    if (!canView(file.name)) {
      download(file);
      return;
    }
    run(async () => {
      const res = await call(`/api/files/${file.id}`);
      setViewing({ name: file.name, blob: await res.blob() });
    });
  };

  const remove = (file) => {
    if (!window.confirm(`Remove ${file.name}?`)) return;
    run(async () => {
      await call(`/api/files/${file.id}`, { method: "DELETE" });
      await load();
    });
  };

  return (
    <div style={{ marginTop: 10 }}>
      {files.map((file) => (
        <div key={file.id} style={{ display: "flex", gap: 10, alignItems: "center", marginBottom: 6 }}>
          <button type="button" className="button secondary" onClick={() => open(file)}>{file.name}</button>
          <small>{Math.ceil(file.size / 1024)} KB</small>
          {!locked && <button type="button" className="button secondary" onClick={() => remove(file)}>Remove</button>}
        </div>
      ))}
      {!locked && (
        <label>
          Attach a document or photo (max 5 MB){" "}
          <input type="file" disabled={busy} onChange={upload}
            accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.jpg,.jpeg,.png,.webp" />
        </label>
      )}
      {viewing && <FileViewer file={viewing} onClose={close} />}
      {message && <p className="form-error" role="alert">{message}</p>}
    </div>
  );
}
