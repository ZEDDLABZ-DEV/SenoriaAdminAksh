import { ApiError, errorMessage } from "@/lib/api/errors";
import type {
  VisitReportPeriod,
  VisitReportRow,
  VisitReportStatusFilter,
  VisitReportTimeAdjustment,
} from "@/lib/api/types";
import { formatClock, formatWeekdayDate, fullName, humanizeCode, minutesFromHhmm, todayInputValue, toHhmm } from "@/lib/format";

export const VISIT_REPORT_TIME_ZONE = "America/Vancouver";
export const VISIT_REPORT_PAGE_SIZE = 20;
export const VISIT_REPORT_MAX_RANGE_DAYS = 366;

export const VISIT_REPORT_HEADERS = {
  "X-Timezone": VISIT_REPORT_TIME_ZONE,
} as const;

export interface VisitReportRequest {
  period: VisitReportPeriod;
  date: string;
  from: string;
  to: string;
  caregiverId: string;
  clientId: string;
  status: VisitReportStatusFilter;
  page: number;
}

export const PERIOD_OPTIONS: Array<{ value: VisitReportPeriod; label: string }> = [
  { value: "daily", label: "Daily" },
  { value: "weekly", label: "Weekly" },
  { value: "monthly", label: "Monthly" },
  { value: "custom", label: "Custom" },
];

export const STATUS_OPTIONS: Array<{ value: VisitReportStatusFilter; label: string }> = [
  { value: "completed", label: "Completed" },
  { value: "pending", label: "Pending" },
  { value: "missed", label: "Missed" },
  { value: "cancelled", label: "Cancelled" },
  { value: "all", label: "All" },
];

export function calendarDateInTimeZone(timeZone: string, now = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(now);
    const year = parts.find((part) => part.type === "year")?.value;
    const month = parts.find((part) => part.type === "month")?.value;
    const day = parts.find((part) => part.type === "day")?.value;
    if (year && month && day) return `${year}-${month}-${day}`;
  } catch {
    return todayInputValue(now);
  }
  return todayInputValue(now);
}

export function reportToday(now = new Date()): string {
  return calendarDateInTimeZone(VISIT_REPORT_TIME_ZONE, now);
}

function parseIsoDate(value: string): { year: number; month: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return { year, month, day };
}

export function inclusiveDayCount(from: string, to: string): number | null {
  const start = parseIsoDate(from);
  const end = parseIsoDate(to);
  if (!start || !end) return null;
  const ms =
    Date.UTC(end.year, end.month - 1, end.day) - Date.UTC(start.year, start.month - 1, start.day);
  return Math.round(ms / 86_400_000) + 1;
}

export function reportFilterMessage(input: Pick<VisitReportRequest, "period" | "date" | "from" | "to">): string {
  if (input.period === "custom") {
    if (!parseIsoDate(input.from) || !parseIsoDate(input.to)) return "Choose a start and end date.";
    const days = inclusiveDayCount(input.from, input.to);
    if (days == null) return "Choose a start and end date.";
    if (days < 1) return "The end date must be on or after the start date.";
    if (days > VISIT_REPORT_MAX_RANGE_DAYS) return "Choose a range of 366 days or fewer.";
    return "";
  }
  if (!parseIsoDate(input.date)) return "Choose a date.";
  return "";
}

export function visitReportQuery(
  input: VisitReportRequest,
  mode: "list" | "export",
): Record<string, string | number> {
  const query: Record<string, string | number> = {
    period: input.period,
    status: input.status,
  };
  if (input.period === "custom") {
    query.from = input.from;
    query.to = input.to;
  } else {
    query.date = input.date;
  }
  if (input.caregiverId) query.caregiverId = input.caregiverId;
  if (input.clientId) query.clientId = input.clientId;
  if (mode === "list") {
    query.page = input.page;
    query.pageSize = VISIT_REPORT_PAGE_SIZE;
  }
  return query;
}

export function reportRequestError(error: unknown): string {
  if (!(error instanceof ApiError)) return errorMessage(error);
  const range = error.fields.range?.trim();
  if (error.status === 422 && range) {
    const message = error.message.trim();
    if (message && message !== "Validation failed" && message !== "Request failed") {
      return message.toLowerCase().includes("narrow") ? message : `${message} Narrow the filters and try again.`;
    }
    return `Narrow the filters and try again. ${range}`;
  }
  if (error.message.trim() === "Validation failed") {
    const details = Object.values(error.fields)
      .map((value) => value.trim())
      .filter(Boolean);
    if (details.length > 0) return details.join(" ");
  }
  return error.message || errorMessage(error);
}

export function formatCompletionRate(value: number | null | undefined): string {
  if (value == null || Number.isNaN(value)) return "—";
  const percent = Math.round(value * 1000) / 10;
  return Number.isInteger(percent) ? `${percent}%` : `${percent.toFixed(1)}%`;
}

export function formatReportTimestamp(value: string | null | undefined, timeZone: string): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const zone = timeZone.trim() || VISIT_REPORT_TIME_ZONE;
  const options: Intl.DateTimeFormatOptions = {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: zone,
  };
  try {
    return new Intl.DateTimeFormat("en-GB", options).format(date);
  } catch {
    return new Intl.DateTimeFormat("en-GB", { ...options, timeZone: VISIT_REPORT_TIME_ZONE }).format(date);
  }
}

export function formatReportWindow(from: string, to: string): string {
  if (!from && !to) return "—";
  if (from === to || !to) return formatWeekdayDate(from);
  if (!from) return formatWeekdayDate(to);
  return `${formatWeekdayDate(from)} – ${formatWeekdayDate(to)}`;
}

export function visitDayStatusLabel(status: string): string {
  if (status === "completed") return "Completed";
  if (status === "pending") return "Pending";
  if (status === "missed") return "Missed";
  if (status === "cancelled") return "Cancelled";
  return humanizeCode(status);
}

export function visitDayStatusTone(status: string): "good" | "warn" | "bad" | "neutral" {
  if (status === "completed") return "good";
  if (status === "missed") return "warn";
  if (status === "cancelled") return "bad";
  return "neutral";
}

export function arrivalLabel(arrival: VisitReportRow["arrival"]): string {
  if (arrival.status === "late") {
    if (arrival.minutesLate == null) return "Late";
    return `Late by ${formatMinuteCount(arrival.minutesLate)}`;
  }
  if (arrival.status === "on_time") {
    if ((arrival.minutesEarly ?? 0) > 0) return `${formatMinuteCount(arrival.minutesEarly ?? 0)} early`;
    return "On time";
  }
  if (arrival.status === "no_check_in") return "No check-in";
  return humanizeCode(arrival.status);
}

function formatMinuteCount(value: number): string {
  const minutes = Math.round(value);
  return minutes === 1 ? "1 minute" : `${minutes} minutes`;
}

export function itemTypeLabel(itemType: string): string {
  if (itemType === "task") return "Task";
  if (itemType === "medication") return "Medication";
  if (itemType === "diet") return "Diet";
  if (itemType === "hygiene") return "Hygiene";
  return humanizeCode(itemType);
}

export function formatVisitLocation(row: Pick<VisitReportRow, "locationStreet" | "locationCity" | "locationState" | "locationZipCode">): string {
  return [row.locationStreet, row.locationCity, row.locationState, row.locationZipCode]
    .map((part) => part.trim())
    .filter(Boolean)
    .join(", ");
}

export function visitRowKey(row: VisitReportRow, index: number): string {
  if (row.dailyVisitId) return row.dailyVisitId;
  return `${row.appointmentId}:${row.serviceDate}:${index}`;
}

export function sameVisitRow(left: VisitReportRow, right: VisitReportRow): boolean {
  if (left.dailyVisitId && right.dailyVisitId) return left.dailyVisitId === right.dailyVisitId;
  return left.appointmentId === right.appointmentId && left.serviceDate === right.serviceDate;
}

/**
 * Corrected times win. Hour labels come from the reloaded report row when it has
 * them, because a time edit recalculates hours used and the correction body can omit that label.
 */
export function mergeTimeCorrection(
  current: VisitReportRow,
  corrected: VisitReportRow,
  hoursFrom: "current" | "corrected" = "current",
): VisitReportRow {
  const hours = hoursFrom === "corrected" ? corrected : current;
  const hoursFallback = hoursFrom === "corrected" ? current : corrected;
  return {
    ...current,
    ...corrected,
    scheduledStartTime: corrected.scheduledStartTime || current.scheduledStartTime,
    scheduledEndTime: corrected.scheduledEndTime || current.scheduledEndTime,
    scheduledHours: corrected.scheduledHours ?? current.scheduledHours,
    scheduledHoursLabel: corrected.scheduledHoursLabel ?? current.scheduledHoursLabel,
    checkInAt: corrected.checkInAt ?? current.checkInAt,
    completedAt: corrected.completedAt ?? current.completedAt,
    hoursUsed: hours.hoursUsed ?? hoursFallback.hoursUsed,
    hoursUsedLabel: hours.hoursUsedLabel ?? hoursFallback.hoursUsedLabel,
    originalHours: hours.originalHours ?? hoursFallback.originalHours,
    originalHoursLabel: hours.originalHoursLabel ?? hoursFallback.originalHoursLabel,
    adjustedHours: hours.adjustedHours ?? hoursFallback.adjustedHours,
    adjustedHoursLabel: hours.adjustedHoursLabel ?? hoursFallback.adjustedHoursLabel,
    adjustments: hours.adjustments.length > 0 ? hours.adjustments : hoursFallback.adjustments,
    timeAdjustments: corrected.timeAdjustments.length > 0 ? corrected.timeAdjustments : current.timeAdjustments,
    arrival: hoursFrom === "current" && current.arrival.status ? current.arrival : corrected.arrival.status ? corrected.arrival : current.arrival,
  };
}

export function personLabel(person: { firstName: string; lastName: string } | null | undefined, fallback = "—"): string {
  if (!person) return fallback;
  return fullName(person.firstName, person.lastName, fallback);
}

export function adjustedHoursParts(value: number | null): { hours: string; minutes: string } {
  if (value == null || !Number.isFinite(value)) return { hours: "", minutes: "" };
  const totalMinutes = Math.max(0, Math.round(value * 60));
  return {
    hours: String(Math.floor(totalMinutes / 60)),
    minutes: String(totalMinutes % 60),
  };
}

/** Hours and minutes become the same 0–24 number the hours endpoint already accepts. A blank field counts as 0. */
export function adjustedHoursFromParts(
  hoursText: string,
  minutesText: string,
): { hours: number } | { fields: { hours?: string; minutes?: string } } {
  const hoursTrim = hoursText.trim();
  const minutesTrim = minutesText.trim();
  if (!hoursTrim && !minutesTrim) return { fields: { hours: "Enter hours and minutes." } };

  const fields: { hours?: string; minutes?: string } = {};
  if (hoursTrim && !/^\d+$/.test(hoursTrim)) fields.hours = "Enter whole hours from 0 to 24.";
  if (minutesTrim && !/^\d+$/.test(minutesTrim)) fields.minutes = "Enter minutes from 0 to 59.";
  const hours = hoursTrim && !fields.hours ? Number(hoursTrim) : 0;
  const minutes = minutesTrim && !fields.minutes ? Number(minutesTrim) : 0;
  if (!fields.hours && (hours < 0 || hours > 24)) fields.hours = "Enter whole hours from 0 to 24.";
  if (!fields.minutes && minutesTrim && (minutes < 0 || minutes > 59)) {
    fields.minutes = "Enter minutes from 0 to 59.";
  }
  if (!fields.hours && !fields.minutes && hours === 24 && minutes > 0) {
    fields.minutes = "Minutes must be 0 when hours are 24.";
  }
  if (fields.hours || fields.minutes) return { fields };
  const adjusted = Math.round(((hours * 60 + minutes) * 100) / 60) / 100;
  if (adjusted > 24) return { fields: { hours: "Enter a duration of 24 hours or less." } };
  return { hours: adjusted };
}

export function validateCorrectionReason(value: string): { reason: string } | { error: string } {
  const reason = value.trim();
  if (!reason) return { error: "Enter a reason." };
  if (reason.length > 500) return { error: "Reason must be 500 characters or fewer." };
  return { reason };
}

const CLOCK_TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface VisitTimeBaseline {
  scheduledStartTime: string;
  scheduledEndTime: string;
  checkInAt: string | null;
  completedAt: string | null;
}

export interface VisitTimeDraft {
  scheduledStartTime: string;
  scheduledEndTime: string;
  checkInDate: string;
  checkInTime: string;
  completedDate: string;
  completedTime: string;
  reason: string;
}

export interface VisitTimeCorrectionBody {
  reason: string;
  scheduledStartTime?: string;
  scheduledEndTime?: string;
  checkInAt?: string;
  completedAt?: string;
}

interface ZonedClock {
  date: string;
  time: string;
  second: string;
}

function reportZone(timeZone: string): string {
  const zone = timeZone.trim();
  return zone || VISIT_REPORT_TIME_ZONE;
}

function readZonedClock(instant: Date, timeZone: string): ZonedClock | null {
  let parts: Intl.DateTimeFormatPart[];
  try {
    parts = new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    }).formatToParts(instant);
  } catch {
    return null;
  }
  const read = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? "";
  const year = Number(read("year"));
  const month = Number(read("month"));
  let day = Number(read("day"));
  let hour = Number(read("hour"));
  const minute = Number(read("minute"));
  const second = Number(read("second"));
  if (![year, month, day, hour, minute, second].every((part) => Number.isInteger(part))) return null;
  if (hour === 24) {
    const next = new Date(Date.UTC(year, month - 1, day + 1));
    day = next.getUTCDate();
    const nextMonth = next.getUTCMonth() + 1;
    const nextYear = next.getUTCFullYear();
    return {
      date: `${nextYear}-${String(nextMonth).padStart(2, "0")}-${String(day).padStart(2, "0")}`,
      time: `00:${String(minute).padStart(2, "0")}`,
      second: String(second).padStart(2, "0"),
    };
  }
  return {
    date: `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`,
    time: `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`,
    second: String(second).padStart(2, "0"),
  };
}

function clockInZone(value: string | null | undefined, timeZone: string): { date: string; time: string } | null {
  if (!value) return null;
  const instant = new Date(value);
  if (Number.isNaN(instant.getTime())) return null;
  const zone = reportZone(timeZone);
  const parts = readZonedClock(instant, zone) ?? (zone === VISIT_REPORT_TIME_ZONE ? null : readZonedClock(instant, VISIT_REPORT_TIME_ZONE));
  if (!parts) return null;
  return { date: parts.date, time: parts.time };
}

function zoneOffsetMs(instant: Date, timeZone: string): number | null {
  const parts = readZonedClock(instant, timeZone);
  if (!parts) return null;
  const [year, month, day] = parts.date.split("-").map(Number);
  const [hour, minute] = parts.time.split(":").map(Number);
  const asUtc = Date.UTC(year, month - 1, day, hour, minute, Number(parts.second));
  return asUtc - instant.getTime();
}

function zonedDateTimeToIso(date: string, time: string, timeZone: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !CLOCK_TIME.test(time)) return null;
  const zone = reportZone(timeZone);
  const [year, month, day] = date.split("-").map(Number);
  const [hour, minute] = time.split(":").map(Number);
  const wallAsUtc = Date.UTC(year, month - 1, day, hour, minute, 0, 0);
  let utc = wallAsUtc;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const offset = zoneOffsetMs(new Date(utc), zone);
    if (offset == null) return null;
    const next = wallAsUtc - offset;
    if (next === utc) break;
    utc = next;
  }
  const instant = new Date(utc);
  const parts = readZonedClock(instant, zone);
  if (!parts || parts.date !== date || parts.time !== time) return null;
  return instant.toISOString();
}

export function visitTimeDraft(baseline: VisitTimeBaseline, timeZone: string): VisitTimeDraft {
  const checkIn = clockInZone(baseline.checkInAt, timeZone);
  const completed = clockInZone(baseline.completedAt, timeZone);
  return {
    scheduledStartTime: toHhmm(baseline.scheduledStartTime),
    scheduledEndTime: toHhmm(baseline.scheduledEndTime),
    checkInDate: checkIn?.date ?? "",
    checkInTime: checkIn?.time ?? "",
    completedDate: completed?.date ?? "",
    completedTime: completed?.time ?? "",
    reason: "",
  };
}

function instantEdit(
  initialIso: string | null,
  date: string,
  time: string,
  timeZone: string,
): { changed: boolean; iso: string | null; error: string } {
  const dateValue = date.trim();
  const timeValue = time.trim();
  const shown = clockInZone(initialIso, timeZone);
  if ((shown?.date ?? "") === dateValue && (shown?.time ?? "") === timeValue) {
    return { changed: false, iso: initialIso, error: "" };
  }
  if (!dateValue || !timeValue) return { changed: false, iso: null, error: "Enter a date and time." };
  const iso = zonedDateTimeToIso(dateValue, timeValue, timeZone);
  if (!iso) return { changed: false, iso: null, error: "Enter a valid date and time." };
  return { changed: true, iso, error: "" };
}

export function buildVisitTimeCorrection(
  baseline: VisitTimeBaseline,
  draft: VisitTimeDraft,
  timeZone: string,
): { body: VisitTimeCorrectionBody } | { fields: Record<string, string> } {
  const fields: Record<string, string> = {};
  const reasonResult = validateCorrectionReason(draft.reason);
  if ("error" in reasonResult) fields.reason = reasonResult.error;

  const start = draft.scheduledStartTime.trim();
  const end = draft.scheduledEndTime.trim();
  const scheduledChanged = start !== toHhmm(baseline.scheduledStartTime) || end !== toHhmm(baseline.scheduledEndTime);
  if (scheduledChanged) {
    if (!CLOCK_TIME.test(start)) fields.scheduledStartTime = "Enter a start time.";
    if (!CLOCK_TIME.test(end)) fields.scheduledEndTime = "Enter an end time.";
    if (!fields.scheduledStartTime && !fields.scheduledEndTime) {
      const startMinutes = minutesFromHhmm(start);
      const endMinutes = minutesFromHhmm(end);
      if (startMinutes == null || endMinutes == null || endMinutes <= startMinutes) {
        fields.scheduledEndTime = "End time must be after the start time.";
      }
    }
  }

  const checkIn = instantEdit(baseline.checkInAt, draft.checkInDate, draft.checkInTime, timeZone);
  const completed = instantEdit(baseline.completedAt, draft.completedDate, draft.completedTime, timeZone);
  if (checkIn.error) fields.checkInAt = checkIn.error;
  if (completed.error) fields.completedAt = completed.error;

  const resultingCheckIn = checkIn.changed ? checkIn.iso : baseline.checkInAt;
  const resultingCompleted = completed.changed ? completed.iso : baseline.completedAt;
  if ((checkIn.changed || completed.changed) && !fields.checkInAt && !fields.completedAt && resultingCheckIn && resultingCompleted) {
    const checkMs = new Date(resultingCheckIn).getTime();
    const doneMs = new Date(resultingCompleted).getTime();
    if (Number.isFinite(checkMs) && Number.isFinite(doneMs)) {
      if (doneMs < checkMs) fields.completedAt = "Completed time must be at or after check-in.";
      else if (doneMs - checkMs > DAY_MS) fields.completedAt = "Completed time must be at most 24 hours after check-in.";
    }
  }

  const body: VisitTimeCorrectionBody = {
    reason: "reason" in reasonResult ? reasonResult.reason : draft.reason.trim(),
  };
  if (scheduledChanged && !fields.scheduledStartTime && !fields.scheduledEndTime) {
    body.scheduledStartTime = start;
    body.scheduledEndTime = end;
  }
  if (checkIn.changed && checkIn.iso && !fields.checkInAt) body.checkInAt = checkIn.iso;
  if (completed.changed && completed.iso && !fields.completedAt) body.completedAt = completed.iso;

  const hasTime = body.scheduledStartTime != null || body.checkInAt != null || body.completedAt != null;
  const timeFieldError = Boolean(
    fields.scheduledStartTime || fields.scheduledEndTime || fields.checkInAt || fields.completedAt,
  );
  if (!hasTime && !timeFieldError) fields.body = "At least one time is required";
  if (Object.keys(fields).length > 0) return { fields };
  return { body };
}

function clockWindow(start: string | null, end: string | null): string {
  if (!start && !end) return "—";
  return `${formatClock(start)} – ${formatClock(end)}`;
}

export function timeAdjustmentLines(adjustment: VisitReportTimeAdjustment, timeZone: string): string[] {
  const lines: string[] = [];
  const scheduledChanged = [
    adjustment.previousScheduledStartTime,
    adjustment.previousScheduledEndTime,
    adjustment.scheduledStartTime,
    adjustment.scheduledEndTime,
  ].some((value) => value != null);
  if (scheduledChanged) {
    lines.push(
      `Scheduled ${clockWindow(adjustment.previousScheduledStartTime, adjustment.previousScheduledEndTime)} → ${clockWindow(adjustment.scheduledStartTime, adjustment.scheduledEndTime)}`,
    );
  }
  if (adjustment.previousCheckInAt || adjustment.checkInAt) {
    lines.push(
      `Check-in ${formatReportTimestamp(adjustment.previousCheckInAt, timeZone)} → ${formatReportTimestamp(adjustment.checkInAt, timeZone)}`,
    );
  }
  if (adjustment.previousCompletedAt || adjustment.completedAt) {
    lines.push(
      `Completed ${formatReportTimestamp(adjustment.previousCompletedAt, timeZone)} → ${formatReportTimestamp(adjustment.completedAt, timeZone)}`,
    );
  }
  return lines;
}

export function periodDateHint(period: VisitReportPeriod): string {
  if (period === "weekly") return "Monday through Sunday of the week containing this date.";
  if (period === "monthly") return "The calendar month of this date.";
  return "";
}
