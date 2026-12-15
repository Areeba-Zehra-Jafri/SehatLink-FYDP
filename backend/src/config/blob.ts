
import { BlobServiceClient } from "@azure/storage-blob";

const connectionString = process.env.AZURE_STORAGE_CONNECTION_STRING;
const containerName = process.env.AZURE_STORAGE_CONTAINER_NAME;

if (!connectionString) {
  throw new Error("AZURE_STORAGE_CONNECTION_STRING is missing");
}

if (!containerName) {
  throw new Error("AZURE_STORAGE_CONTAINER_NAME is missing");
}

const blobServiceClient =
  BlobServiceClient.fromConnectionString(connectionString);

export const medicalRecordsContainer =
  blobServiceClient.getContainerClient(containerName);

export { blobServiceClient };
