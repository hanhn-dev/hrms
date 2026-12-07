"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import type { ScriptObjectKind } from "@hrms/db";
import { scriptObjectRefs } from "@/features/employer/inspector/script-sql";
import { TrailLink } from "@/shared/navigation";
import type { ObjectMention } from "./mentions";
import type { ObjectPanelResult } from "./object-payload";
import { scriptKindMap, SqlHighlight } from "./sql-highlight";

const KIND_BATCH = 200;

const KIND_LABEL = {
  table: "Table",
  view: "View",
  storedProcedure: "Stored procedure",
  function: "Function",
} as const;

type LoadState =
  | { status: "loading" }
  | { status: "ready"; result: ObjectPanelResult }
  | { status: "error"; message: string };

export function loadMentionKinds(
  objects: readonly { schema: string; name: string }[],
  signal: AbortSignal,
): Promise<Array<{ schema: string; name: string; kind: ScriptObjectKind }>> {
  const batches: Array<readonly { schema: string; name: string }[]> = [];
  for (let index = 0; index < objects.length; index += KIND_BATCH) {
    batches.push(objects.slice(index, index + KIND_BATCH));
  }
  return Promise.all(
    batches.map(async (batch) => {
      const response = await fetch("/api/docs/database/object", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ objects: batch }),
        signal,
      });
      if (!response.ok) return [];
      const payload = (await response.json()) as {
        kinds?: Array<{ schema: string; name: string; kind: ScriptObjectKind }>;
      };
      return payload.kinds ?? [];
    }),
  ).then((rows) => rows.flat());
}

export function ObjectDialog({
  object,
  database,
  showBack,
  onBack,
  onClose,
  onOpen,
}: {
  object: ObjectMention;
  database: string;
  showBack: boolean;
  onBack: () => void;
  onClose: () => void;
  onOpen: (object: ObjectMention) => void;
}): React.JSX.Element {
  const [state, setState] = useState<LoadState>({ status: "loading" });
  const [kinds, setKinds] = useState<Record<string, ScriptObjectKind>>({});
  const objectKey = `${database}\0${object.schema}\0${object.name}`;
  const [loadedObjectKey, setLoadedObjectKey] = useState(objectKey);
  if (loadedObjectKey !== objectKey) {
    setLoadedObjectKey(objectKey);
    setState({ status: "loading" });
    setKinds({});
  }

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({
      schema: object.schema,
      name: object.name,
      database,
    });
    void fetch(`/api/docs/database/object?${params}`, { signal: controller.signal })
      .then(async (response) => {
        const payload = (await response.json()) as ObjectPanelResult & { message?: string };
        if (!response.ok) {
          throw new Error(payload.message ?? "Could not read this object.");
        }
        setState({ status: "ready", result: payload });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setState({
          status: "error",
          message: error instanceof Error ? error.message : "Could not read this object.",
        });
      });
    return () => controller.abort();
  }, [database, object.name, object.schema]);

  const definition =
    state.status === "ready" && state.result.found && state.result.kind !== "table"
      ? state.result.definition
      : null;

  useEffect(() => {
    if (!definition) return;
    const refs = scriptObjectRefs(definition);
    if (refs.length === 0) return;
    const controller = new AbortController();
    void loadMentionKinds(refs, controller.signal)
      .then((rows) => {
        if (!controller.signal.aborted) setKinds(scriptKindMap(rows));
      })
      .catch(() => {
        if (!controller.signal.aborted) setKinds({});
      });
    return () => controller.abort();
  }, [definition]);

  useEffect(() => {
    function onKey(event: KeyboardEvent): void {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const result = state.status === "ready" ? state.result : null;
  const title = result?.found ? `${result.schema}.${result.name}` : `${object.schema}.${object.name}`;

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      role="presentation"
      onClick={onClose}
    >
      <div
        aria-labelledby="database-object-title"
        aria-modal="true"
        className="flex h-[min(40rem,90vh)] w-[min(68rem,100%)] flex-col overflow-hidden rounded-lg border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-950"
        role="dialog"
        onClick={(event) => event.stopPropagation()}
      >
      <header className="flex shrink-0 items-start justify-between gap-3 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
        <div className="min-w-0">
          <p className="text-xs uppercase tracking-wide text-slate-500">
            {result?.found ? KIND_LABEL[result.kind] : "Database object"}
          </p>
          <h2 className="truncate text-base font-semibold" id="database-object-title">
            {title}
          </h2>
          {result?.found && result.docHref ? (
            <TrailLink className="text-sm text-sky-700 hover:underline dark:text-sky-300" href={result.docHref}>
              Open the write-up
            </TrailLink>
          ) : null}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {showBack ? (
            <button
              className="rounded px-2 py-1 text-sm text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              type="button"
              onClick={onBack}
            >
              Back
            </button>
          ) : null}
          <button
            aria-label="Close script"
            className="rounded px-2 py-1 text-sm text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            type="button"
            onClick={onClose}
          >
            Close
          </button>
        </div>
      </header>
      <div className="flex min-h-0 flex-1 flex-col">
        {state.status === "loading" ? (
          <p className="px-4 py-3 text-sm text-slate-500">Reading from the connected database…</p>
        ) : null}
        {state.status === "error" ? (
          <p className="px-4 py-3 text-sm text-amber-700 dark:text-amber-300">{state.message}</p>
        ) : null}
        {result && !result.found ? (
          <p className="px-4 py-3 text-sm text-amber-700 dark:text-amber-300">{result.message}</p>
        ) : null}
        {result?.found && result.kind === "table" ? <ColumnList columns={result.columns} /> : null}
        {result?.found && result.kind !== "table" && result.unavailableReason ? (
          <p className="px-4 py-3 text-sm text-amber-700 dark:text-amber-300">{result.unavailableReason}</p>
        ) : null}
        {result?.found && result.kind !== "table" && result.definition ? (
          <SqlHighlight kinds={kinds} sql={result.definition} onOpenObject={onOpen} />
        ) : null}
      </div>
      </div>
    </div>,
    document.body,
  );
}

function ColumnList({
  columns,
}: {
  columns: Array<{ name: string; dataType: string; nullable: boolean; primaryKey: boolean }>;
}): React.JSX.Element {
  if (columns.length === 0) {
    return <p className="px-4 py-3 text-sm text-slate-500">This table has no columns.</p>;
  }
  return (
    <div className="min-h-0 flex-1 overflow-auto">
      <table className="w-full text-left text-sm">
        <thead className="sticky top-0 bg-slate-50 text-xs uppercase tracking-wide text-slate-500 dark:bg-slate-900">
          <tr>
            <th className="px-4 py-2 font-medium">Column</th>
            <th className="px-4 py-2 font-medium">Type</th>
            <th className="px-4 py-2 font-medium">Null</th>
            <th className="px-4 py-2 font-medium">Key</th>
          </tr>
        </thead>
        <tbody>
          {columns.map((column) => (
            <tr className="border-t border-slate-100 dark:border-slate-800" key={column.name}>
              <td className="px-4 py-1.5 font-mono text-xs">{column.name}</td>
              <td className="px-4 py-1.5 font-mono text-xs">{column.dataType}</td>
              <td className="px-4 py-1.5">{column.nullable ? "Yes" : "No"}</td>
              <td className="px-4 py-1.5">{column.primaryKey ? "PK" : ""}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
