import { NextResponse } from "next/server";
import { searchConsoleRecords } from "@hrms/db";
import { searchText } from "@hrms/db/page";
import { assembleConsoleHits } from "@/features/console/quick-search/assemble";
import { requireApiFeature } from "@/lib/api-auth";
import { getHrmsDb } from "@/shared/db";

function readEmployerId(raw: string | null): number | null {
  if (raw == null || raw.trim() === "") {
    return null;
  }
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 0) {
    return null;
  }
  return value;
}

export async function GET(request: Request): Promise<NextResponse> {
  const gate = await requireApiFeature("employers");
  if (!gate.ok) {
    return gate.response;
  }
  const params = new URL(request.url).searchParams;
  const query = params.get("q") ?? "";
  if (searchText(query) == null) {
    return NextResponse.json({ hits: [] });
  }
  const employerId = readEmployerId(params.get("employerId"));
  try {
    const records = await searchConsoleRecords(await getHrmsDb(), query, employerId);
    return NextResponse.json({
      hits: assembleConsoleHits(query, records, employerId),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Search failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
