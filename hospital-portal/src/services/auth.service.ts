import axios from "axios";
import api from "./api";

export type HospitalUser = { user_id: number; full_name: string; email: string; role: "HOSPITAL_ADMIN" | "HOSPITAL_STAFF" };
export type HospitalAssociation = { staff_id: number; facility_id: string; facility_name: string; designation: string; is_authorized: boolean };
export type Session = { token: string; user: HospitalUser; hospital: HospitalAssociation };
type LoginReply = { success: boolean; token: string; user: { user_id: number; full_name: string; email: string; role: string } };
type MeReply = { success: boolean; data: { user_id: number; full_name: string; email: string; role_name: string } };
type HospitalReply = { success: boolean; data: HospitalAssociation };

export class PortalAuthError extends Error { constructor(message: string) { super(message); this.name = "PortalAuthError"; } }
const roleName = (role: string) => role.toUpperCase().replaceAll(" ", "_");
const allowed = (role: string): role is HospitalUser["role"] => roleName(role) === "HOSPITAL_ADMIN" || roleName(role) === "HOSPITAL_STAFF";

export async function login(email: string, password: string): Promise<Session> {
  try {
    const response = await api.post<LoginReply>("/auth/login", { email, password });
    const role = roleName(response.data.user.role);
    if (!allowed(role)) throw new PortalAuthError("This account does not have hospital portal access. Patient accounts cannot sign in here.");
    sessionStorage.setItem("sehatlink-hospital-token", response.data.token);
    try {
      return await loadSession();
    } catch (error) {
      sessionStorage.removeItem("sehatlink-hospital-token");
      throw error;
    }
  } catch (error) {
    if (error instanceof PortalAuthError) throw error;
    if (axios.isAxiosError(error)) {
      const status = error.response?.status;
      const message = (error.response?.data as { message?: string } | undefined)?.message;
      if (status === 403 && message?.toLowerCase().includes("inactive")) throw new PortalAuthError("This account is inactive. Contact your hospital administrator.");
      if (status === 401) throw new PortalAuthError("Invalid email or password.");
      if (status === 403) throw new PortalAuthError("This account is not authorized for hospital portal access.");
      if (!error.response) throw new PortalAuthError("Unable to reach SehatLink. Check that the backend is running.");
      throw new PortalAuthError(message || "Sign in failed. Please try again.");
    }
    throw error;
  }
}

export async function loadSession(): Promise<Session> {
  const [me, hospital] = await Promise.all([
    api.get<MeReply>("/auth/me"),
    api.get<HospitalReply>("/hospital/me"),
  ]);
  const role = roleName(me.data.data.role_name);
  if (!allowed(role)) throw new PortalAuthError("This account does not have hospital portal access.");
  return {
    token: sessionStorage.getItem("sehatlink-hospital-token") ?? "",
    user: { user_id: me.data.data.user_id, full_name: me.data.data.full_name, email: me.data.data.email, role },
    hospital: hospital.data.data,
  };
}
