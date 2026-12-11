"use client";

import { SearchOutlined } from "@ant-design/icons";
import { Empty, Input, Spin, theme } from "antd";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { HighlightMatch } from "@/shared/ui/highlight-match";
import {
  CONSOLE_SEARCH_GROUP_LABELS,
  type ConsoleSearchHit,
} from "@/features/console/quick-search/types";

const DEBOUNCE_MS = 200;

export function ConsoleQuickSearch({
  employerId,
  compact = false,
}: {
  employerId?: number;
  compact?: boolean;
}): React.JSX.Element {
  const { token } = theme.useToken();
  const router = useRouter();
  const inputId = useId();
  const listId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<ConsoleSearchHit[]>([]);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [searching, setSearching] = useState(false);
  const [failed, setFailed] = useState(false);
  const needle = query.trim();
  const [trackedNeedle, setTrackedNeedle] = useState(needle);
  const [shortcutLabel, setShortcutLabel] = useState("Ctrl+K");

  useEffect(() => {
    const mac = /Mac|iPhone|iPad|iPod/.test(navigator.platform);
    setShortcutLabel(mac ? "⌘K" : "Ctrl+K");
  }, []);

  if (needle !== trackedNeedle) {
    setTrackedNeedle(needle);
    if (needle.length < 2) {
      setHits([]);
      setSearching(false);
      setFailed(false);
    } else {
      setSearching(true);
      setFailed(false);
    }
  }

  useEffect(() => {
    const onPointerDown = (event: PointerEvent): void => {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
        setActiveIndex(0);
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, []);

  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent): void => {
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "k") {
        return;
      }
      event.preventDefault();
      inputRef.current?.focus();
      setOpen(true);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (needle.length < 2) {
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      const params = new URLSearchParams({ q: needle });
      if (employerId != null) {
        params.set("employerId", String(employerId));
      }
      void fetch(`/api/console/search?${params.toString()}`, {
        signal: controller.signal,
      })
        .then(async (response) => {
          if (!response.ok) {
            throw new Error("Search failed");
          }
          return (await response.json()) as { hits?: ConsoleSearchHit[] };
        })
        .then((payload) => {
          setHits(Array.isArray(payload.hits) ? payload.hits : []);
          setActiveIndex(0);
          setSearching(false);
        })
        .catch((error: unknown) => {
          if (error instanceof DOMException && error.name === "AbortError") {
            return;
          }
          setHits([]);
          setSearching(false);
          setFailed(true);
        });
    }, DEBOUNCE_MS);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [needle, employerId]);

  function go(hit: ConsoleSearchHit | undefined): void {
    if (!hit) {
      return;
    }
    router.push(hit.href);
    setOpen(false);
    setActiveIndex(0);
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>): void {
    if (event.key === "Escape") {
      event.preventDefault();
      setOpen(false);
      setActiveIndex(0);
      return;
    }
    if (!open || hits.length === 0) {
      return;
    }
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((index) => (index + 1) % hits.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((index) => (index - 1 + hits.length) % hits.length);
    } else if (event.key === "Enter") {
      event.preventDefault();
      go(hits[activeIndex]);
    }
  }

  const showPanel = open && needle.length >= 2;
  const empty = showPanel && !searching && !failed && hits.length === 0;

  return (
    <div
      className={compact ? "relative w-[min(22rem,42vw)]" : "relative mb-4 w-full"}
      ref={rootRef}
    >
      <label className="sr-only" htmlFor={inputId}>
        Search Console
      </label>
      <Input
        allowClear
        aria-activedescendant={
          showPanel && hits[activeIndex] ? `${listId}-${activeIndex}` : undefined
        }
        aria-autocomplete="list"
        aria-controls={listId}
        aria-expanded={showPanel}
        autoComplete="off"
        id={inputId}
        aria-keyshortcuts="Control+K Meta+K"
        placeholder={
          compact
            ? `Search Console (${shortcutLabel})`
            : `Search employees, employers, workflows… (${shortcutLabel})`
        }
        prefix={<SearchOutlined />}
        ref={(node) => {
          inputRef.current = node?.input ?? null;
        }}
        role="combobox"
        size={compact ? "middle" : "large"}
        spellCheck={false}
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
      />
      {showPanel ? (
        <div
          className="absolute top-full right-0 left-0 z-50 mt-2 max-h-[min(28rem,70vh)] overflow-y-auto py-1"
          id={listId}
          role="listbox"
          style={{
            background: token.colorBgElevated,
            border: `1px solid ${token.colorBorderSecondary}`,
            borderRadius: token.borderRadiusLG,
            boxShadow: token.boxShadowSecondary,
          }}
        >
          {searching && hits.length === 0 ? (
            <div className="flex items-center gap-2 px-3 py-2 text-sm" style={{ color: token.colorTextSecondary }}>
              <Spin size="small" />
              Searching…
            </div>
          ) : null}
          {failed ? (
            <div className="px-3 py-2 text-sm" style={{ color: token.colorError }}>
              Search failed. Try again.
            </div>
          ) : null}
          {empty ? (
            <Empty
              className="py-3"
              description={`No Console results match “${needle}”.`}
              image={Empty.PRESENTED_IMAGE_SIMPLE}
            />
          ) : null}
          {hits.map((hit, index) => {
            const active = index === activeIndex;
            const previous = hits[index - 1];
            const showGroup = previous == null || previous.group !== hit.group;
            return (
              <div key={hit.id}>
                {showGroup ? (
                  <div
                    className="sticky top-0 z-10 px-3 py-1.5 text-xs font-bold tracking-wider uppercase"
                    role="presentation"
                    style={{
                      color: token.colorPrimary,
                      background: token.colorPrimaryBg,
                      borderTop:
                        previous == null
                          ? undefined
                          : `1px solid ${token.colorPrimaryBorder}`,
                      borderBottom: `1px solid ${token.colorPrimaryBorder}`,
                      borderLeft: `3px solid ${token.colorPrimary}`,
                    }}
                  >
                    {CONSOLE_SEARCH_GROUP_LABELS[hit.group]}
                  </div>
                ) : null}
                <Link
                  aria-selected={active}
                  className="block px-3 py-2 no-underline"
                  href={hit.href}
                  id={`${listId}-${index}`}
                  role="option"
                  style={{
                    color: "inherit",
                    background: active ? token.controlItemBgActive : undefined,
                  }}
                  onClick={() => {
                    setOpen(false);
                  }}
                  onMouseEnter={() => setActiveIndex(index)}
                >
                  <div className="text-sm font-medium">
                    <HighlightMatch query={query} text={hit.title} />
                  </div>
                  {hit.subtitle ? (
                    <div className="truncate text-xs" style={{ color: token.colorTextSecondary }}>
                      <HighlightMatch query={query} text={hit.subtitle} />
                    </div>
                  ) : null}
                </Link>
              </div>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
