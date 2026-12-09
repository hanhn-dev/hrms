import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
  HRMS_BACKSTAGE_APP_NAME,
  toMssqlConfig,
} from "./config.ts";

describe("toMssqlConfig application name", () => {
  it("sets HRMS.Backstage appName for parts config", () => {
    const config = toMssqlConfig({
      server: "localhost",
      database: "HRM-CL-Prod",
      user: "u",
      password: "p",
    });
    assert.equal(config.options.appName, HRMS_BACKSTAGE_APP_NAME);
  });

  it("keeps Application Name from an ADO connection string when present", () => {
    const config = toMssqlConfig({
      connectionString:
        "Server=localhost;Database=HRM-CL-Prod;User Id=u;Password=p;Application Name=Custom.App",
    });
    assert.equal(config.options.appName, "Custom.App");
  });

  it("defaults appName for ADO strings without Application Name", () => {
    const config = toMssqlConfig({
      connectionString:
        "Server=localhost;Database=HRM-CL-Prod;User Id=u;Password=p",
    });
    assert.equal(config.options.appName, HRMS_BACKSTAGE_APP_NAME);
  });
});
