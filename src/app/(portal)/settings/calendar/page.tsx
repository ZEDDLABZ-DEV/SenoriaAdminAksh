import { Suspense } from "react";
import { MicrosoftCalendarScreen } from "@/components/sales-portal/microsoft-calendar-screen";
import { StateBlock } from "@/components/ui";

export default function MicrosoftCalendarPage() {
  return (
    <Suspense fallback={<StateBlock title="Loading Microsoft Calendar" />}>
      <MicrosoftCalendarScreen />
    </Suspense>
  );
}
