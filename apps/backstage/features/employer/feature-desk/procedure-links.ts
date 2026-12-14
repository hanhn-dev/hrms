export type ProcedureDocRef = {
  database: string;
  objectName: string;
};

export function procedureDocHref(
  name: string,
  database: string | null,
  docs: readonly ProcedureDocRef[],
): string | null {
  const key = name.trim().toLowerCase();
  if (key === "") {
    return null;
  }
  const matches = docs.filter((doc) => doc.objectName.toLowerCase() === key);
  const preferred =
    (database
      ? matches.find((doc) => doc.database.toLowerCase() === database.toLowerCase())
      : undefined) ?? matches[0];
  if (!preferred) {
    return null;
  }
  return `/docs/database/${encodeURIComponent(preferred.database)}/${encodeURIComponent(preferred.objectName)}`;
}
