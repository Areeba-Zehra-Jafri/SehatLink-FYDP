import assert from "node:assert/strict";

const apiBase=(process.env.API_BASE_URL||"http://127.0.0.1:5000/api").replace(/\/$/,"");
const results=[];
async function check(name,path,expectedStatus,validate){
  const response=await fetch(`${apiBase}${path}`,{headers:{Accept:"application/json"}});
  const body=await response.json().catch(()=>null);
  assert.equal(response.status,expectedStatus,`${name}: HTTP ${response.status}`);
  if(validate)assert.equal(validate(body),true,`${name}: response did not match expected shape`);
  results.push(`${name}: passed (${response.status})`);
}

await check("health uses the running database","/health",200,body=>body?.status==="healthy"&&body?.database==="connected");
await check("guest can browse public facilities","/facilities?limit=1&page=1",200,body=>body?.success===true&&Array.isArray(body?.data));
await check("patient profile rejects guest","/patients/me",401);
await check("records reject guest","/records",401);
await check("vault rejects guest","/vault/status",401);
await check("hospital requests reject guest","/hospital/access-requests",401);
const invalid=await fetch(`${apiBase}/auth/register`,{method:"POST",headers:{"Content-Type":"application/json"},body:"{}"});
assert.equal(invalid.status,400,"empty registration must fail validation before database writes");
results.push("registration rejects invalid input before database writes: passed (400)");

for(const result of results)process.stdout.write(`${result}\n`);
