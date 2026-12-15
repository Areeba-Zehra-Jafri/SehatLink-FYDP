# Service catalog deduplication

Migration `002_deduplicate_service_catalog.sql` consolidates case-only duplicates and the reviewed aliases Blood Testing/Blood Tests, Urine Testing/Urine Tests, and pulmonary function test/PFT labels. It preserves facility service and operational information references, and adds a unique normalized-name index. Digital X-Ray remains distinct from X-Ray.

Run the dry run first, then apply using a database role that owns the three affected tables (`service`, `facility_service`, `hospital_operational_info`):

```powershell
cd C:\SehatLink\backend
npm run services:dedupe:dry-run
npm run services:dedupe:apply
```

The migration is transactional. The dry-run executes the migration and integrity checks, then rolls the transaction back. The apply command commits only if links are consistent and no dangling service references remain. The scripts use the existing `src/config/db.ts` pool and never print connection credentials.
