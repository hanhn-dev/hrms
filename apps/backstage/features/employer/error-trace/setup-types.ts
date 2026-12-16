import type { ReproFeatureId } from "@hrms/db";
import type { ReproduceRecipe } from "@/features/employer/error-trace/reproduce-recipes";
import type { SetupSubjectKind } from "@/features/employer/error-trace/resolve-setup-features";

/** Client-safe subject card shown after Setup data commits. */
export type SetupSubjectCard = {
  subjectKind: SetupSubjectKind;
  employerId: number;
  employmentNumber: string | null;
  employeeId: number | null;
  fullName: string | null;
  workEmail: string | null;
  targetEnv: string;
  sourceEnv: string;
  features: ReproFeatureId[];
  willApplyLabel: string;
  packageNotes: string[];
  recipe: ReproduceRecipe;
};
