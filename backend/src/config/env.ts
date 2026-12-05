import dotenv from "dotenv";
import { z } from "zod";

dotenv.config({ quiet: true });

const FORBIDDEN_LIVE_KEY_PREFIXES = [
  "rzp_live_",
  "sk_live_",
  "pk_live_",
  "whsec_live_",
] as const;

function assertNoLivePaymentKeys(): void {
  for (const [key, value] of Object.entries(process.env)) {
    if (!value) continue;
    for (const prefix of FORBIDDEN_LIVE_KEY_PREFIXES) {
      if (value.startsWith(prefix)) {
        throw new Error(
          `Startup security guard blocked live payment credential detected in ${key}.`
        );
      }
    }
  }
}

function validatePostgresUrl(value: string | undefined, name: string): string | undefined {
  if (!value || value.trim() === "") return undefined;
  const trimmed = value.trim();
  let parsedUrl: URL;
  try {
    parsedUrl = new URL(trimmed);
  } catch {
    throw new Error(`${name} must be a valid PostgreSQL connection URL.`);
  }
  if (
    parsedUrl.protocol !== "postgresql:" &&
    parsedUrl.protocol !== "postgres:"
  ) {
    throw new Error(`${name} must use postgresql:// or postgres:// protocol.`);
  }
  return trimmed;
}

const envSchema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  CORS_ORIGIN: z.string().trim().min(1).default("http://localhost:3000"),
  DATABASE_URL: z.string().optional(),
  DIRECT_URL: z.string().optional(),
});

assertNoLivePaymentKeys();

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  const details = parsed.error.issues
    .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
    .join("; ");
  throw new Error(`Invalid environment configuration: ${details}`);
}

const corsOrigins = parsed.data.CORS_ORIGIN.split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

if (corsOrigins.length === 0) {
  throw new Error("CORS_ORIGIN must include at least one explicit origin.");
}

for (const origin of corsOrigins) {
  if (origin === "*") {
    throw new Error(
      "Wildcard '*' CORS_ORIGIN is disallowed. Specify explicit origins."
    );
  }
  let url: URL;
  try {
    url = new URL(origin);
  } catch {
    throw new Error(`Invalid CORS_ORIGIN URL: ${origin}`);
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error(`Unsupported CORS_ORIGIN protocol: ${origin}`);
  }
}

const databaseUrl = validatePostgresUrl(parsed.data.DATABASE_URL, "DATABASE_URL");
const directUrl = validatePostgresUrl(parsed.data.DIRECT_URL, "DIRECT_URL");

if (parsed.data.NODE_ENV === "production" && !databaseUrl) {
  throw new Error("DATABASE_URL is required in production environment.");
}

export const env = {
  nodeEnv: parsed.data.NODE_ENV,
  port: parsed.data.PORT,
  corsOrigins,
  databaseUrl,
  directUrl,
  isProduction: parsed.data.NODE_ENV === "production",
} as const;
