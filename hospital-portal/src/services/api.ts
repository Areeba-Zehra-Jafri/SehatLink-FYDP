import axios from "axios";

let refreshInProgress: Promise<unknown> | null = null;

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL ?? import.meta.env.VITE_API_BASE_URL ?? "http://localhost:5000/api",
  withCredentials: true,
  withXSRFToken: true,
  xsrfCookieName: "sehatlink_hospital_csrf",
  xsrfHeaderName: "x-csrf-token",
  headers: { "X-SehatLink-Client": "hospital" },
  timeout: 15000,
});

const NO_REFRESH_PATHS = /\/auth\/(login|register|verify-email|refresh|logout|google|reset-password)$|\/hospital-registration\//;
const REFRESHABLE_MESSAGES = new Set(["Invalid or expired session", "Account unavailable", "Session unavailable", "Authentication required"]);

api.interceptors.response.use(
  response => response,
  async error => {
    const config = error.config as (typeof error.config & { _sessionRetried?: boolean }) | undefined;
    const url = String(config?.url || "");
    const authMessage = String(error.response?.data?.message || "");
    if (
      error.response?.status !== 401 ||
      !config ||
      config._sessionRetried ||
      !REFRESHABLE_MESSAGES.has(authMessage) ||
      NO_REFRESH_PATHS.test(url)
    ) {
      throw error;
    }
    config._sessionRetried = true;
    if (!refreshInProgress) {
      refreshInProgress = api.post("/auth/refresh").finally(() => {
        refreshInProgress = null;
      });
    }
    await refreshInProgress;
    return api(config);
  },
);

export default api;
