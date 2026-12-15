import axios from "axios";

let vaultUserActivityPending = false;
export const markVaultActivity = () => { vaultUserActivityPending = true; };
let refreshInProgress: Promise<unknown> | null = null;

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL ?? "http://localhost:5000/api",
  withCredentials: true,
  withXSRFToken: true,
  xsrfCookieName: "sehatlink_patient_csrf",
  xsrfHeaderName: "x-csrf-token",
  headers: {
    "X-SehatLink-Client": "patient",
    "Content-Type": "application/json",
  },
  timeout: 15000,
});

api.interceptors.request.use(config => {
  if (vaultUserActivityPending) {
    config.headers.set("x-vault-activity", "user");
    vaultUserActivityPending = false;
  }
  return config;
});

api.interceptors.response.use(response=>response,async error=>{
  const config=error.config as (typeof error.config & {_sessionRetried?:boolean})|undefined;
  const url=String(config?.url||"");
  const authMessage=String(error.response?.data?.message||"");
  if(error.response?.status!==401||!config||config._sessionRetried||!new Set(["Invalid or expired session","Account unavailable","Session unavailable"]).has(authMessage)||/\/auth\/(login|register|verify-email|refresh|logout|google|reset-password)$/.test(url))throw error;
  config._sessionRetried=true;
  if(!refreshInProgress)refreshInProgress=api.post("/auth/refresh").finally(()=>{refreshInProgress=null;});
  await refreshInProgress;
  return api(config);
});

export default api;
