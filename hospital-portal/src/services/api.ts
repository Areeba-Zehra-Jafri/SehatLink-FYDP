import axios from "axios";

// Endpoint calls are added here as backend workflows become available.
// No hospital API paths are assumed by the initial sample-data experience.
const api = axios.create({ baseURL: import.meta.env.VITE_API_BASE_URL ?? "http://localhost:5000/api", timeout: 15000 });
api.interceptors.request.use(config => {
  const token = sessionStorage.getItem("sehatlink-hospital-token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});
export default api;
