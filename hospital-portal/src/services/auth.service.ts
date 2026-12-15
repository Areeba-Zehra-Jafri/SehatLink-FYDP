import axios from "axios";
import api from "./api";

export type PortalRole = "HOSPITAL_ADMIN" | "HOSPITAL_STAFF" | "SYSTEM_ADMIN";
export type HospitalRole = "HOSPITAL_ADMIN" | "HOSPITAL_STAFF";

export type HospitalUser = {
  user_id: number;
  full_name: string;
  email: string;
  role: HospitalRole;
};

export type SystemAdminUser = {
  user_id: number;
  full_name: string;
  email: string;
  role: "SYSTEM_ADMIN";
};

export type HospitalAssociation = {
  staff_id: number;
  facility_id: string;
  facility_name: string;
  designation: string;
  is_authorized: boolean;
  permissions: string[];
};

export type HospitalSession = {
  kind: "hospital";
  user: HospitalUser;
  hospital: HospitalAssociation;
};

export type SystemAdminSession = {
  kind: "system_admin";
  user: SystemAdminUser;
};

export type PortalSession = HospitalSession | SystemAdminSession;
/** Preserved alias for hospital workspace components. */
export type Session = HospitalSession;

type LoginReply = {
  success: boolean;
  user: { user_id: number; full_name: string; email: string; role: string };
};
type MeReply = {
  success: boolean;
  data: { user_id: number; full_name: string; email: string; role_name: string };
};
type HospitalReply = {
  success: boolean;
  data: HospitalAssociation;
};

export class PortalAuthError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PortalAuthError";
  }
}

const normalizeRole = (role: string) => role.trim().toUpperCase().replaceAll(" ", "_");
const isHospitalRole = (role: string): role is HospitalRole => role === "HOSPITAL_ADMIN" || role === "HOSPITAL_STAFF";
const isPortalRole = (role: string): role is PortalRole => isHospitalRole(role) || role === "SYSTEM_ADMIN";

export async function logout(): Promise<void> {
  sessionStorage.removeItem("sehatlink-hospital-token");
  try {
    await api.post("/auth/logout");
  } catch {
    /* Clear client state even if the session was already expired or unreachable. */
  }
}

export async function login(email: string, password: string): Promise<PortalSession> {
  sessionStorage.removeItem("sehatlink-hospital-token");
  try {
    const response = await api.post<LoginReply>("/auth/login", { email, password });
    const role = normalizeRole(response.data.user.role);
    if (!isPortalRole(role)) {
      await logout();
      throw new PortalAuthError("This account does not have hospital portal access. Patient accounts cannot sign in here.");
    }
    try {
      return await loadSession();
    } catch (error) {
      await logout();
      throw error;
    }
  } catch (error) {
    if (error instanceof PortalAuthError) throw error;
    if (axios.isAxiosError(error)) {
      const status = error.response?.status;
      const message = (error.response?.data as { message?: string } | undefined)?.message;
      if (status === 403 && message?.toLowerCase().includes("inactive")) {
        throw new PortalAuthError("This account is inactive. Contact your hospital administrator.");
      }
      if (status === 401) throw new PortalAuthError("Invalid email or password.");
      if (status === 429) throw new PortalAuthError(message || "Too many sign-in attempts. Please wait and try again.");
      if (status === 403) throw new PortalAuthError(message || "This account is not authorized for hospital portal access.");
      if (!error.response) throw new PortalAuthError("Unable to reach SehatLink. Check that the backend is running.");
      throw new PortalAuthError(message || "Sign in failed. Please try again.");
    }
    throw error;
  }
}

export async function loadSession(): Promise<PortalSession> {
  sessionStorage.removeItem("sehatlink-hospital-token");
  const me = await api.get<MeReply>("/auth/me");
  const role = normalizeRole(me.data.data.role_name);
  if (!isPortalRole(role)) {
    throw new PortalAuthError("This account does not have hospital portal access.");
  }
  if (role === "SYSTEM_ADMIN") {
    return {
      kind: "system_admin",
      user: {
        user_id: me.data.data.user_id,
        full_name: me.data.data.full_name,
        email: me.data.data.email,
        role: "SYSTEM_ADMIN",
      },
    };
  }
  try {
    const hospital = await api.get<HospitalReply>("/hospital/me");
    return {
      kind: "hospital",
      user: {
        user_id: me.data.data.user_id,
        full_name: me.data.data.full_name,
        email: me.data.data.email,
        role,
      },
      hospital: hospital.data.data,
    };
  } catch (error) {
    if (axios.isAxiosError(error) && error.response?.status === 403) {
      throw new PortalAuthError("Your hospital staff record is not currently authorized for facility access.");
    }
    throw error;
  }
}
