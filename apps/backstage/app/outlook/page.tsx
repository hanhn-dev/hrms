import { Suspense } from "react";
import { MailScreen } from "@/features/outlook/mail";
import { SectionFallback } from "@/shared/ui/section-fallback";

export default function OutlookPage(): React.JSX.Element {
  return (
    <Suspense fallback={<SectionFallback title="Outlook mail" />}>
      <MailScreen />
    </Suspense>
  );
}
