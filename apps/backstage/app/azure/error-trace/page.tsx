import { redirect } from "next/navigation";
import { requireFeaturePage } from "@/shared/auth";

/** Error Trace lives on the employer console. Keep this URL as a soft redirect. */
export default async function AzureErrorTraceRedirectPage(): Promise<never> {
  await requireFeaturePage("azure");
  redirect("/employers");
}
