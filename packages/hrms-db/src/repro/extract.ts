import { resolveEmployee } from "../shared/employee";
import { selectReproPacks } from "./registry";
import type {
  ReproExtractContext,
  ReproFeatureId,
  ReproPackage,
} from "./types";
import type { HrmsDb } from "../shared/client";

export type BuildReproPackagesInput = {
  sourceDb: HrmsDb;
  employerId: number;
  employmentNumber?: string | null;
  employeeId?: number | null;
  features?: readonly ReproFeatureId[] | null;
  auditUserId: number;
};

export async function buildReproPackages(
  input: BuildReproPackagesInput,
): Promise<{
  packages: ReproPackage[];
  employmentNumber: string | null;
  employeeId: number | null;
}> {
  let employmentNumber = input.employmentNumber?.trim() || null;
  let employeeId = input.employeeId ?? null;

  if (!employmentNumber && employeeId != null) {
    const rows = await input.sourceDb.$queryRaw<
      Array<{ EmploymentNumber: string }>
    >`
      SELECT TOP (1) Info.EmploymentNumber
      FROM dbo.TEmployee AS Employee
      INNER JOIN dbo.TEmployeeInfo AS Info
        ON Info.EmployeeId = Employee.EmployeeId
      WHERE Employee.Employerid = ${input.employerId}
        AND Employee.EmployeeId = ${employeeId}
    `;
    employmentNumber = rows[0]?.EmploymentNumber ?? null;
  }

  if (employmentNumber) {
    const resolved = await resolveEmployee(
      input.sourceDb,
      input.employerId,
      employmentNumber,
    );
    employeeId = resolved?.employeeId ?? employeeId;
  }

  const ctx: ReproExtractContext = {
    sourceDb: input.sourceDb,
    employerId: input.employerId,
    employmentNumber,
    employeeId,
    auditUserId: input.auditUserId,
  };

  const packs = selectReproPacks(input.features);
  const packages: ReproPackage[] = [];
  for (const pack of packs) {
    packages.push(await pack.extract(ctx));
  }
  return { packages, employmentNumber, employeeId };
}
