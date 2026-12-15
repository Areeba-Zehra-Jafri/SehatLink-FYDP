import api from "./api";

export type PatientUser = {
  user_id: number; patient_id?: number; full_name: string; email: string; phone?: string | null;
  role: string; email_verified_at?: string | null; phone_verified_at?: string | null; vault_activated?: boolean;
};
type AuthReply = { success: boolean; message?: string; user?: PatientUser; data?: PatientUser; development_verification_code?: string; delivery_mode?: string; resend_after_seconds?: number };
export type GoogleAuthReply = AuthReply & { requires_onboarding?: boolean; onboarding?: { email: string; full_name: string } };

export const authService = {
  async me() { return (await api.get<AuthReply>("/auth/me")).data.data!; },
  async login(email: string, password: string) { return (await api.post<AuthReply>("/auth/login", { email, password })).data.user!; },
  async register(data: { full_name: string; email: string; phone: string; password: string; confirm_password: string; accept_terms: true }) { return (await api.post<AuthReply>("/auth/register", data)).data; },
  async verifyEmail(email: string, code: string) { return (await api.post<AuthReply>("/auth/verify-email", { email, code })).data.user!; },
  async resendEmailVerification(email: string) { return (await api.post<AuthReply>("/auth/verify-email/request", { email })).data; },
  async logout() { await api.post("/auth/logout"); },
  async refresh() { return (await api.post<AuthReply>("/auth/refresh")).data.user!; },
  async google(idToken: string, nonce: string, acceptTerms?:boolean, phone?:string) { return (await api.post<GoogleAuthReply>("/auth/google", { id_token: idToken, nonce, ...(acceptTerms?{accept_terms:true}:{}), ...(phone?{phone}:{}) })).data; },
  async linkGoogle(idToken: string, nonce: string, currentPassword: string) { return (await api.post("/auth/google/link", { id_token: idToken, nonce, current_password: currentPassword })).data; },
  async forgotPassword(email: string) { return (await api.post<AuthReply>("/auth/forgot-password", { email })).data; },
  async resetPassword(email: string, code: string, password: string) { return (await api.post<AuthReply>("/auth/reset-password", { email, code, password })).data; }
};
