import { createContext, useContext, useEffect, useState } from "react";

const AuthContext = createContext(null);
const SESSION_KEY = "internship-dashboard-session";

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState("");

  const save = (next) => {
    if (next) window.localStorage.setItem(SESSION_KEY, JSON.stringify(next));
    else window.localStorage.removeItem(SESSION_KEY);
    setSession(next);
  };

  useEffect(() => {
    const saved = JSON.parse(window.localStorage.getItem(SESSION_KEY) || "null");
    if (!saved?.token) {
      save(null);
      setLoading(false);
      return;
    }
    fetch("/api/me", { headers: { Authorization: `Bearer ${saved.token}` } })
      .then((res) => save(res.ok ? saved : null))
      .catch(() => save(null))
      .finally(() => setLoading(false));
  }, []);

  const login = async (email, password) => {
    setAuthError("");
    const res = await fetch("/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "Unable to sign in.");
    save(data);
    return data.user;
  };

  const logout = async () => save(null);

  const value = {
    currentUser: session?.user || null,
    token: session?.token,
    role: session?.user.role || "intern",
    loading,
    authError,
    setAuthError,
    login,
    logout,
    isAuthenticated: Boolean(session),
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return context;
};
