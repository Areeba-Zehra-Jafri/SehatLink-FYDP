import { useRef, useState } from "react";
import { CheckCircle2, FileText, Trash2, Upload } from "lucide-react";
import {
  extractApiError,
  removeApplicationDocument,
  uploadApplicationDocument,
  type DocumentType,
  type LicenseStatus,
  type UploadedDocument,
} from "../services/registration.service";
import { formatBytes } from "./PublicShell";

type SlotSpec = {
  type: DocumentType;
  title: (licenseStatus: LicenseStatus) => string;
  description: (licenseStatus: LicenseStatus) => string;
  required: boolean;
  multiple: boolean;
  accept: string;
  maxMb: number;
};

const SLOTS: SlotSpec[] = [
  {
    type: "SHCC_CERTIFICATE",
    title: status =>
      status === "Applied / Awaiting License"
        ? "SHCC Application / Registration Receipt"
        : "SHCC License / Registration Certificate",
    description: status =>
      status === "Applied / Awaiting License"
        ? "Upload the official SHCC receipt confirming your pending license application (PDF, JPEG or PNG, max 10 MB)."
        : "Upload the issued SHCC regular or provisional license certificate (PDF, JPEG or PNG, max 10 MB).",
    required: true,
    multiple: false,
    accept: ".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png",
    maxMb: 10,
  },
  {
    type: "PMDC_CERTIFICATE",
    title: () => "PMDC Registration Certificate (CMO / Medical Superintendent)",
    description: () =>
      "Upload the valid PMDC registration certificate of the nominated Chief Medical Officer or Medical Superintendent (PDF, JPEG or PNG, max 10 MB).",
    required: true,
    multiple: false,
    accept: ".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png",
    maxMb: 10,
  },
  {
    type: "AUTHORIZATION_PROOF",
    title: () => "Proof of Representative Authorization",
    description: () =>
      "Signed authorization letter or board resolution on official hospital letterhead nominating the representative to administer this facility on SehatLink (PDF, JPEG or PNG, max 10 MB).",
    required: true,
    multiple: false,
    accept: ".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png",
    maxMb: 10,
  },
  {
    type: "LOGO",
    title: () => "Hospital Logo (optional)",
    description: () => "Official hospital emblem or logo image (JPEG or PNG, max 2 MB).",
    required: false,
    multiple: false,
    accept: ".jpg,.jpeg,.png,image/jpeg,image/png",
    maxMb: 2,
  },
  {
    type: "SUPPORTING",
    title: () => "Additional Supporting Documents (optional)",
    description: () =>
      "Up to 5 supplementary regulatory or institutional documents (PDF, JPEG or PNG, max 10 MB each).",
    required: false,
    multiple: true,
    accept: ".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png",
    maxMb: 10,
  },
];

export function ApplicationDocumentsSection({
  referenceNo,
  accessToken,
  licenseStatus,
  documents,
  editable,
  onChanged,
}: {
  referenceNo: string;
  accessToken: string;
  licenseStatus: LicenseStatus;
  documents: UploadedDocument[];
  editable: boolean;
  onChanged: () => Promise<void>;
}) {
  const [uploadingType, setUploadingType] = useState<DocumentType | null>(null);
  const [progress, setProgress] = useState<number>(0);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [error, setError] = useState<string>("");
  const inputRefs = useRef<Partial<Record<DocumentType, HTMLInputElement | null>>>({});

  const handleSelect = async (slot: SlotSpec, fileList: FileList | null) => {
    const file = fileList?.[0];
    if (!file) return;
    setError("");

    if (file.size === 0) {
      setError("The selected file is empty.");
      return;
    }
    if (file.size > slot.maxMb * 1024 * 1024) {
      setError(`${file.name} exceeds the ${slot.maxMb} MB file size limit.`);
      return;
    }

    setUploadingType(slot.type);
    setProgress(5);
    try {
      await uploadApplicationDocument(referenceNo, accessToken, slot.type, file, pct => setProgress(pct));
      await onChanged();
    } catch (err) {
      setError(extractApiError(err, "Unable to upload document.").message);
    } finally {
      setUploadingType(null);
      setProgress(0);
      const input = inputRefs.current[slot.type];
      if (input) input.value = "";
    }
  };

  const handleRemove = async (docId: string) => {
    setError("");
    setRemovingId(docId);
    try {
      await removeApplicationDocument(referenceNo, accessToken, docId);
      await onChanged();
    } catch (err) {
      setError(extractApiError(err, "Unable to remove document.").message);
    } finally {
      setRemovingId(null);
    }
  };

  return (
    <section className="sl-card">
      <div className="sl-card-head">
        <div>
          <div className="sl-eyebrow">SECTION E · PRIVATE SUPPORTING DOCUMENTS</div>
          <h2>Regulatory &amp; authorization documents</h2>
          <p>
            Files are validated by signature and stored in private Azure Blob Storage. Documents are never sent as email
            attachments or exposed via public URLs.
          </p>
        </div>
      </div>

      {error && (
        <div className="sl-alert-error" role="alert" style={{ marginBottom: 14 }}>
          {error}
        </div>
      )}

      <div className="sl-doc-list">
        {SLOTS.map(slot => {
          const matching = documents.filter(d => d.type === slot.type);
          const isUploading = uploadingType === slot.type;
          const canAddMore = editable && (!slot.multiple || matching.length < 5);

          return (
            <div className="sl-doc-slot" key={slot.type}>
              <div className="sl-doc-head">
                <div>
                  <strong>
                    {slot.title(licenseStatus)}
                    {slot.required ? (
                      <span className={`sl-badge ${matching.length ? "teal" : "amber"}`}>
                        {matching.length ? (
                          <>
                            <CheckCircle2 size={12} /> Supplied
                          </>
                        ) : (
                          "Required"
                        )}
                      </span>
                    ) : (
                      <span className="sl-badge">Optional</span>
                    )}
                  </strong>
                  <small>{slot.description(licenseStatus)}</small>
                </div>

                {canAddMore && (
                  <div>
                    <input
                      ref={el => {
                        inputRefs.current[slot.type] = el;
                      }}
                      type="file"
                      accept={slot.accept}
                      style={{ display: "none" }}
                      disabled={Boolean(uploadingType)}
                      onChange={e => void handleSelect(slot, e.target.files)}
                    />
                    <button
                      type="button"
                      className="sl-btn outline sm"
                      disabled={Boolean(uploadingType)}
                      onClick={() => inputRefs.current[slot.type]?.click()}
                    >
                      <Upload size={13} />
                      {matching.length && !slot.multiple ? "Replace file" : "Upload file"}
                    </button>
                  </div>
                )}
              </div>

              {isUploading && (
                <div>
                  <div className="sl-progress" aria-label="Upload progress">
                    <span style={{ width: `${progress}%` }} />
                  </div>
                  <small style={{ fontSize: 10.5, color: "#4d7872" }}>
                    Encrypting &amp; uploading to private storage… {progress}%
                  </small>
                </div>
              )}

              {matching.map(doc => (
                <div className="sl-uploaded-item" key={doc.id}>
                  <div className="sl-uploaded-meta">
                    <FileText size={15} />
                    <span>{doc.name}</span>
                    <small>
                      · {formatBytes(doc.size_bytes)} · Uploaded {new Date(doc.uploaded_at).toLocaleString()}
                    </small>
                  </div>
                  {editable && (
                    <button
                      type="button"
                      className="sl-btn danger sm"
                      disabled={removingId === doc.id || Boolean(uploadingType)}
                      onClick={() => void handleRemove(doc.id)}
                    >
                      <Trash2 size={13} />
                      {removingId === doc.id ? "Removing…" : "Remove"}
                    </button>
                  )}
                </div>
              ))}
            </div>
          );
        })}
      </div>
    </section>
  );
}
