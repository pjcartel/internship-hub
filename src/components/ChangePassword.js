import { useState } from "react";
import { useAuth } from "../context/AuthContext";

const empty = { current: "", next: "", confirm: "" };

export default function ChangePassword() {
  const { token } = useAuth();
  const [form, setForm] = useState(empty);
  const [status, setStatus] = useState({ ok: false, text: "" });

  const submit = async (event) => {
    event.preventDefault();
    if (form.next !== form.confirm) {
      setStatus({ ok: false, text: "New passwords do not match." });
      return;
    }
    const res = await fetch("/api/password", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ current: form.current, next: form.next }),
    });
    const data = await res.json().catch(() => ({}));
    setStatus({ ok: res.ok, text: res.ok ? "Password changed." : data.error || "Request failed." });
    if (res.ok) setForm(empty);
  };

  const field = (name, label) => (
    <div className="field-group">
      <label htmlFor={`pw-${name}`}>{label}</label>
      <input id={`pw-${name}`} type="password" required minLength={name === "current" ? undefined : 8}
        autoComplete={name === "current" ? "current-password" : "new-password"}
        value={form[name]} onChange={(e) => setForm({ ...form, [name]: e.target.value })} />
    </div>
  );

  return (
    <section className="panel profile-panel" style={{marginTop: 18}}>
      <form className="profile-form" onSubmit={submit}>
        {field("current", "Current password")}
        {field("next", "New password")}
        {field("confirm", "Confirm new password")}
        {status.text && <p className={`${status.ok ? "form-success" : "form-error"} wide-field`}>{status.text}</p>}
        <button className="button primary" type="submit">Change password</button>
      </form>
    </section>
  );
}
