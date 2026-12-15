import { ExternalLink, Info } from "lucide-react";
import type { ApplicationPayload, LicenseStatus } from "../services/registration.service";

export const FACILITY_TYPES = [
  "Hospital",
  "Teaching Hospital",
  "Specialty Hospital",
  "Medical Complex",
  "Maternity & Nursing Home",
  "Diagnostic & Imaging Centre",
  "Clinic / Polyclinic",
  "Other Healthcare Facility",
];

export const PROVINCES = [
  "Sindh",
  "Punjab",
  "Khyber Pakhtunkhwa",
  "Balochistan",
  "Islamabad Capital Territory",
  "Gilgit-Baltistan",
  "Azad Jammu & Kashmir",
];

export type FormDraftState = {
  facility_name: string;
  facility_type: string;
  address: string;
  city: string;
  district: string;
  province: string;
  phone: string;
  email: string;
  website: string;
  latitude: string;
  longitude: string;
  shcc_number: string;
  shcc_license_category: string;
  shcc_license_status: LicenseStatus;
  shcc_issue_date: string;
  shcc_expiry_date: string;
  cmo_name: string;
  cmo_designation: string;
  pmdc_number: string;
  cmo_phone: string;
  cmo_email: string;
  rep_name: string;
  rep_designation: string;
  rep_email: string;
  rep_phone: string;
};

export const INITIAL_FORM_STATE: FormDraftState = {
  facility_name: "",
  facility_type: "Hospital",
  address: "",
  city: "Karachi",
  district: "",
  province: "Sindh",
  phone: "",
  email: "",
  website: "",
  latitude: "",
  longitude: "",
  shcc_number: "",
  shcc_license_category: "Hospital / Secondary Care",
  shcc_license_status: "Regular License",
  shcc_issue_date: "",
  shcc_expiry_date: "",
  cmo_name: "",
  cmo_designation: "Medical Superintendent",
  pmdc_number: "",
  cmo_phone: "",
  cmo_email: "",
  rep_name: "",
  rep_designation: "",
  rep_email: "",
  rep_phone: "",
};

export function recordToFormState(record: ApplicationPayload): FormDraftState {
  return {
    facility_name: record.facility_name ?? "",
    facility_type: record.facility_type ?? "Hospital",
    address: record.address ?? "",
    city: record.city ?? "",
    district: record.district ?? "",
    province: record.province ?? "Sindh",
    phone: record.phone ?? "",
    email: record.email ?? "",
    website: record.website ?? "",
    latitude: record.latitude != null ? String(record.latitude) : "",
    longitude: record.longitude != null ? String(record.longitude) : "",
    shcc_number: record.shcc_number ?? "",
    shcc_license_category: record.shcc_license_category ?? "",
    shcc_license_status: record.shcc_license_status ?? "Regular License",
    shcc_issue_date: record.shcc_issue_date ?? "",
    shcc_expiry_date: record.shcc_expiry_date ?? "",
    cmo_name: record.cmo_name ?? "",
    cmo_designation: record.cmo_designation ?? "Medical Superintendent",
    pmdc_number: record.pmdc_number ?? "",
    cmo_phone: record.cmo_phone ?? "",
    cmo_email: record.cmo_email ?? "",
    rep_name: record.rep_name ?? "",
    rep_designation: record.rep_designation ?? "",
    rep_email: record.rep_email ?? "",
    rep_phone: record.rep_phone ?? "",
  };
}

export function formStateToPayload(state: FormDraftState): {
  payload?: ApplicationPayload;
  errors: Record<string, string>;
} {
  const errors: Record<string, string> = {};
  const latRaw = state.latitude.trim();
  const lngRaw = state.longitude.trim();
  let latitude: number | null = null;
  let longitude: number | null = null;

  if ((latRaw === "") !== (lngRaw === "")) {
    errors.latitude = "Provide both latitude and longitude, or leave both blank.";
  } else if (latRaw !== "" && lngRaw !== "") {
    latitude = Number(latRaw);
    longitude = Number(lngRaw);
    if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90) {
      errors.latitude = "Latitude must be between -90 and 90.";
    }
    if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
      errors.longitude = "Longitude must be between -180 and 180.";
    }
  }

  const isReceipt = state.shcc_license_status === "Applied / Awaiting License";
  if (Object.keys(errors).length > 0) return { errors };

  return {
    errors,
    payload: {
      facility_name: state.facility_name.trim(),
      facility_type: state.facility_type.trim(),
      address: state.address.trim(),
      city: state.city.trim(),
      district: state.district.trim(),
      province: state.province.trim(),
      phone: state.phone.trim(),
      email: state.email.trim().toLowerCase(),
      website: state.website.trim() || null,
      latitude,
      longitude,
      shcc_number: state.shcc_number.trim(),
      shcc_license_category: state.shcc_license_category.trim(),
      shcc_license_status: state.shcc_license_status,
      shcc_issue_date: isReceipt ? null : state.shcc_issue_date.trim() || null,
      shcc_expiry_date: isReceipt ? null : state.shcc_expiry_date.trim() || null,
      cmo_name: state.cmo_name.trim(),
      cmo_designation: state.cmo_designation.trim() || "Medical Superintendent",
      pmdc_number: state.pmdc_number.trim(),
      cmo_phone: state.cmo_phone.trim() || null,
      cmo_email: state.cmo_email.trim().toLowerCase() || null,
      rep_name: state.rep_name.trim(),
      rep_designation: state.rep_designation.trim(),
      rep_email: state.rep_email.trim().toLowerCase(),
      rep_phone: state.rep_phone.trim(),
    },
  };
}

export function ApplicationFormSections({
  form,
  onChange,
  fieldErrors,
  disabled = false,
}: {
  form: FormDraftState;
  onChange: <K extends keyof FormDraftState>(key: K, value: FormDraftState[K]) => void;
  fieldErrors: Record<string, string>;
  disabled?: boolean;
}) {
  const isReceipt = form.shcc_license_status === "Applied / Awaiting License";
  const err = (key: string) =>
    fieldErrors[key] ? <small className="sl-field-error">{fieldErrors[key]}</small> : null;

  return (
    <>
      <section className="sl-card">
        <div className="sl-card-head">
          <div>
            <div className="sl-eyebrow">SECTION A · HEALTHCARE FACILITY</div>
            <h2>Facility information</h2>
            <p>Provide official contact and location details for the facility applying to join SehatLink.</p>
          </div>
        </div>
        <div className="sl-grid-2">
          <label className="sl-field">
            <span>
              Official hospital / facility name<span className="req">*</span>
            </span>
            <input
              required
              disabled={disabled}
              value={form.facility_name}
              onChange={e => onChange("facility_name", e.target.value)}
              placeholder="e.g. Indus Valley General Hospital"
            />
            {err("facility_name")}
          </label>
          <label className="sl-field">
            <span>
              Facility type<span className="req">*</span>
            </span>
            <select
              disabled={disabled}
              value={form.facility_type}
              onChange={e => onChange("facility_type", e.target.value)}
            >
              {FACILITY_TYPES.map(t => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
            {err("facility_type")}
          </label>
          <label className="sl-field sl-span-2">
            <span>
              Complete street address<span className="req">*</span>
            </span>
            <textarea
              required
              disabled={disabled}
              value={form.address}
              onChange={e => onChange("address", e.target.value)}
              placeholder="Plot / building number, street, sector or locality"
            />
            {err("address")}
          </label>
          <label className="sl-field">
            <span>
              City<span className="req">*</span>
            </span>
            <input
              required
              disabled={disabled}
              value={form.city}
              onChange={e => onChange("city", e.target.value)}
              placeholder="Karachi"
            />
            {err("city")}
          </label>
          <label className="sl-field">
            <span>
              District<span className="req">*</span>
            </span>
            <input
              required
              disabled={disabled}
              value={form.district}
              onChange={e => onChange("district", e.target.value)}
              placeholder="e.g. Karachi East"
            />
            {err("district")}
          </label>
          <label className="sl-field">
            <span>
              Province / territory<span className="req">*</span>
            </span>
            <select disabled={disabled} value={form.province} onChange={e => onChange("province", e.target.value)}>
              {PROVINCES.map(p => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
            {err("province")}
          </label>
          <label className="sl-field">
            <span>
              Official contact number<span className="req">*</span>
            </span>
            <input
              required
              disabled={disabled}
              value={form.phone}
              onChange={e => onChange("phone", e.target.value)}
              placeholder="+92 21 34567890"
            />
            {err("phone")}
          </label>
          <label className="sl-field">
            <span>
              Official facility email<span className="req">*</span>
            </span>
            <input
              type="email"
              required
              disabled={disabled}
              value={form.email}
              onChange={e => onChange("email", e.target.value)}
              placeholder="info@hospital.org.pk"
            />
            {err("email")}
          </label>
          <label className="sl-field">
            <span>Official website (if available)</span>
            <input
              type="url"
              disabled={disabled}
              value={form.website}
              onChange={e => onChange("website", e.target.value)}
              placeholder="https://www.hospital.org.pk"
            />
            {err("website")}
          </label>
          <label className="sl-field">
            <span>Latitude (optional)</span>
            <input
              inputMode="decimal"
              disabled={disabled}
              value={form.latitude}
              onChange={e => onChange("latitude", e.target.value)}
              placeholder="e.g. 24.8934"
            />
            <small>Optional WGS84 coordinate. Hospital logo can be attached in the document step.</small>
            {err("latitude")}
          </label>
          <label className="sl-field">
            <span>Longitude (optional)</span>
            <input
              inputMode="decimal"
              disabled={disabled}
              value={form.longitude}
              onChange={e => onChange("longitude", e.target.value)}
              placeholder="e.g. 67.0719"
            />
            {err("longitude")}
          </label>
        </div>
      </section>

      <section className="sl-card">
        <div className="sl-card-head">
          <div>
            <div className="sl-eyebrow">SECTION B · REGULATORY REGISTRATION</div>
            <h2>SHCC regulatory information</h2>
            <p>
              Distinguish clearly between an issued Sindh Healthcare Commission license and an application receipt
              awaiting license issuance.
            </p>
          </div>
          <a className="sl-btn outline sm" href="https://shcc.org.pk/" target="_blank" rel="noreferrer">
            SHCC Portal <ExternalLink size={13} />
          </a>
        </div>

        <div className="sl-choice-grid" role="radiogroup" aria-label="SHCC license status">
          {(
            [
              ["Regular License", "Issued SHCC regular license certificate with validity dates."],
              ["Provisional License", "Issued SHCC provisional license certificate."],
              ["Applied / Awaiting License", "Official SHCC registration/application receipt (not yet an issued license)."],
            ] as const
          ).map(([status, desc]) => (
            <label
              key={status}
              className={`sl-choice${form.shcc_license_status === status ? " selected" : ""}`}
            >
              <input
                type="radio"
                name="shcc_license_status"
                disabled={disabled}
                checked={form.shcc_license_status === status}
                onChange={() => {
                  onChange("shcc_license_status", status);
                  if (status === "Applied / Awaiting License") {
                    onChange("shcc_issue_date", "");
                    onChange("shcc_expiry_date", "");
                  }
                }}
              />
              <span>
                <strong>{status}</strong>
                <small>{desc}</small>
              </span>
            </label>
          ))}
        </div>

        <div className="sl-grid-2">
          <label className="sl-field">
            <span>
              {isReceipt ? "SHCC application / registration receipt number" : "SHCC registration / license number"}
              <span className="req">*</span>
            </span>
            <input
              required
              disabled={disabled}
              value={form.shcc_number}
              onChange={e => onChange("shcc_number", e.target.value)}
              placeholder={isReceipt ? "e.g. SHCC/APP/2026/04192" : "e.g. SHCC-REG-KHI-01842"}
            />
            <small>Enter the exact identifier printed on the SHCC certificate or application receipt.</small>
            {err("shcc_number")}
          </label>
          <label className="sl-field">
            <span>
              License / healthcare establishment category<span className="req">*</span>
            </span>
            <input
              required
              disabled={disabled}
              value={form.shcc_license_category}
              onChange={e => onChange("shcc_license_category", e.target.value)}
              placeholder="e.g. Secondary Care Hospital (50+ Beds)"
            />
            {err("shcc_license_category")}
          </label>
          {!isReceipt && (
            <>
              <label className="sl-field">
                <span>License issue date (if available)</span>
                <input
                  type="date"
                  disabled={disabled}
                  value={form.shcc_issue_date}
                  onChange={e => onChange("shcc_issue_date", e.target.value)}
                />
                {err("shcc_issue_date")}
              </label>
              <label className="sl-field">
                <span>License expiry date (if applicable)</span>
                <input
                  type="date"
                  disabled={disabled}
                  value={form.shcc_expiry_date}
                  onChange={e => onChange("shcc_expiry_date", e.target.value)}
                />
                {err("shcc_expiry_date")}
              </label>
            </>
          )}
        </div>

        <div className="sl-notice" style={{ marginTop: 15 }}>
          <Info size={16} style={{ flexShrink: 0, marginTop: 2 }} />
          <span>
            {isReceipt
              ? "You selected Applied / Awaiting License. You will upload your SHCC application receipt in the next step; issue and expiry dates do not apply until a license is granted."
              : "Submitting an SHCC license number or certificate does not automatically mark your hospital verified. SehatLink reviewers verify regulatory records manually."}
          </span>
        </div>
      </section>

      <section className="sl-card">
        <div className="sl-card-head">
          <div>
            <div className="sl-eyebrow">SECTION C · CLINICAL GOVERNANCE</div>
            <h2>Medical oversight information</h2>
            <p>
              Identify the Chief Medical Officer or Medical Superintendent responsible for clinical oversight at this
              facility.
            </p>
          </div>
          <a className="sl-btn outline sm" href="https://pmdc.pk/" target="_blank" rel="noreferrer">
            PMDC Register <ExternalLink size={13} />
          </a>
        </div>
        <div className="sl-grid-2">
          <label className="sl-field">
            <span>
              CMO / Medical Superintendent full name<span className="req">*</span>
            </span>
            <input
              required
              disabled={disabled}
              value={form.cmo_name}
              onChange={e => onChange("cmo_name", e.target.value)}
              placeholder="Dr. Ayesha Siddiqui"
            />
            {err("cmo_name")}
          </label>
          <label className="sl-field">
            <span>
              Official clinical title<span className="req">*</span>
            </span>
            <input
              required
              disabled={disabled}
              value={form.cmo_designation}
              onChange={e => onChange("cmo_designation", e.target.value)}
              placeholder="Medical Superintendent / Chief Medical Officer"
            />
            {err("cmo_designation")}
          </label>
          <label className="sl-field">
            <span>
              PMDC registration number<span className="req">*</span>
            </span>
            <input
              required
              disabled={disabled}
              value={form.pmdc_number}
              onChange={e => onChange("pmdc_number", e.target.value)}
              placeholder="e.g. 48291-S"
            />
            <small>Verified manually by SehatLink against PMDC records and your uploaded PMDC certificate.</small>
            {err("pmdc_number")}
          </label>
          <label className="sl-field">
            <span>CMO / MS contact number (optional)</span>
            <input
              disabled={disabled}
              value={form.cmo_phone}
              onChange={e => onChange("cmo_phone", e.target.value)}
              placeholder="+92 300 1234567"
            />
            {err("cmo_phone")}
          </label>
          <label className="sl-field">
            <span>CMO / MS official email (optional)</span>
            <input
              type="email"
              disabled={disabled}
              value={form.cmo_email}
              onChange={e => onChange("cmo_email", e.target.value)}
              placeholder="ms@hospital.org.pk"
            />
            {err("cmo_email")}
          </label>
        </div>
      </section>

      <section className="sl-card">
        <div className="sl-card-head">
          <div>
            <div className="sl-eyebrow">SECTION D · INITIAL ADMINISTRATOR</div>
            <h2>Authorized representative</h2>
            <p>
              This nominated representative must supply proof of facility authorization and will receive the single-use
              HOSPITAL_ADMIN activation invitation once the application is approved.
            </p>
          </div>
        </div>
        <div className="sl-grid-2">
          <label className="sl-field">
            <span>
              Representative full name<span className="req">*</span>
            </span>
            <input
              required
              disabled={disabled}
              value={form.rep_name}
              onChange={e => onChange("rep_name", e.target.value)}
              placeholder="Full legal name"
            />
            {err("rep_name")}
          </label>
          <label className="sl-field">
            <span>
              Official designation<span className="req">*</span>
            </span>
            <input
              required
              disabled={disabled}
              value={form.rep_designation}
              onChange={e => onChange("rep_designation", e.target.value)}
              placeholder="e.g. Director Operations / Hospital Administrator"
            />
            {err("rep_designation")}
          </label>
          <label className="sl-field">
            <span>
              Official representative email<span className="req">*</span>
            </span>
            <input
              type="email"
              required
              disabled={disabled}
              value={form.rep_email}
              onChange={e => onChange("rep_email", e.target.value)}
              placeholder="admin.rep@hospital.org.pk"
            />
            <small>Must be verified with a six-digit email code before submission.</small>
            {err("rep_email")}
          </label>
          <label className="sl-field">
            <span>
              Representative phone number<span className="req">*</span>
            </span>
            <input
              required
              disabled={disabled}
              value={form.rep_phone}
              onChange={e => onChange("rep_phone", e.target.value)}
              placeholder="+92 300 7654321"
            />
            {err("rep_phone")}
          </label>
        </div>
      </section>
    </>
  );
}
