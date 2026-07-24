import axios, { AxiosError, type AxiosInstance } from "axios";

const BASE_URL =
  (import.meta.env.VITE_API_URL as string | undefined) ?? "/api";

export const TOKEN_KEY = "iv_access_token";
export const REFRESH_KEY = "iv_refresh_token";

export const api: AxiosInstance = axios.create({
  baseURL: BASE_URL,
  withCredentials: false,
});

api.interceptors.request.use((cfg) => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) cfg.headers.Authorization = `Bearer ${token}`;
  return cfg;
});

api.interceptors.response.use(
  (r) => r,
  (err: AxiosError<{ message?: string }>) => {
    if (err.response?.status === 401) {
      localStorage.removeItem(TOKEN_KEY);
    }
    const msg = err.response?.data?.message ?? err.message ?? "Request failed";
    return Promise.reject(new Error(msg));
  }
);

/**
 * If the backend isn't running yet, mock mode keeps the UI usable for demos.
 * Set VITE_USE_MOCK_API=false (or omit, defaults to true) to hit a real backend.
 */
export const USE_MOCK =
  (import.meta.env.VITE_USE_MOCK_API ?? "true") !== "false";