import type {
  IntegrationsStatus,
  IntegrationVendorStatus,
  MicrosoftCalendarStatus,
  OutlookSyncResult,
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

const OUTLOOK_REASONS: Record<string, string> = {
  outlook_not_configured: "Outlook is not connected yet.",
  outlook_not_enabled: "Outlook is not connected.",
  not_configured: "Outlook is not connected yet.",
  not_enabled: "Outlook is not connected.",
};

export function outlookOutcome(result: OutlookSyncResult): { ok: boolean; message: string } {
  if (result.synced) return { ok: true, message: "Added to Outlook." };
  return { ok: false, message: OUTLOOK_REASONS[result.reason ?? ""] ?? "Outlook did not update." };
}
