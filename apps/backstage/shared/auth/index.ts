export {
  areWritesEnabled,
  assertCommitWritesEnabled,
  assertWritesEnabled,
  auth,
  currentGateUser,
  getAuditUserId,
  localFullAccessUser,
  logOperatorWrite,
  requireFeature,
  requireFeaturePage,
  signIn,
  signOut,
  type GateUser,
} from "./auth";
export { type OperatorWriteMeta } from "./operator-write-log";
export {
  ADMIN_ROLE,
  canAccess,
  decideAccess,
  featureForPath,
  isAuthDisabled,
  rolesFromDevEnv,
  safeCallbackPath,
  type Feature,
} from "./access";
export { resolveAuthSecret } from "./secret";
export { createConfirmToken, verifyConfirmToken } from "./writes";
