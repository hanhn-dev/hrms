export type EnvironmentCookieOptions = {
  httpOnly: true;
  sameSite: "lax";
  path: "/";
  secure: boolean;
};

/** Cookie flags for the selected Troubleshooter DB environment. */
export function environmentCookieOptions(
  env: Record<string, string | undefined> = process.env,
): EnvironmentCookieOptions {
  return {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: env.NODE_ENV === "production",
  };
}
