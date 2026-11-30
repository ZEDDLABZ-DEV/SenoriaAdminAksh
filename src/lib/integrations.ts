import { ApiError, describeApiError } from "@/lib/api/errors";
import type {
  IntegrationsStatus,
  IntegrationVendorStatus,
  MicrosoftCalendarStatus,
  OutlookSyncResult,
  StartLeadCallResult,
} from "@/lib/api/types";

const OFF: IntegrationVendorStatus = { enabled: false, configured: false };

const MICROSOFT_CALENDAR_OFF: MicrosoftCalendarStatus = {
  enabled: false,
  configured: false,
  connected: false,
  accountEmail: null,
};

export const DISABLED_INTEGRATIONS: IntegrationsStatus = {
  meta: OFF,
  ringcentral: OFF,
  zoho: OFF,
  outlook: OFF,
  microsoftCalendar: MICROSOFT_CALENDAR_OFF,
};

const PHONE_REASONS: Record<string, string> = {
  ringcentral_not_configured: "Phone is not connected yet.",
  ringcentral_not_enabled: "Phone is not connected.",
  not_configured: "Phone is not connected yet.",
  not_enabled: "Phone is not connected.",
};

const OUTLOOK_REASONS: Record<string, string> = {
  outlook_not_configured: "Outlook is not connected yet.",
  outlook_not_enabled: "Outlook is not connected.",
  not_configured: "Outlook is not connected yet.",
  not_enabled: "Outlook is not connected.",
};

export function callOutcome(result: StartLeadCallResult): { ok: boolean; message: string; hideCall: boolean } {
  if (result.started) {
    return {
      ok: true,
      hideCall: false,
      message: "Your phone is ringing. Answer it and the lead will be connected.",
    };
  }
  if (result.reason === "ringcentral_not_configured") {
    return { ok: false, hideCall: true, message: "" };
  }
  return { ok: false, hideCall: false, message: PHONE_REASONS[result.reason ?? ""] ?? "The call did not start." };
}

export function startCallErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 403) return "You do not own this lead.";
    if (error.status === 404) return "Lead not found.";
    if (error.status === 422 && error.code === "VALIDATION_ERROR" && error.fields.phone) {
      return "This lead has no phone number.";
    }
    if (error.status === 502 && error.code === "RINGCENTRAL_UNAVAILABLE") {
      return "RingCentral did not start the call.";
    }
  }
  return describeApiError(error);
}

export function outlookOutcome(result: OutlookSyncResult): { ok: boolean; message: string } {
  if (result.synced) return { ok: true, message: "Added to Outlook." };
  return { ok: false, message: OUTLOOK_REASONS[result.reason ?? ""] ?? "Outlook did not update." };
}
