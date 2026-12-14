import {
  FeatureDeskScreen,
  parseFeatureEmployerId,
} from "@/features/employer/feature-desk";
import type { FeatureDeskSearchParams } from "@/features/employer/feature-desk/query-state";

export default async function FeatureDeskPage({
  params,
  searchParams,
}: {
  params: Promise<{ employerId: string; slug: string[] }>;
  searchParams: Promise<FeatureDeskSearchParams>;
}): Promise<React.JSX.Element> {
  const [{ employerId, slug }, query] = await Promise.all([params, searchParams]);
  return (
    <FeatureDeskScreen
      employerId={parseFeatureEmployerId(employerId)}
      searchParams={query}
      slugParts={slug}
    />
  );
}
