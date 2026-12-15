import { z } from "zod";

export const OPERATIONAL_STATUSES = [
  "Available",
  "Limited",
  "Under Pressure",
  "Unavailable",
  "Unknown",
] as const;

export type OperationalStatus = (typeof OPERATIONAL_STATUSES)[number];

const httpOrEmptyUrl = z
  .union([
    z.string().trim().url().refine(value => ["http:", "https:"].includes(new URL(value).protocol), "Source URL must use HTTP or HTTPS"),
    z.literal(""),
  ])
  .nullish()
  .transform(v => (v ? v : null));

export const operationalReportInputSchema = z
  .object({
    service_id: z.number().int().positive().nullable().optional().transform(v => v ?? null),
    operational_status: z.enum(OPERATIONAL_STATUSES),
    emergency_status: z.enum(OPERATIONAL_STATUSES).nullable().optional().transform(v => v ?? null),
    icu_status: z.enum(OPERATIONAL_STATUSES).nullable().optional().transform(v => v ?? null),
    operating_hours: z.string().trim().max(250).nullish().transform(v => v || null),
    emergency_operating_hours: z.string().trim().max(250).nullish().transform(v => v || null),
    source_url: httpOrEmptyUrl,
    notes: z.string().trim().max(5000).nullish().transform(v => v || null),
  })
  .strict();

export type OperationalReportInput = z.infer<typeof operationalReportInputSchema>;

/** Operational capacity reports older than 24 hours (configurable) are flagged stale. */
export function operationalStaleHours(): number {
  const raw = Number(process.env.OPERATIONAL_STALE_HOURS || 24);
  return Number.isFinite(raw) && raw >= 1 ? raw : 24;
}

export function isReportStale(lastUpdated: string | Date | null | undefined): boolean {
  if (!lastUpdated) return true;
  const ts = new Date(lastUpdated).getTime();
  if (Number.isNaN(ts)) return true;
  return Date.now() - ts > operationalStaleHours() * 3600 * 1000;
}
