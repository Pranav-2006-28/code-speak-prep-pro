import axios, { AxiosError, type AxiosInstance } from "axios";

const BASE_URL =
  (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/+$/, "") ?? "/api";

export const TOKEN_KEY = "iv_access_token";
export const REFRESH_KEY = "iv_refresh_token";

export const api: AxiosInstance = axios.create({
  baseURL: BASE_URL,
  withCredentials: false,
  timeout: 30000,
});

api.interceptors.request.use((cfg) => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) cfg.headers.Authorization = `Bearer ${token}`;
  return cfg;
});

let refreshPromise: Promise<string | null> | null = null;

async function refreshAccessToken(): Promise<string | null> {
  const refreshToken = localStorage.getItem(REFRESH_KEY);
  if (!refreshToken) return null;

  try {
    const { data } = await axios.post<{ accessToken: string; refreshToken?: string }>(
      `${BASE_URL}/auth/refresh`,
      { refreshToken },
      { timeout: 15000 }
    );
    localStorage.setItem(TOKEN_KEY, data.accessToken);
    if (data.refreshToken) localStorage.setItem(REFRESH_KEY, data.refreshToken);
    return data.accessToken;
  } catch {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(REFRESH_KEY);
    return null;
  }
}

api.interceptors.response.use(
  (r) => r,
  async (err: AxiosError<{ message?: string }>) => {
    const originalRequest = err.config as (typeof err.config & { _retry?: boolean }) | undefined;
    const reqUrl = originalRequest?.url ?? "";

    const isAuthEndpoint =
      reqUrl.includes("/auth/login") ||
      reqUrl.includes("/auth/register") ||
      reqUrl.includes("/auth/refresh") ||
      reqUrl.includes("/auth/reset-password") ||
      reqUrl.includes("/auth/forgot-password");

    if (err.response?.status === 401 && originalRequest && !originalRequest._retry && !isAuthEndpoint) {
      originalRequest._retry = true;
      if (!refreshPromise) {
        refreshPromise = refreshAccessToken().finally(() => {
          refreshPromise = null;
        });
      }
      const newToken = await refreshPromise;
      if (newToken) {
        originalRequest.headers = originalRequest.headers ?? ({} as any);
        originalRequest.headers.Authorization = `Bearer ${newToken}`;
        return api(originalRequest);
      }
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(REFRESH_KEY);
    }

    const msg = err.response?.data?.message ?? err.message ?? "Request failed";
    return Promise.reject(new Error(msg));
  }
);

/**
 * Real backend mode is enabled by default.
 * Set VITE_USE_MOCK_API=true explicitly for standalone localStorage demo mode.
 */
export const USE_MOCK = import.meta.env.VITE_USE_MOCK_API === "true";
