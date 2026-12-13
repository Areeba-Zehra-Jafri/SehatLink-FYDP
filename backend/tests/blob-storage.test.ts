import assert from "node:assert/strict";
import { test } from "node:test";
import { readPrivateBlob, safeBlobErrorCode, validateFile } from "../src/services/blob-storage";

test("private upload accepts only matching PDF, JPEG and PNG signatures",()=>{
  assert.equal(validateFile(Buffer.from("%PDF-1.7 synthetic"),"application/pdf"),true);
  assert.equal(validateFile(Buffer.from([0xff,0xd8,0xff,0x00]),"image/jpeg"),true);
  assert.equal(validateFile(Buffer.from([137,80,78,71,13,10,26,10,0]),"image/png"),true);
  assert.equal(validateFile(Buffer.from("not a pdf"),"application/pdf"),false);
  assert.equal(validateFile(Buffer.from("%PDF-1.7"),"text/plain"),false);
  assert.equal(validateFile(Buffer.alloc(0),"image/png"),false);
});

test("private upload rejects empty or oversized files",()=>{
  assert.equal(validateFile(Buffer.alloc(10*1024*1024+1),"application/pdf"),false);
});

test("stored blob references must be generated patient-record UUID references",async()=>{
  await assert.rejects(readPrivateBlob("../../other-container/file"),/Invalid private blob reference/);
  await assert.rejects(readPrivateBlob("patient-records/not-a-uuid"),/Invalid private blob reference/);
});

test("Azure errors are reported without returning request details",()=>{
  assert.equal(safeBlobErrorCode({code:"AuthenticationFailed",message:"secret connection string"}),"AuthenticationFailed");
  assert.equal(safeBlobErrorCode({message:"https://account.blob.core.windows.net/container?sig=secret"}),"AzureBlobError");
});
