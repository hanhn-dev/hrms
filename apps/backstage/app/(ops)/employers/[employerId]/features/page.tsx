import {
  FeatureCatalogScreen,
  parseFeatureEmployerId,
} from "@/features/employer/feature-desk";

export default async function FeatureCatalogPage({
  params,
}: {
  params: Promise<{ employerId: string }>;
}): Promise<React.JSX.Element> {
  const { employerId } = await params;
  return <FeatureCatalogScreen employerId={parseFeatureEmployerId(employerId)} />;
}
