import { catalogItems } from "@/features/employer/feature-desk/catalog";
import { FeatureCatalogPanel } from "@/features/employer/feature-desk/catalog-panel";
import { parseFeatureGuide } from "@/features/employer/feature-desk/parse-guide";
import { getCurrentFeatureDocs } from "@/lib/guides";
import { PageHelp, Title } from "@/shared/ui";

export function FeatureCatalogScreen({
  employerId,
}: {
  employerId: number;
}): React.JSX.Element {
  const docs = getCurrentFeatureDocs();
  const items = catalogItems(
    docs.map((doc) => ({
      slug: doc.slug,
      title: doc.title,
      menu: doc.menu,
      submenu: doc.submenu,
      content: doc.content,
    })),
    employerId,
    (doc) => parseFeatureGuide(doc.content ?? "").overview,
  );

  return (
    <>
      <PageHelp
        source="feature-desk"
        notes={[
          {
            id: "feature-desk-catalog",
            type: "info",
            title: "Documented features",
            description:
              "Each row opens a read-only troubleshooting page for that published guide. Records stay scoped to this employer when the table has an employer column. Corrections stay on Data Fix and Inspector.",
          },
        ]}
      />
      <Title className="!mb-4" level={3}>
        Features
      </Title>
      <FeatureCatalogPanel items={items} />
    </>
  );
}
