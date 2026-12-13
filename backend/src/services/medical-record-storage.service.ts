import { randomUUID } from "node:crypto";
import { medicalRecordsContainer } from "../config/blob";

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
  const extension = extensionsByType[file.contentType];
  const blobName = `medical-records/${randomUUID()}.${extension}`;
  const blob = medicalRecordsContainer.getBlockBlobClient(blobName);
  await blob.uploadData(file.buffer, {
    blobHTTPHeaders: { blobContentType: file.contentType },
  });
  return blobName;
}

export async function deleteMedicalDocument(blobName: string): Promise<void> {
  await medicalRecordsContainer.getBlockBlobClient(blobName).deleteIfExists();
}
