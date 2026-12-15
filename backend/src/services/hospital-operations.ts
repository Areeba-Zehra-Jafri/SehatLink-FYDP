import { z } from "zod";

export const OPERATIONAL_STATUSES = [
  "Available",
  "Limited",
  "Under Pressure",
  "Unavailable",
  "Unknown",
] as const;

export type OperationalStatus = (typeof OPERATIONAL_STATUSES)[number];

const nonNegativeInt = z.number().int().min(0).max(100000).nullable().optional().transform(v => v ?? null);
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
    total_capacity: nonNegativeInt,
    occupied_beds: nonNegativeInt,
    available_capacity: nonNegativeInt,
    general_ward_total: nonNegativeInt,
    general_ward_available: nonNegativeInt,
    icu_total: nonNegativeInt,
    icu_available: nonNegativeInt,
    emergency_beds_total: nonNegativeInt,
    emergency_beds_available: nonNegativeInt,
    operating_hours: z.string().trim().max(250).nullish().transform(v => v || null),
    emergency_operating_hours: z.string().trim().max(250).nullish().transform(v => v || null),
    last_updated: z.iso.datetime({ offset: true }).optional(),
    source_url: httpOrEmptyUrl,
    notes: z.string().trim().max(5000).nullish().transform(v => v || null),
  })
  .strict()
  .superRefine((data, ctx) => {
    const checkPair = (
      avail: number | null,
      total: number | null,
      field: string,
      label: string,
    ) => {
      if (avail !== null && total !== null && avail > total) {
        ctx.addIssue({
          code: "custom",
          path: [field],
          message: `Available ${label} cannot exceed total ${label}.`,
        });
      }
    };

    checkPair(data.available_capacity, data.total_capacity, "available_capacity", "beds/capacity");
    checkPair(data.general_ward_available, data.general_ward_total, "general_ward_available", "general ward beds");
    checkPair(data.icu_available, data.icu_total, "icu_available", "ICU beds");
    checkPair(data.emergency_beds_available, data.emergency_beds_total, "emergency_beds_available", "emergency beds");

    if (data.occupied_beds !== null && data.total_capacity !== null && data.occupied_beds > data.total_capacity) {
      ctx.addIssue({
        code: "custom",
        path: ["occupied_beds"],
        message: "Occupied beds cannot exceed total beds.",
      });
    }
    if (
      data.occupied_beds !== null &&
      data.available_capacity !== null &&
      data.total_capacity !== null &&
      data.occupied_beds + data.available_capacity > data.total_capacity
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["available_capacity"],
        message: "Occupied beds plus available beds cannot exceed total beds.",
      });
    }
  });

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
