import { z } from 'zod';

const MIN_SECRET_LENGTH = 16;

const booleanFromEnv = z
  .union([z.boolean(), z.string()])
  .optional()
  .transform((value) => {
    if (value === undefined) {
      return true;
    }
    if (typeof value === 'boolean') {
      return value;
    }
    const normalized = value.trim().toLowerCase();
    if (normalized === 'false' || normalized === '0' || normalized === 'no') {
      return false;
    }
    return true;
  });

const optionalPort = z.preprocess(
  (value) => (value === undefined || value === '' ? 8787 : value),
  z.coerce.number().int().min(1).max(65535),
);

const optionalBodyLimit = z.preprocess(
  (value) => (value === undefined || value === '' ? 262_144 : value),
  z.coerce.number().int().min(1024),
);

const ConfigSchema = z.object({
  PORT: optionalPort,
  ADO_WEBHOOK_SECRET: z
    .string()
    .min(
      MIN_SECRET_LENGTH,
      `ADO_WEBHOOK_SECRET must be at least ${MIN_SECRET_LENGTH} characters`,
    ),
  BODY_LIMIT_BYTES: optionalBodyLimit,
  TOAST_ENABLED: booleanFromEnv,
});

export type AppConfig = {
  port: number;
  webhookSecret: string;
  bodyLimitBytes: number;
  toastEnabled: boolean;
  host: '127.0.0.1';
};

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const parsed = ConfigSchema.safeParse({
    PORT: env.PORT,
    ADO_WEBHOOK_SECRET: env.ADO_WEBHOOK_SECRET,
    BODY_LIMIT_BYTES: env.BODY_LIMIT_BYTES,
    TOAST_ENABLED: env.TOAST_ENABLED,
  });

  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join('.') || 'config'}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid az-webhook config: ${details}`);
  }

  return {
    port: parsed.data.PORT,
    webhookSecret: parsed.data.ADO_WEBHOOK_SECRET,
    bodyLimitBytes: parsed.data.BODY_LIMIT_BYTES,
    toastEnabled: parsed.data.TOAST_ENABLED,
    host: '127.0.0.1',
  };
}

export { MIN_SECRET_LENGTH };
