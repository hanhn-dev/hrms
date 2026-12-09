import { AppProviders } from "@/shared/ui/app-providers";

export default function OutlookLayout({
  children,
}: {
  children: React.ReactNode;
}): React.JSX.Element {
  return (
    <div className="h-full min-h-0" data-outlook-shell="">
      <AppProviders>{children}</AppProviders>
    </div>
  );
}
