import { createCipheriv, createHmac, randomBytes } from "node:crypto";

function keys(){
  const encryption=Buffer.from(process.env.IDENTITY_ENCRYPTION_KEY||"","base64");
  const lookup=Buffer.from(process.env.IDENTITY_LOOKUP_KEY||"","base64");
  if(encryption.length!==32||lookup.length<32)throw new Error("Identity encryption keys are not configured");
  return {encryption,lookup};
}

export function normalizePakistaniCnic(value:string){
  const digits=value.replace(/[^0-9]/g,"");
  return /^\d{13}$/.test(digits)?digits:null;
}

export function identityLookupDigest(cnicDigits:string){
  const {lookup}=keys();
  return createHmac("sha256",lookup).update(cnicDigits).digest();
}

export function protectIdentity(cnicDigits:string){
  const {encryption}=keys();
  const iv=randomBytes(12);const cipher=createCipheriv("aes-256-gcm",encryption,iv);
  const ciphertext=Buffer.concat([cipher.update(cnicDigits,"utf8"),cipher.final()]);
  return {lookup:identityLookupDigest(cnicDigits),ciphertext,iv,authTag:cipher.getAuthTag()};
}
