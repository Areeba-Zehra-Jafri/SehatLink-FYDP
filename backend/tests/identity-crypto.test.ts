import assert from "node:assert/strict";
import { test } from "node:test";
import { identityLookupDigest, normalizePakistaniCnic, protectIdentity } from "../src/services/identity-crypto";

test("CNIC normalization accepts 13 digits with or without separators",()=>{
  assert.equal(normalizePakistaniCnic("42101-1234567-1"),"4210112345671");
  assert.equal(normalizePakistaniCnic("4210112345671"),"4210112345671");
  assert.equal(normalizePakistaniCnic("42101-123-1"),null);
});

test("identity lookup is keyed and encrypted data does not contain the raw CNIC",()=>{
  const previousEncryption=process.env.IDENTITY_ENCRYPTION_KEY;const previousLookup=process.env.IDENTITY_LOOKUP_KEY;
  process.env.IDENTITY_ENCRYPTION_KEY=Buffer.alloc(32,7).toString("base64");process.env.IDENTITY_LOOKUP_KEY=Buffer.alloc(32,9).toString("base64");
  try{
    const cnic="4210112345671";const encrypted=protectIdentity(cnic);
    assert.deepEqual(encrypted.lookup,identityLookupDigest(cnic));
    assert.notEqual(encrypted.ciphertext.toString("utf8"),cnic);
    assert.equal(encrypted.iv.length,12);assert.equal(encrypted.authTag.length,16);
  }finally{
    if(previousEncryption===undefined)delete process.env.IDENTITY_ENCRYPTION_KEY;else process.env.IDENTITY_ENCRYPTION_KEY=previousEncryption;
    if(previousLookup===undefined)delete process.env.IDENTITY_LOOKUP_KEY;else process.env.IDENTITY_LOOKUP_KEY=previousLookup;
  }
});
