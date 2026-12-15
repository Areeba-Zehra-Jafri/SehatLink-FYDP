import { randomUUID } from "node:crypto";
import { BlobServiceClient, type ContainerClient } from "@azure/storage-blob";

const allowedTypes = new Set(["application/pdf", "image/jpeg", "image/png"]);
const maxBytes = 10 * 1024 * 1024;
const blobPrefix = "patient-records/";

let privateContainerPromise: Promise<ContainerClient> | undefined;

function configuredContainer(): ContainerClient {
  const connectionString = process.env.AZURE_STORAGE_CONNECTION_STRING?.trim();
  const containerName = process.env.AZURE_STORAGE_CONTAINER_NAME?.trim();
  if (!connectionString || !containerName) {
    throw new Error("Azure Blob storage is not configured");
  }
  return BlobServiceClient.fromConnectionString(connectionString).getContainerClient(containerName);
}

async function getPrivateContainer(): Promise<ContainerClient> {
  if (!privateContainerPromise) {
    privateContainerPromise = (async () => {
      const container = configuredContainer();
      const properties = await container.getProperties();
      if (properties.blobPublicAccess) {
        throw new Error("Azure Blob container must have public access disabled");
      }
      return container;
    })().catch((error) => {
      privateContainerPromise = undefined;
      throw error;
    });
  }
  return privateContainerPromise;
}

const UUID_PART = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
function assertReference(reference: string, prefix = "patient-records") {
  if (!new RegExp(`^${prefix}/${UUID_PART}$`).test(reference)) {
    throw new Error("Invalid private blob reference");
  }
}

export function isValidMedicalRecordBlobReference(reference: string) {
  const patientVaultReference = new RegExp(`^patient-records/${UUID_PART}$`);
  const legacyHospitalReference = new RegExp(`^medical-records/${UUID_PART}\\.(pdf|jpg|png)$`);
  return patientVaultReference.test(reference) || legacyHospitalReference.test(reference);
}

function assertMedicalRecordReference(reference: string) {
  if (!isValidMedicalRecordBlobReference(reference)) {
    throw new Error("Invalid private blob reference");
  }
}

/** Hospital registration documents live under their own prefix in the same private container. */
export const HOSPITAL_APPLICATION_PREFIX = "hospital-applications";

export async function uploadHospitalApplicationDocument(bytes: Buffer, contentType: string) {
  if (!validateFile(bytes, contentType)) throw new Error("Invalid application document file");
  const reference = `${HOSPITAL_APPLICATION_PREFIX}/${randomUUID()}`;
  const container = await getPrivateContainer();
  await container.getBlockBlobClient(reference).uploadData(bytes, {
    conditions: { ifNoneMatch: "*" },
    blobHTTPHeaders: { blobContentType: contentType, blobCacheControl: "no-store" },
  });
  return reference;
}

export async function readHospitalApplicationDocument(reference: string) {
  assertReference(reference, HOSPITAL_APPLICATION_PREFIX);
  const container = await getPrivateContainer();
  const blob = container.getBlobClient(reference);
  const properties = await blob.getProperties();
  if (!properties.contentLength || properties.contentLength > maxBytes) throw new Error("Stored document exceeds the download limit");
  const contentType = (properties.contentType || "").split(";")[0].trim().toLowerCase();
  if (!allowedTypes.has(contentType)) throw new Error("Stored document content type is not allowed");
  const bytes = await blob.downloadToBuffer(0, properties.contentLength);
  if (bytes.length !== properties.contentLength || !validateFile(bytes, contentType)) throw new Error("Stored document failed integrity validation");
  return { bytes, contentType };
}

export async function deleteHospitalApplicationDocument(reference: string) {
  assertReference(reference, HOSPITAL_APPLICATION_PREFIX);
  const container = await getPrivateContainer();
  await container.getBlobClient(reference).deleteIfExists({ deleteSnapshots: "include" });
}

export const HOSPITAL_LOGO_PREFIX = "hospital-logos";
const logoTypes = new Set(["image/jpeg", "image/png"]);
const maxLogoBytes = 2 * 1024 * 1024;

export function validateLogoFile(bytes: Buffer, contentType: string) {
  return logoTypes.has(contentType) && bytes.length > 0 && bytes.length <= maxLogoBytes && validateFile(bytes, contentType);
}

export async function uploadHospitalLogo(bytes: Buffer, contentType: string) {
  if (!validateLogoFile(bytes, contentType)) throw new Error("Invalid hospital logo image");
  const reference = `${HOSPITAL_LOGO_PREFIX}/${randomUUID()}`;
  const container = await getPrivateContainer();
  await container.getBlockBlobClient(reference).uploadData(bytes, {
    conditions: { ifNoneMatch: "*" },
    blobHTTPHeaders: { blobContentType: contentType, blobCacheControl: "no-store" },
  });
  return reference;
}

export async function readHospitalLogo(reference: string) {
  assertReference(reference, HOSPITAL_LOGO_PREFIX);
  const container = await getPrivateContainer();
  const blob = container.getBlobClient(reference);
  const properties = await blob.getProperties();
  if (!properties.contentLength || properties.contentLength > maxLogoBytes) throw new Error("Stored logo exceeds size limit");
  const contentType = (properties.contentType || "").split(";")[0].trim().toLowerCase();
  if (!logoTypes.has(contentType)) throw new Error("Stored logo content type is not allowed");
  const bytes = await blob.downloadToBuffer(0, properties.contentLength);
  if (bytes.length !== properties.contentLength || !validateLogoFile(bytes, contentType)) throw new Error("Stored logo failed integrity validation");
  return { bytes, contentType };
}

export async function deleteHospitalLogo(reference: string) {
  assertReference(reference, HOSPITAL_LOGO_PREFIX);
  const container = await getPrivateContainer();
  await container.getBlobClient(reference).deleteIfExists({ deleteSnapshots: "include" });
}

export function validateFile(file: Buffer, contentType: string) {
  if (!allowedTypes.has(contentType) || file.length === 0 || file.length > maxBytes) return false;
  if (contentType === "application/pdf") return file.subarray(0, 5).toString("ascii") === "%PDF-";
  if (contentType === "image/png") return file.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  return file.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]));
}

export async function uploadPrivateBlob(bytes: Buffer, contentType: string) {
  if (!validateFile(bytes, contentType)) throw new Error("Invalid medical document file");
  const reference = `${blobPrefix}${randomUUID()}`;
  const container = await getPrivateContainer();
  const blob = container.getBlockBlobClient(reference);
  await blob.uploadData(bytes, {
    conditions: { ifNoneMatch: "*" },
    blobHTTPHeaders: { blobContentType: contentType, blobCacheControl: "no-store" },
  });
  return reference;
}

export async function readPrivateBlob(reference: string) {
  assertMedicalRecordReference(reference);
  const container = await getPrivateContainer();
  const blob = container.getBlobClient(reference);
  const properties = await blob.getProperties();
  if (!properties.contentLength || properties.contentLength > maxBytes) {
    throw new Error("Stored document exceeds the download limit");
  }
  const contentType = (properties.contentType || "").split(";")[0].trim().toLowerCase();
  if (!allowedTypes.has(contentType)) throw new Error("Stored document content type is not allowed");
  const bytes = await blob.downloadToBuffer(0, properties.contentLength);
  if (bytes.length !== properties.contentLength || !validateFile(bytes, contentType)) {
    throw new Error("Stored document failed integrity validation");
  }
  return { bytes, contentType };
}

export async function deletePrivateBlob(reference: string) {
  assertMedicalRecordReference(reference);
  const container = await getPrivateContainer();
  await container.getBlobClient(reference).deleteIfExists({ deleteSnapshots: "include" });
}

/** Performs a read-only request against the configured existing container. */
export async function checkBlobStorageConnectivity() {
  const container = await getPrivateContainer();
  const properties = await container.getProperties();
  return { reachable: true as const, private: !properties.blobPublicAccess };
}

/** Returns only a safe error identifier; SDK error messages can contain request URLs. */
export function safeBlobErrorCode(error: unknown) {
  if (!error || typeof error !== "object") return "AzureBlobError";
  const candidate = error as { code?: unknown; statusCode?: unknown; name?: unknown };
  if (typeof candidate.code === "string" && /^[A-Za-z0-9_-]{1,80}$/.test(candidate.code)) return candidate.code;
  if (typeof candidate.statusCode === "number") return `HTTP${candidate.statusCode}`;
  if (typeof candidate.name === "string" && /^[A-Za-z0-9_-]{1,80}$/.test(candidate.name)) return candidate.name;
  return "AzureBlobError";
}
