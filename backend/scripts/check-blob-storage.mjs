import "dotenv/config";
import storage from "../dist/services/blob-storage.js";

async function main() {
  try {
    const result = await storage.checkBlobStorageConnectivity();
    if (!result.private) {
      console.error("Azure Blob Storage is reachable, but the configured container is public. Disable public access before use.");
      process.exitCode = 1;
      return;
    }
    console.log("Azure Blob Storage connectivity succeeded. The existing container is private; no blobs were created or changed.");
  } catch (error) {
    console.error(`Azure Blob Storage connectivity failed (${storage.safeBlobErrorCode(error)}). Check the backend configuration and access permissions; credentials were not displayed.`);
    process.exitCode = 1;
  }
}

void main();
