# Error Trace catalog

Used by the employer console screen `/employers/{id}/error-trace`.

## Scan command

One command walks SourceCode + HRMS-DATABASE, finds client-facing error strings / error branches, and writes a reusable JSON catalog under Backstage:

```bash
# from repo root (hrms)
npm run index:error-catalog

# or workspace-scoped
npm run index:error-catalog --workspace=apps/backstage

# optional root overrides
npm run index:error-catalog -- --source "D:/path/SourceCode" --db "D:/path/TDG HRMS DB"

# help (use -h; npm steals --help)
npm run index:error-catalog -- -h
```

Defaults: `HRMS_SOURCE_ROOT` / `d:\TDG HRMS\SourceCode` and `HRMS_DB_ROOT` / `d:\TDG HRMS DB`.

Output (gitignored — rebuild on each host):

`apps/backstage/content/error-trace/error-catalog.json`

Rebuild after SourceCode or SQL scripts change.

## Setup data (feature-routed)

On Error Trace, select an origin and click **Setup data**:

1. Resolves the hit’s feature from `featureHint` / path / message (leave, login, access, workflows, uploads, fields, settings, menu, my-details, separation, …).
2. Builds the matching Ops Desk repro package set (employee-scoped features always include **Identity**).
3. Previews and applies **Replica → cookie-selected lower env** (write-enabled DEV/QA/UAT only).
4. Shows a **Subject ready** card (Employment Number / Employer ID) and **Do this in HRMS** steps for that feature.

Pack maturity varies (some packs are notes-only). Empty ops still surface package notes so gaps are visible.

## JSON shape (reuse for Error Trace + reproduce data setup)

```json
{
  "generatedAt": "2026-12-15T00:00:00.000Z",
  "sourceRoot": "D:/TDG HRMS/SourceCode",
  "dbRoot": "D:/TDG HRMS DB",
  "entryCount": 13718,
  "entries": [
    {
      "id": "sha1-prefix",
      "message": "The Record Was Unprocessed Due To Invalid Data",
      "path": "HRMS-DATABASE/HRMS/STOREPROCEDURE/Usp_Mydetails_Enhanced_UpdateCurrentEmploymentDetails.sql",
      "line": 174,
      "layer": "database",
      "sourceRoot": "db",
      "functionName": "Usp_Mydetails_Enhanced_UpdateCurrentEmploymentDetails",
      "procedureName": "Usp_Mydetails_Enhanced_UpdateCurrentEmploymentDetails",
      "conditionSummary": "Emitted when a null / missing value check fails.",
      "conditionExcerpt": "If @ErrorMessage IS NOT NULL\nBEGIN\n  SET @UnProcessedIDs='…'\nEND",
      "featureHint": "my-details",
      "tables": ["…"],
      "snippet": "SET @UnProcessedIDs='The Record Was Unprocessed Due To Invalid Data'"
    }
  ]
}
```

| Field | Use |
| --- | --- |
| `message` | Exact client text to search / match |
| `path` + `line` | Origin file |
| `functionName` / `procedureName` | Enclosing function or SQL object |
| `layer` | `ui` / `api` / `database` |
| `conditionSummary` + `conditionExcerpt` | When the branch fires (seed for recipes) |
| `tables` + `featureHint` | Feature routing for Setup data / Ops Desk |

Error Trace loads this file at runtime. **Setup data** writes feature packages on write-enabled lower envs; catalog rebuild does not write HRMS data.
