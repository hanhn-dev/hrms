"use server";

import { cookies } from "next/headers";
import { currentGateUser } from "@/shared/auth";
import { environmentCookieOptions } from "./environment-cookie";
import { ENVIRONMENT_COOKIE, parseEnvironmentName } from "./environments";

export async function setTroubleshooterEnvironment(name: string): Promise<void> {
  const user = await currentGateUser();
  if (!user) {
    throw new Error("Sign in required");
  }
  const resolved = parseEnvironmentName(name);
  if (!resolved) {
    throw new Error(`Unknown environment: ${name}`);
  }
  const cookieStore = await cookies();
  cookieStore.set(ENVIRONMENT_COOKIE, resolved, environmentCookieOptions());
}
