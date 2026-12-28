import type { AuthSession, User } from "@/types";
import { api, REFRESH_KEY, TOKEN_KEY, USE_MOCK } from "./client";

// ---------- Mock backing store (explicit demo mode only) ----------
const USERS_KEY = "iv_mock_users";
const RESET_KEY = "iv_mock_reset_tokens";

type StoredUser = User & { password: string };

function readUsers(): StoredUser[] {
  try {
    return JSON.parse(localStorage.getItem(USERS_KEY) ?? "[]");
  } catch {
    return [];
  }
}
function writeUsers(u: StoredUser[]) {
  localStorage.setItem(USERS_KEY, JSON.stringify(u));
}
function fakeToken(userId: string) {
  return btoa(`${userId}.${Date.now()}.${Math.random()}`);
}
function toSession(u: StoredUser): AuthSession {
  const { password: _pw, ...user } = u;
  return {
    user,
    accessToken: fakeToken(u._id),
    refreshToken: fakeToken(u._id),
  };
}

export interface RegisterPayload {
  name: string;
  email: string;
  password: string;
  college?: string;
  branch?: string;
  graduationYear?: number;
  targetRole?: string;
  targetCompany?: string;
}

export async function register(payload: RegisterPayload): Promise<AuthSession> {
  if (!USE_MOCK) {
    const { data } = await api.post<AuthSession>("/auth/register", payload);
    persist(data);
    return data;
  }
  const users = readUsers();
  if (users.some((u) => u.email.toLowerCase() === payload.email.toLowerCase())) {
    throw new Error("An account with that email already exists.");
  }
  const now = new Date().toISOString();
  const user: StoredUser = {
    _id: crypto.randomUUID(),
    name: payload.name,
    email: payload.email,
    password: payload.password,
    college: payload.college,
    branch: payload.branch,
    graduationYear: payload.graduationYear,
    targetRole: payload.targetRole,
    targetCompany: payload.targetCompany,
    role: users.length === 0 ? "admin" : "user",
    createdAt: now,
    updatedAt: now,
  };
  users.push(user);
  writeUsers(users);
  const session = toSession(user);
  persist(session);
  return session;
}

export async function login(email: string, password: string): Promise<AuthSession> {
  if (!USE_MOCK) {
    const { data } = await api.post<AuthSession>("/auth/login", { email, password });
    persist(data);
    return data;
  }
  const user = readUsers().find((u) => u.email.toLowerCase() === email.toLowerCase());
  if (!user || user.password !== password) {
    throw new Error("Invalid email or password.");
  }
  const session = toSession(user);
  persist(session);
  return session;
}

export async function loginWithGoogle(idToken: string): Promise<AuthSession> {
  if (!USE_MOCK) {
    const { data } = await api.post<AuthSession>("/auth/google", { idToken });
    persist(data);
    return data;
  }
  throw new Error("Google login requires the backend to be connected.");
}

export async function me(): Promise<User | null> {
  if (!USE_MOCK) {
    const token = localStorage.getItem(TOKEN_KEY);
    if (!token) return null;
    try {
      const { data } = await api.get<User>("/auth/me");
      return data;
    } catch {
      return null;
    }
  }
  const token = localStorage.getItem(TOKEN_KEY);
  if (!token) return null;
  try {
    const userId = atob(token).split(".")[0];
    const u = readUsers().find((x) => x._id === userId);
    if (!u) return null;
    const { password: _pw, ...rest } = u;
    return rest;
  } catch {
    return null;
  }
}

export async function updateProfile(patch: Partial<User>): Promise<User> {
  if (!USE_MOCK) {
    const { data } = await api.patch<User>("/auth/me", patch);
    return data;
  }
  const current = await me();
  if (!current) throw new Error("Not authenticated");
  const users = readUsers();
  const idx = users.findIndex((u) => u._id === current._id);
  if (idx === -1) throw new Error("User not found");
  users[idx] = { ...users[idx], ...patch, updatedAt: new Date().toISOString() };
  writeUsers(users);
  const { password: _pw, ...rest } = users[idx];
  return rest;
}

export async function changePassword(currentPassword: string, newPassword: string): Promise<AuthSession> {
  if (!USE_MOCK) {
    const { data } = await api.post<AuthSession>("/auth/change-password", { currentPassword, newPassword });
    persist(data);
    return data;
  }
  throw new Error("Password change requires the backend to be connected.");
}

export async function deleteAccount(password?: string): Promise<void> {
  if (!USE_MOCK) {
    await api.delete("/auth/account", { data: { password } });
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(REFRESH_KEY);
    return;
  }
  throw new Error("Account deletion requires the backend to be connected.");
}

export async function forgotPassword(email: string): Promise<{ resetToken?: string }> {
  if (!USE_MOCK) {
    await api.post("/auth/forgot-password", { email });
    return {};
  }
  const user = readUsers().find((u) => u.email.toLowerCase() === email.toLowerCase());
  if (!user) throw new Error("No account with that email.");
  const token = crypto.randomUUID();
  const map = JSON.parse(localStorage.getItem(RESET_KEY) ?? "{}");
  map[token] = user._id;
  localStorage.setItem(RESET_KEY, JSON.stringify(map));
  return { resetToken: token };
}

export async function resetPassword(token: string, newPassword: string): Promise<void> {
  if (!USE_MOCK) {
    await api.post("/auth/reset-password", { token, newPassword });
    return;
  }
  const map = JSON.parse(localStorage.getItem(RESET_KEY) ?? "{}");
  const userId = map[token];
  if (!userId) throw new Error("Invalid or expired reset token.");
  const users = readUsers();
  const idx = users.findIndex((u) => u._id === userId);
  if (idx === -1) throw new Error("Account not found.");
  users[idx].password = newPassword;
  writeUsers(users);
  delete map[token];
  localStorage.setItem(RESET_KEY, JSON.stringify(map));
}

export function logout() {
  const token = localStorage.getItem(TOKEN_KEY);
  if (!USE_MOCK && token) {
    // Best-effort server-side refresh token revocation
    api.post("/auth/logout").catch(() => {});
  }
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(REFRESH_KEY);
}

function persist(s: AuthSession) {
  localStorage.setItem(TOKEN_KEY, s.accessToken);
  if (s.refreshToken) localStorage.setItem(REFRESH_KEY, s.refreshToken);
}
