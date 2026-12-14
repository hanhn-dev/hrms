"use client";

import { useState } from "react";
import { Empty, Input } from "antd";
import Link from "next/link";
import {
  catalogGroups,
  catalogMatches,
  type FeatureCatalogItem,
} from "@/features/employer/feature-desk/catalog";
import { HighlightMatch } from "@/shared/ui";
import { Text } from "@/shared/ui";

export function FeatureCatalogPanel({
  items,
}: {
  items: FeatureCatalogItem[];
}): React.JSX.Element {
  const [query, setQuery] = useState("");
  const visible = items.filter((item) => catalogMatches(item, query));
  const groups = catalogGroups(visible);

  return (
    <div className="flex flex-col gap-4">
      <Input.Search
        allowClear
        aria-label="Search features"
        placeholder="Search features"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />
      {groups.length === 0 ? (
        <Empty description="No documented features match this search." />
      ) : (
        groups.map((group) => (
          <section key={group.menu}>
            <Text strong>{group.menu}</Text>
            <ul className="mt-2 divide-y divide-slate-200 rounded-md border border-slate-200">
              {group.items.map((item) => (
                <li key={item.slug}>
                  <Link
                    className="flex flex-col gap-1 px-4 py-3 no-underline hover:bg-slate-50"
                    href={item.href}
                  >
                    <span className="flex items-baseline justify-between gap-4">
                      <span className="text-sm font-medium text-slate-900">
                        <HighlightMatch query={query} text={item.label} />
                      </span>
                      {item.submenu ? (
                        <span className="shrink-0 text-xs text-slate-400">
                          <HighlightMatch query={query} text={item.submenu} />
                        </span>
                      ) : null}
                    </span>
                    {item.overview ? (
                      <span className="text-xs text-slate-500">
                        <HighlightMatch query={query} text={item.overview} />
                      </span>
                    ) : null}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}
