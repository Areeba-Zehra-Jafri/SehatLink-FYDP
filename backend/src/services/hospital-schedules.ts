import { z } from "zod";

export const doctorScheduleInputSchema = z.object({
  day_name: z.enum(["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]),
  start_time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use 24-hour HH:MM time"),
  end_time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use 24-hour HH:MM time"),
  venue: z.string().trim().min(1).max(2000),
  source_url: z.string().trim().url().refine(value => ["http:", "https:"].includes(new URL(value).protocol), "Source URL must use HTTP or HTTPS"),
}).strict().refine(data => data.start_time < data.end_time, {
  message: "End time must be after start time",
  path: ["end_time"],
});

export type DoctorScheduleInput = z.infer<typeof doctorScheduleInputSchema>;

export function scheduleRange(timings: string): { start: number; end: number } | null {
  const match = timings.match(/(\d{1,2}):(\d{2})\s*(AM|PM)?\s*(?:-|–|to)\s*(\d{1,2}):(\d{2})\s*(AM|PM)?/i);
  if (!match) return null;
  const toMinutes = (hourText: string, minuteText: string, period?: string) => {
    let hour = Number(hourText);
    const minute = Number(minuteText);
    if (hour > 23 || minute > 59) return null;
    if (period) {
      if (hour < 1 || hour > 12) return null;
      hour = hour % 12 + (/PM/i.test(period) ? 12 : 0);
    }
    return hour * 60 + minute;
  };
  const start = toMinutes(match[1], match[2], match[3]);
  const end = toMinutes(match[4], match[5], match[6]);
  return start === null || end === null || start >= end ? null : { start, end };
}

export function schedulesOverlap(left: string, right: string): boolean {
  const a = scheduleRange(left);
  const b = scheduleRange(right);
  return Boolean(a && b && a.start < b.end && b.start < a.end);
}
