import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { getCurrentFeatureDocs } from "@/lib/guides";
import {
  catalogItems,
  catalogLabel,
  catalogMatches,
  featureCatalogHref,
  featureDeskHref,
  groupCatalog,
  matchingFeatureGuides,
  repeatedTitles,
} from "./catalog.ts";
import { parseFeatureGuide } from "./parse-guide.ts";

describe("feature catalog", () => {
  it("builds a troubleshooting href for a guide slug", () => {
    assert.equal(featureCatalogHref(10), "/employers/10/features");
    assert.equal(
      featureDeskHref(10, "separation/separation-tasks"),
      "/employers/10/features/separation/separation-tasks",
    );
    assert.equal(
      featureDeskHref(10, "access-point/employee", {
        employee: "E100",
        table: "TEmployee",
        page: 2,
      }),
      "/employers/10/features/access-point/employee?employee=E100&table=TEmployee&page=2",
    );
  });

  it("labels titles that repeat across modules", () => {
    const repeated = repeatedTitles([
      { title: "Notifications" },
      { title: "Notifications" },
      { title: "Separation Tasks" },
    ]);
    assert.equal(
      catalogLabel({ title: "Notifications", menu: "Separation" }, repeated),
      "Notifications · Separation",
    );
    assert.equal(
      catalogLabel({ title: "Separation Tasks", menu: "Separation" }, repeated),
      "Separation Tasks",
    );
  });

  it("groups AccessPoint guides by menu, including the hyphenated folder", () => {
    const items = catalogItems(
      [
        {
          slug: "access-point/employee",
          title: "Employee",
          menu: "AccessPoint",
          submenu: "Employee",
        },
        {
          slug: "accesspoint/visitor",
          title: "Visitor",
          menu: "AccessPoint",
          submenu: "Visitor",
        },
      ],
      10,
    );
    const groups = groupCatalog(items);
    assert.equal(groups.length, 1);
    assert.equal(groups[0]?.menu, "AccessPoint");
    assert.equal(
      groups[0]?.subgroups.flatMap((group) => group.items.map((item) => item.slug)).sort().join(","),
      "access-point/employee,accesspoint/visitor",
    );
  });

  it("filters the catalog and returns nothing useful for a short query", () => {
    const [item] = catalogItems(
      [{ slug: "travel/travel-requests", title: "Travel Requests", menu: "Travel" }],
      4,
    );
    assert.equal(catalogMatches(item!, "travel"), true);
    assert.equal(catalogMatches(item!, "payroll"), false);
    assert.equal(catalogMatches(item!, "t"), true);
  });

  it("matches feature titles for console search", () => {
    const hits = matchingFeatureGuides("income tax", [
      {
        slug: "payroll/income-tax-declaration",
        title: "Income Tax Declaration",
        menu: "PayRoll",
        submenu: "Income Tax Declaration",
      },
      { slug: "travel/report", title: "Report", menu: "Travel" },
    ]);
    assert.deepEqual(
      hits.map((hit) => hit.slug),
      ["payroll/income-tax-declaration"],
    );
    assert.deepEqual(matchingFeatureGuides("i", []), []);
  });

  it("lists every current guide slug", () => {
    const docs = getCurrentFeatureDocs();
    const items = catalogItems(docs, 10, (doc) =>
      parseFeatureGuide(doc.content ?? "").overview,
    );
    assert.equal(items.length, docs.length);
    assert.ok(items.some((item) => item.slug === "leave-and-attendance/l-a-dashboard"));
    assert.ok(items.some((item) => item.slug === "leave-and-attendance/la-dashboard"));
    for (const doc of docs) {
      const item = items.find((entry) => entry.slug === doc.slug);
      assert.ok(item);
      assert.equal(item?.href, featureDeskHref(10, doc.slug));
    }
  });
});
