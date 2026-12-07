"use client";

import { isValidElement, useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type { ScriptObjectKind } from "@hrms/db";
import { useActiveSectionId } from "@/components/guides/use-active-section";
import { HeadingPermalink } from "@/components/heading-permalink";
import { MermaidAwarePre, ScrollableTable } from "@/lib/markdown-components";
import { pageSections, sectionId, type PageSection } from "./page-sections";
import {
  mentionFromInlineCode,
  objectFromDatabaseHref,
  pageObjectMentions,
  resolveDatabaseDocHref,
  type ObjectMention,
} from "./mentions";
import { loadMentionKinds, ObjectDialog } from "./object-dialog";
import { OBJECT_CHIP_CLASS, objectChipColor, scriptKindMap } from "./sql-highlight";

function textOf(node: ReactNode): string {
  if (node == null || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (isValidElement<{ children?: ReactNode }>(node)) return textOf(node.props.children);
  return "";
}

export function DatabaseArticle({
  content,
  slug,
  database,
  children,
}: {
  content: string;
  slug: string[];
  database: string;
  children: ReactNode;
}): React.JSX.Element {
  const [stack, setStack] = useState<ObjectMention[]>([]);
  const [kinds, setKinds] = useState<Record<string, ScriptObjectKind>>({});
  const selected = stack.at(-1) ?? null;
  const slugKey = slug.join("/");
  const current = objectFromDatabaseHref(`/docs/database/${slugKey}`, database);
  const sections = pageSections(content);
  const activeId = useActiveSectionId(sections);

  function renderHeading(tag: "h2" | "h3", children: ReactNode): React.JSX.Element {
    const label = textOf(children);
    const id = sectionId(label);
    const Tag = tag;
    return (
      <Tag className="group scroll-mt-6" id={id}>
        {children}
        <HeadingPermalink id={id} label={textOf(children)} />
      </Tag>
    );
  }

  useEffect(() => {
    const mentions = pageObjectMentions(content, database, slugKey.split("/"));
    if (mentions.length === 0) return;
    const controller = new AbortController();
    void loadMentionKinds(mentions, controller.signal)
      .then((rows) => {
        if (!controller.signal.aborted) setKinds(scriptKindMap(rows));
      })
      .catch(() => {
        if (!controller.signal.aborted) setKinds({});
      });
    return () => controller.abort();
  }, [content, database, slugKey]);

  function openObject(object: ObjectMention): void {
    setStack((previous) => [...previous, object]);
  }

  return (
    <div className="flex h-full min-h-0 w-full">
      <PageToc activeId={activeId} sections={sections} />
      <article className="prose prose-slate dark:prose-invert h-full max-w-none min-h-0 min-w-0 flex-1 overflow-y-auto px-6 py-8">
        <PageTocMobile activeId={activeId} sections={sections} />
          {children}
          <Markdown
            components={{
              h2: ({ children: headingChildren }) => renderHeading("h2", headingChildren),
              h3: ({ children: headingChildren }) => renderHeading("h3", headingChildren),
              h1: ({ children: titleChildren }) => (
                <h1 className="flex flex-wrap items-center gap-3">
                  <button
                    className="cursor-pointer border-0 bg-transparent p-0 text-left font-[inherit] text-inherit hover:text-sky-800 dark:hover:text-sky-200"
                    type="button"
                    onClick={() => {
                      if (current) openObject(current);
                    }}
                  >
                    {titleChildren}
                  </button>
                  {current ? (
                    <button
                      aria-label={`Open the script for ${current.name}`}
                      className="not-prose inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-sky-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-sky-200"
                      type="button"
                      onClick={() => openObject(current)}
                    >
                      <ScriptIcon />
                    </button>
                  ) : null}
                </h1>
              ),
              a: ({ href, children: linkChildren }) => {
                if (!href) return <>{linkChildren}</>;
                const resolved = resolveDatabaseDocHref(href, slug);
                const mention = objectFromDatabaseHref(resolved, database);
                if (mention) {
                  return (
                    <ObjectChip kinds={kinds} mention={mention} onOpen={openObject}>
                      {linkChildren}
                    </ObjectChip>
                  );
                }
                if (resolved.startsWith("/")) return <Link href={resolved}>{linkChildren}</Link>;
                return (
                  <a href={resolved} rel="noopener noreferrer" target="_blank">
                    {linkChildren}
                  </a>
                );
              },
              code: ({ className, children: codeChildren }) => {
                if (className) return <code className={className}>{codeChildren}</code>;
                const mention = mentionFromInlineCode(textOf(codeChildren));
                if (!mention) return <code>{codeChildren}</code>;
                return (
                  <ObjectChip kinds={kinds} mention={mention} onOpen={openObject}>
                    {codeChildren}
                  </ObjectChip>
                );
              },
              table: ScrollableTable,
              pre: MermaidAwarePre,
            }}
            remarkPlugins={[remarkGfm]}
          >
            {content}
          </Markdown>
      </article>
      {selected ? (
        <ObjectDialog
          database={database}
          object={selected}
          showBack={stack.length > 1}
          onBack={() => setStack((previous) => previous.slice(0, -1))}
          onClose={() => setStack([])}
          onOpen={openObject}
        />
      ) : null}
    </div>
  );
}

function scrollToSection(id: string): void {
  const heading = document.getElementById(id);
  const article = heading?.closest("article");
  if (heading && article) {
    const top =
      heading.getBoundingClientRect().top - article.getBoundingClientRect().top + article.scrollTop;
    article.scrollTo({ top: Math.max(0, top - 24) });
  }
  history.replaceState(null, "", `#${id}`);
}

function SectionLinks({
  sections,
  activeId,
  onNavigate,
}: {
  sections: PageSection[];
  activeId: string | null;
  onNavigate?: () => void;
}): React.JSX.Element {
  if (sections.length === 0) {
    return <p className="mt-3 text-sm italic text-slate-500 dark:text-slate-400">No sections.</p>;
  }
  return (
    <ul className="mt-3 space-y-1 text-sm">
      {sections.map((section) => {
        const isActive = section.id === activeId;
        return (
          <li key={section.id}>
            <a
              aria-current={isActive ? "location" : undefined}
              className={
                (section.depth === 3 ? "block pl-3 " : "block ") +
                (isActive
                  ? "font-medium text-slate-900 dark:text-white"
                  : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white")
              }
              href={`#${section.id}`}
              onClick={(event) => {
                event.preventDefault();
                scrollToSection(section.id);
                onNavigate?.();
              }}
            >
              {section.title}
            </a>
          </li>
        );
      })}
    </ul>
  );
}

function PageToc({
  sections,
  activeId,
}: {
  sections: PageSection[];
  activeId: string | null;
}): React.JSX.Element {
  return (
    <nav
      aria-label="On this page"
      className="hidden w-56 shrink-0 overflow-y-auto border-r border-slate-200 bg-slate-50 px-4 py-8 lg:block dark:border-slate-800 dark:bg-slate-900"
    >
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
        On this page
      </p>
      <SectionLinks activeId={activeId} sections={sections} />
    </nav>
  );
}

function PageTocMobile({
  sections,
  activeId,
}: {
  sections: PageSection[];
  activeId: string | null;
}): React.JSX.Element {
  const [open, setOpen] = useState(false);
  return (
    <details
      className="not-prose mb-6 lg:hidden"
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary className="cursor-pointer text-xs font-semibold uppercase tracking-wide text-slate-500">
        On this page
      </summary>
      <SectionLinks
        activeId={activeId}
        sections={sections}
        onNavigate={() => setOpen(false)}
      />
    </details>
  );
}

function ScriptIcon(): React.JSX.Element {
  return (
    <svg
      aria-hidden="true"
      className="h-4 w-4"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth={2}
      viewBox="0 0 24 24"
    >
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <polyline points="14 2 14 8 20 8" />
      <line x1="8" y1="13" x2="16" y2="13" />
      <line x1="8" y1="17" x2="13" y2="17" />
    </svg>
  );
}

function ObjectChip({
  mention,
  kinds,
  onOpen,
  children,
}: {
  mention: ObjectMention;
  kinds: Readonly<Record<string, ScriptObjectKind>>;
  onOpen: (object: ObjectMention) => void;
  children: ReactNode;
}): React.JSX.Element {
  const kind = kinds[`${mention.schema}.${mention.name}`.toLowerCase()];
  return (
    <button
      className={OBJECT_CHIP_CLASS}
      style={{ backgroundColor: objectChipColor(kind) }}
      type="button"
      onClick={() => onOpen(mention)}
    >
      {children}
    </button>
  );
}
