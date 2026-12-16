import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  featureFileExists,
  getFeatureDoc,
  isFeatureArchiveSlug,
} from "@/lib/guides";
import { getCurrentDatabaseDocs } from "@/lib/database-docs";
import { featureCatalogHref } from "@/features/employer/feature-desk/catalog";
import { FeatureDeskForm } from "@/features/employer/feature-desk/feature-form";
import { FeatureTableSlot } from "@/features/employer/feature-desk/feature-slots";
import { parseFeatureGuide } from "@/features/employer/feature-desk/parse-guide";
import { procedureDocHref } from "@/features/employer/feature-desk/procedure-links";
import {
  parseFeatureDeskState,
  type FeatureDeskSearchParams,
} from "@/features/employer/feature-desk/query-state";
import {
  incidentTraceHref,
  relatedConsoleScreens,
} from "@/features/employer/feature-desk/related-screens";
import { PageHelp, SectionFallback, Text, Title } from "@/shared/ui";

export function requireCurrentFeatureDoc(slugParts: readonly string[]) {
  const slug = slugParts
    .map((part) => {
      try {
        return decodeURIComponent(part);
      } catch {
        return part;
      }
    })
    .filter(Boolean)
    .join("/");
  if (
    slug === "" ||
    slugParts.some((part) => part === "." || part === ".." || part.includes("\\"))
  ) {
    notFound();
  }
  try {
    if (isFeatureArchiveSlug(slug) || !featureFileExists(slug)) {
      notFound();
    }
    const doc = getFeatureDoc(slug);
    if (doc.isArchive) {
      notFound();
    }
    return doc;
  } catch {
    notFound();
  }
}

export function FeatureDeskScreen({
  employerId,
  slugParts,
  searchParams,
}: {
  employerId: number;
  slugParts: readonly string[];
  searchParams: FeatureDeskSearchParams;
}): React.JSX.Element {
  const doc = requireCurrentFeatureDoc(slugParts);
  const parsed = parseFeatureGuide(doc.content);
  const state = parseFeatureDeskState(searchParams, parsed.tables);
  const procedureDocs = getCurrentDatabaseDocs().map((item) => ({
    database: item.database,
    objectName: item.objectName,
  }));
  const related = relatedConsoleScreens({
    employerId,
    slug: doc.slug,
    menu: doc.menu,
    employee: state.employee,
  });

  return (
    <>
      <PageHelp
        source="feature-desk"
        notes={[
          {
            id: "feature-desk-read",
            type: "info",
            title: "Read-only feature records",
            description:
              "One documented table is loaded at a time. Procedures are linked and never executed. Writes stay on Data Fix and Inspector.",
          },
        ]}
      />
      <div className="mb-4 flex flex-col gap-1">
        <Link href={featureCatalogHref(employerId)}>Features</Link>
        <Title className="!mb-0" level={3}>
          {doc.title}
        </Title>
        <Text type="secondary">
          {doc.menu}
          {doc.submenu ? ` · ${doc.submenu}` : ""}
        </Text>
        <Link href={`/docs/guides/${doc.slug}`}>Open the feature guide</Link>
        {parsed.overview ? <Text>{parsed.overview}</Text> : null}
      </div>

      {parsed.knownGaps.length > 0 ? (
        <section className="mb-4">
          <Text strong>Known gaps</Text>
          <ul className="mt-2 list-disc pl-5">
            {parsed.knownGaps.map((gap) => (
              <li key={gap}>{gap}</li>
            ))}
          </ul>
        </section>
      ) : null}

      {parsed.procedures.length > 0 ? (
        <section className="mb-4">
          <Text strong>Procedures</Text>
          <ul className="mt-2 list-disc pl-5">
            {parsed.procedures.map((procedure) => {
              const href = procedureDocHref(
                procedure.name,
                procedure.database,
                procedureDocs,
              );
              return (
                <li key={procedure.name}>
                  {href ? <Link href={href}>{procedure.name}</Link> : procedure.name}
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      <section className="mb-4">
        <Text strong>Console screens</Text>
        <ul className="mt-2 flex flex-wrap gap-3">
          {related.map((item) => (
            <li key={item.href}>
              <Link href={item.href}>{item.label}</Link>
            </li>
          ))}
          <li>
            <Link href={incidentTraceHref(employerId, state.employee)}>
              Incident Trace
            </Link>
          </li>
          <li>
            <Link
              href={`/employers/${employerId}/ops-desk${
                state.employee
                  ? `?employee=${encodeURIComponent(state.employee)}`
                  : ""
              }`}
            >
              Ops Desk
            </Link>
          </li>
        </ul>
      </section>

      <FeatureDeskForm
        employee={state.employee}
        employerId={employerId}
        pageSize={state.pageSize}
        q={state.q}
        slug={doc.slug}
        table={state.table}
      />

      <Suspense fallback={<SectionFallback title={state.table ?? doc.title} />}>
        <FeatureTableSlot
          employee={state.employee}
          employerId={employerId}
          page={state.page}
          pageSize={state.pageSize}
          q={state.q}
          slug={doc.slug}
          table={state.table}
          tables={parsed.tables}
        />
      </Suspense>
    </>
  );
}
