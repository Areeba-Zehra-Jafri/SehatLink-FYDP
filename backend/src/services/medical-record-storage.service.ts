import { deletePrivateBlob, readPrivateBlob, uploadPrivateBlob } from "./blob-storage";

export const MAX_MEDICAL_DOCUMENT_BYTES = 10 * 1024 * 1024;

export interface MedicalDocument {
  buffer: Buffer;
  contentType: string;
  originalName: string;
}

const extensionsByType: Record<string, string> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
};

export function validateMedicalDocument(file: MedicalDocument): string | null {
  if (file.buffer.length === 0 || file.buffer.length > MAX_MEDICAL_DOCUMENT_BYTES) {
    return "Document must be between 1 byte and 10 MB";
  }
  const extension = file.originalName.split(".").pop()?.toLowerCase();
  const expectedExtension = extensionsByType[file.contentType];
  if (!expectedExtension || extension !== expectedExtension && !(expectedExtension === "jpg" && extension === "jpeg")) {
    return "File extension and content type must match an allowed document format";
  }

  const b = file.buffer;
  const isPdf = b.length >= 5 && b.subarray(0, 5).toString("ascii") === "%PDF-";
  const isJpeg = b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
  const isPng = b.length >= 8 && b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  const validSignature = file.contentType === "application/pdf" ? isPdf
    : file.contentType === "image/jpeg" ? isJpeg : isPng;
  return validSignature ? null : "File content does not match its declared type";
}

export async function uploadMedicalDocument(file: MedicalDocument): Promise<string> {
  const validation = validateMedicalDocument(file);
  if (validation) throw new Error(validation);
  // Store under the shared private record prefix so uploads and reads use the
  // same generated-reference and integrity checks.
  return uploadPrivateBlob(file.buffer, file.contentType);
}

export async function deleteMedicalDocument(blobName: string): Promise<void> {
  await deletePrivateBlob(blobName);
}

export const readMedicalDocument = readPrivateBlob;
