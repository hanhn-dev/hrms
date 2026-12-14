import { groupFeaturesByMenu, type FeatureMenuGroup } from "@/lib/feature-menu";
import { listHref } from "@/shared/list-query";

export type FeatureCatalogDoc = {
  slug: string;
  title: string;
  menu: string;
  submenu?: string;
  content?: string;
};

export type FeatureCatalogItem = {
  slug: string;
  title: string;
  label: string;
  menu: string;
  submenu?: string;
  overview: string;
  href: string;
};

export type FeatureDeskQuery = {
  employee?: string | null;
  table?: string | null;
  page?: number;
  pageSize?: number;
  q?: string | null;
};

export function featureCatalogHref(employerId: number, query?: string | null): string {
  return listHref(`/employers/${employerId}/features`, { q: query ?? null });
}

export function featureDeskHref(
  employerId: number,
  slug: string,
  query: FeatureDeskQuery = {},
): string {
  const path = `/employers/${employerId}/features/${slug
    .split("/")
    .filter(Boolean)
    .map((part) => encodeURIComponent(part))
    .join("/")}`;
  return listHref(
    path,
    { page: query.page, pageSize: query.pageSize, q: query.q },
    {
      employee: query.employee?.trim() || null,
      table: query.table?.trim() || null,
    },
  );
}

export function repeatedTitles(
  docs: readonly { title: string }[],
): Set<string> {
  const counts = new Map<string, number>();
  for (const doc of docs) {
    const key = doc.title.trim().toLowerCase();
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return new Set(
    [...counts.entries()].filter(([, count]) => count > 1).map(([title]) => title),
  );
}

export function catalogLabel(
  doc: { title: string; menu: string },
  repeated: ReadonlySet<string>,
): string {
  if (repeated.has(doc.title.trim().toLowerCase())) {
    return `${doc.title} · ${doc.menu}`;
  }
  return doc.title;
}

export function catalogItems(
  docs: readonly FeatureCatalogDoc[],
  employerId: number,
  overviewOf: (doc: FeatureCatalogDoc) => string = () => "",
): FeatureCatalogItem[] {
  const repeated = repeatedTitles(docs);
  return docs.map((doc) => ({
    slug: doc.slug,
    title: doc.title,
    label: catalogLabel(doc, repeated),
    menu: doc.menu,
    submenu: doc.submenu,
    overview: overviewOf(doc),
    href: featureDeskHref(employerId, doc.slug),
  }));
}

export function groupCatalog(
  items: readonly FeatureCatalogItem[],
): FeatureMenuGroup[] {
  return groupFeaturesByMenu(
    items.map((item) => ({
      slug: item.slug,
      title: item.label,
      menu: item.menu,
      submenu: item.submenu,
    })),
  );
}

export type FeatureCatalogGroup = {
  menu: string;
  items: FeatureCatalogItem[];
};

export function catalogGroups(
  items: readonly FeatureCatalogItem[],
): FeatureCatalogGroup[] {
  const bySlug = new Map(items.map((item) => [item.slug, item]));
  return groupCatalog(items).map((group) => ({
    menu: group.menu,
    items: group.subgroups.flatMap((subgroup) =>
      subgroup.items
        .map((item) => bySlug.get(item.slug))
        .filter((item): item is FeatureCatalogItem => item != null),
    ),
  }));
}

export function catalogMatches(
  item: FeatureCatalogItem,
  query: string,
): boolean {
  const needle = query.trim().toLowerCase();
  if (needle.length < 2) {
    return true;
  }
  return [item.title, item.label, item.menu, item.submenu ?? "", item.slug, item.overview]
    .join(" ")
    .toLowerCase()
    .includes(needle);
}

export type FeatureSearchDoc = {
  slug: string;
  title: string;
  menu: string;
  submenu?: string;
};

export function matchingFeatureGuides(
  query: string,
  docs: readonly FeatureSearchDoc[],
  limit = 8,
): FeatureSearchDoc[] {
  const needle = query.trim().toLowerCase();
  if (needle.length < 2) {
    return [];
  }
  return docs
    .filter((doc) =>
      [doc.title, doc.menu, doc.submenu ?? "", doc.slug]
        .join(" ")
        .toLowerCase()
        .includes(needle),
    )
    .slice(0, limit);
}
