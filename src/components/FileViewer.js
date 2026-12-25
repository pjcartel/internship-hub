import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

const IMAGES = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp" };
const extension = (name) => name.split(".").pop().toLowerCase();

export const canView = (name) => ["pdf", "txt", "docx", ...Object.keys(IMAGES)].includes(extension(name));

async function prepare({ name, blob }) {
  const type = extension(name);
  if (IMAGES[type]) {
    return { kind: "image", url: URL.createObjectURL(new Blob([blob], { type: IMAGES[type] })) };
  }
  if (type === "pdf") {
    return { kind: "pdf", url: URL.createObjectURL(new Blob([blob], { type: "application/pdf" })) };
  }
  if (type === "txt") {
    return { kind: "text", text: await blob.text() };
  }
  const { renderAsync } = await import("docx-preview");
  const body = document.createElement("div");
  const styles = document.createElement("div");
  await renderAsync(blob, body, styles, { useBase64URL: true });
  // Shown in a sandboxed frame below, so nothing inside an uploaded document can run.
  return { kind: "docx", html: '<meta charset="utf-8">' + styles.innerHTML + body.innerHTML };
}

export default function FileViewer({ file, onClose }) {
  const [view, setView] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let url;
    let closed = false;
    prepare(file)
      .then((result) => {
        url = result.url;
        if (closed) {
          if (url) URL.revokeObjectURL(url);
          return;
        }
        setView(result);
      })
      .catch(() => setError("This file couldn't be shown. Use Download instead."));
    return () => {
      closed = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [file]);

  useEffect(() => {
    const onKey = (event) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const download = () => {
    const url = URL.createObjectURL(file.blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = file.name;
    link.click();
    URL.revokeObjectURL(url);
  };

  const fill = { width: "100%", height: "100%", border: 0, background: "#fff" };

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={file.name}
      style={{ position: "fixed", inset: 0, zIndex: 1000, background: "rgba(0,0,0,0.65)", padding: 24, display: "flex" }}>
      <div style={{ flex: 1, minWidth: 0, background: "#fff", borderRadius: 8, display: "flex", flexDirection: "column", overflow: "hidden" }}>
        <div style={{ display: "flex", gap: 10, alignItems: "center", padding: 12 }}>
          <strong style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{file.name}</strong>
          <button type="button" className="button secondary" onClick={download}>Download</button>
          <button type="button" className="button secondary" onClick={onClose}>Close</button>
        </div>
        <div style={{ flex: 1, minHeight: 0, overflow: "auto", background: "#eee" }}>
          {error && <p className="form-error" style={{ padding: 20 }}>{error}</p>}
          {!error && !view && <p style={{ padding: 20 }}>Opening...</p>}
          {view?.kind === "image" && (
            <img src={view.url} alt={file.name} style={{ display: "block", margin: "auto", maxWidth: "100%" }} />
          )}
          {view?.kind === "pdf" && <iframe title={file.name} src={view.url} style={fill} />}
          {view?.kind === "text" && <pre style={{ margin: 0, padding: 20, whiteSpace: "pre-wrap" }}>{view.text}</pre>}
          {view?.kind === "docx" && <iframe title={file.name} sandbox="" srcDoc={view.html} style={fill} />}
        </div>
      </div>
    </div>,
    document.body
  );
}
