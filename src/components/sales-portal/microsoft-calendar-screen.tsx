"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useIntegrations } from "@/components/sales-portal/integrations-provider";
import { Alert, Button, PageHeader, StateBlock } from "@/components/ui";
import { describeApiError } from "@/lib/api/errors";
import { connectMicrosoftCalendar, disconnectMicrosoftCalendar } from "@/lib/api/resources";

const RETURN_MESSAGES = {
  connected: { tone: "success" as const, text: "Microsoft Calendar connected." },
  denied: { tone: "info" as const, text: "Microsoft sign-in was cancelled." },
  error: { tone: "error" as const, text: "Microsoft Calendar could not be connected. Try again." },
};

function isReturnCode(value: string | null): value is keyof typeof RETURN_MESSAGES {
  return value === "connected" || value === "denied" || value === "error";
}

export function MicrosoftCalendarScreen() {
  const { status, loading, settled, error: statusError, reload } = useIntegrations();
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const microsoft = params.get("microsoft");
  const consumed = useRef("");
  const [notice, setNotice] = useState<{ tone: "success" | "info" | "error"; text: string } | null>(null);
  const [actionError, setActionError] = useState("");
  const [pending, setPending] = useState(false);
  const calendar = status.microsoftCalendar;

  useEffect(() => {
    if (!isReturnCode(microsoft) || consumed.current === microsoft) return;
    consumed.current = microsoft;
    setNotice(RETURN_MESSAGES[microsoft]);
    if (microsoft === "connected") reload();
    const next = new URLSearchParams(params.toString());
    next.delete("microsoft");
    const query = next.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  }, [microsoft, params, pathname, reload, router]);

  async function onConnect() {
    setPending(true);
    setActionError("");
    try {
      const result = await connectMicrosoftCalendar();
      if (result.url) {
        window.location.assign(result.url);
        return;
      }
      setActionError(
        result.reason === "microsoft_calendar_not_configured"
          ? "Microsoft Calendar is not available yet."
          : "Microsoft Calendar could not be connected. Try again.",
      );
    } catch (caught) {
      setActionError(describeApiError(caught));
    } finally {
      setPending(false);
    }
  }

  async function onDisconnect() {
    setPending(true);
    setActionError("");
    try {
      await disconnectMicrosoftCalendar();
      reload();
    } catch (caught) {
      setActionError(describeApiError(caught));
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        eyebrow="Sales portal"
        title="Microsoft Calendar"
        description="Follow-up dates still save in Senoria. Outlook updates after this mailbox is connected."
      />
      {notice ? (
        <div className="mb-4">
          <Alert tone={notice.tone}>{notice.text}</Alert>
        </div>
      ) : null}
      {statusError ? (
        <div className="mb-4">
          <Alert>{statusError}</Alert>
        </div>
      ) : null}
      {actionError ? (
        <div className="mb-4">
          <Alert>{actionError}</Alert>
        </div>
      ) : null}
      {!settled || loading ? (
        <StateBlock title="Loading Microsoft Calendar" />
      ) : !calendar.enabled ? (
        <StateBlock title="Microsoft Calendar is not available yet." />
      ) : calendar.connected ? (
        <section className="rounded-2xl border border-line bg-card p-5 shadow-sm shadow-ink/5">
          <p className="text-sm text-ink">Connected as {calendar.accountEmail}</p>
          <div className="mt-4">
            <Button variant="secondary" disabled={pending} onClick={() => void onDisconnect()}>
              {pending ? "Disconnecting…" : "Disconnect"}
            </Button>
          </div>
        </section>
      ) : (
        <Button disabled={pending} onClick={() => void onConnect()}>
          {pending ? "Connecting…" : "Connect Microsoft Calendar"}
        </Button>
      )}
    </div>
  );
}
