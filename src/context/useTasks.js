import { useCallback, useEffect, useRef, useState } from "react";
import { useAppData } from "./AppDataContext";
import { useAuth } from "./AuthContext";

export default function useTasks() {
  const local = useAppData();
  const { currentUser, token, role, isDemo } = useAuth();
  const [tasks, setTasks] = useState([]);
  const [users, setUsers] = useState([]);
  const [profile, setProfile] = useState(null);
  const [notifications, setNotifications] = useState([]);
  const [resources, setResources] = useState([]);
  const [feedback, setFeedback] = useState([]);
  const timers = useRef({});

  const api = useCallback(async (path, method = "GET", body) => {
    const res = await fetch(`/api/${path}`, {
      method,
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: body && JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "Request failed");
    return data;
  }, [token]);

  const load = useCallback(async () => {
    setTasks(await api("tasks"));
    setProfile(await api("profile"));
    setNotifications(await api("notifications"));
    setResources(await api("resources"));
    setFeedback(await api("feedback"));
    if (role !== "intern") setUsers(await api("users"));
  }, [api, role]);

  useEffect(() => {
    if (!isDemo) load().catch((err) => window.alert(err.message));
  }, [isDemo, load]);

  if (isDemo) return { ...local, addUser: ({ password, ...user }) => local.addUser(user) };

  const addTask = (task) =>
    api("tasks", "POST", task).then(load).catch((err) => window.alert(err.message));

  const updateTask = (id, updates) => {
    const next = { ...tasks.find((t) => t.id === id), ...updates };
    setTasks((all) => all.map((t) => (t.id === id ? next : t)));
    clearTimeout(timers.current[id]);
    timers.current[id] = setTimeout(() => {
      api(`tasks/${id}`, "PATCH", { submission: next.submission, status: next.status })
        .catch((err) => window.alert(err.message));
    }, 600);
  };

  const addUser = (user) => api("users", "POST", user).then(load);

  const updateUserRole = (uid, newRole) =>
    api(`users/${uid}`, "PATCH", { role: newRole }).then(load).catch((err) => window.alert(err.message));

  const addFeedback = (item) => api("feedback", "POST", item).then(load);

  const profiles = profile ? { [currentUser.uid]: profile } : {};
  const updateProfile = (uid, next) => api("profile", "PATCH", next).then(load);

  const change = (path, method, body) =>
    api(path, method, body).then(load).catch((err) => window.alert(err.message));
  const markNotificationRead = (id) => change(`notifications/${id}`, "PATCH");
  const deleteNotification = (id) => change(`notifications/${id}`, "DELETE");
  const addResource = (item) => api("resources", "POST", item).then(load);

  return { ...local, notifications, resources, markNotificationRead, deleteNotification, addResource, profiles, updateProfile, tasks, users, feedback, addTask, updateTask, addUser, updateUserRole, addFeedback };
}
