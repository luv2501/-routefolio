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

function validatePostgresUrl(
  value: string | undefined,
  name: string
): string | undefined {
  if (!value || value.trim() === "") return undefined;
  const trimmed = value.trim();
  let parsedUrl: URL;
  try {
    parsedUrl = new URL(trimmed);
  } catch {
    throw new Error(`${name} must be a valid PostgreSQL connection URL.`);
  }
  if (parsedUrl.protocol !== "postgresql:" && parsedUrl.protocol !== "postgres:") {
    throw new Error(`${name} must use postgresql:// or postgres:// protocol.`);
  }
  return trimmed;
}

function validateOptionalHttpUrl(
  value: string | undefined,
  name: string
): string | undefined {
  if (!value || value.trim() === "") return undefined;
  const trimmed = value.trim();
  let parsedUrl: URL;
  try {
    parsedUrl = new URL(trimmed);
  } catch {
    throw new Error(`${name} must be a valid URL.`);
  }
  if (parsedUrl.protocol !== "https:" && parsedUrl.protocol !== "http:") {
    throw new Error(`${name} must use http:// or https:// protocol.`);
  }
  return trimmed.replace(/\/+$/, "");
}

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  CORS_ORIGIN: z.string().trim().min(1).default("http://localhost:3000"),
  DATABASE_URL: z.string().optional(),
  DIRECT_URL: z.string().optional(),
  BFF_SHARED_SECRET: z.string().optional(),
  UPSTASH_REDIS_REST_URL: z.string().optional(),
  UPSTASH_REDIS_REST_TOKEN: z.string().optional(),
  GOOGLE_CLIENT_ID: z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),
  GOOGLE_REDIRECT_URI: z.string().optional(),
  GOOGLE_JWKS_URL: z
    .string()
    .optional()
    .default("https://www.googleapis.com/oauth2/v3/certs"),
  GOOGLE_TOKEN_URL: z.string().optional().default("https://oauth2.googleapis.com/token"),
  ADMIN_EMAILS: z.string().optional(),
  OTP_PEPPER: z.string().optional(),
  SESSION_TTL_HOURS: z.coerce.number().int().min(1).max(720).default(168),
  DEMO_OTP_TTL_SECONDS: z.coerce.number().int().min(60).max(900).default(300),
  DEMO_USER_TTL_HOURS: z.coerce.number().int().min(1).max(72).default(24),
  GUEST_DRAFT_TTL_HOURS: z.coerce.number().int().min(1).max(168).default(48),
  BFF_MAX_SKEW_SECONDS: z.coerce.number().int().min(5).max(300).default(60),
  RATE_LIMIT_WINDOW_SECONDS: z.coerce.number().int().min(10).max(3600).default(60),
  RATE_LIMIT_PUBLIC_MAX: z.coerce.number().int().min(5).max(1000).default(60),
  RATE_LIMIT_AUTH_MAX: z.coerce.number().int().min(5).max(1000).default(120),
  RATE_LIMIT_SENSITIVE_MAX: z.coerce.number().int().min(1).max(200).default(15),
  GEMINI_API_KEY: z.string().optional(),
  GEMINI_MODEL: z.string().trim().min(1).default("gemini-3.5-flash-lite"),
  GEMINI_API_BASE_URL: z
    .string()
    .optional()
    .default("https://generativelanguage.googleapis.com/v1beta"),
  GEMINI_TIMEOUT_MS: z.coerce.number().int().min(1000).max(30000).default(9000),
  GROQ_API_KEY: z.string().optional(),
  GROQ_MODEL: z.string().trim().min(1).default("openai/gpt-oss-20b"),
  GROQ_API_BASE_URL: z
    .string()
    .optional()
    .default("https://api.groq.com/openai/v1"),
  OPENROUTER_API_KEY: z.string().optional(),
  OPENROUTER_MODEL: z.string().trim().min(1).default("openrouter/free"),
  OPENROUTER_API_BASE_URL: z
    .string()
    .optional()
    .default("https://openrouter.ai/api/v1"),
  AI_PRIMARY_PROVIDER: z
    .enum(["auto", "gemini", "groq", "openrouter"])
    .default("auto"),
  AI_GLOBAL_DAILY_QUOTA: z.coerce.number().int().min(1).max(10000).default(400),
  AI_GLOBAL_RPM_QUOTA: z.coerce.number().int().min(1).max(500).default(10),
  AI_ACTOR_DAILY_QUOTA: z.coerce.number().int().min(1).max(500).default(25),
  AI_ACTOR_RPM_QUOTA: z.coerce.number().int().min(1).max(120).default(4),
  AI_CACHE_TTL_SECONDS: z.coerce.number().int().min(60).max(86400).default(21600),
  OPEN_METEO_ENABLED: z.string().optional().default("true"),
  ROUTING_OSRM_ENABLED: z.string().optional().default("true"),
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
    throw new Error("Wildcard '*' CORS_ORIGIN is disallowed. Specify explicit origins.");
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

const bffSharedSecret = parsed.data.BFF_SHARED_SECRET?.trim() || undefined;
if (bffSharedSecret && bffSharedSecret.length < 32) {
  throw new Error("BFF_SHARED_SECRET must be at least 32 characters long.");
}

const upstashRedisRestUrl = validateOptionalHttpUrl(
  parsed.data.UPSTASH_REDIS_REST_URL,
  "UPSTASH_REDIS_REST_URL"
);
const upstashRedisRestToken = parsed.data.UPSTASH_REDIS_REST_TOKEN?.trim() || undefined;

if (
  (upstashRedisRestUrl && !upstashRedisRestToken) ||
  (!upstashRedisRestUrl && upstashRedisRestToken)
) {
  throw new Error(
    "Both UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN must be set together."
  );
}

const googleClientId = parsed.data.GOOGLE_CLIENT_ID?.trim() || undefined;
const googleClientSecret = parsed.data.GOOGLE_CLIENT_SECRET?.trim() || undefined;
const googleRedirectUri = validateOptionalHttpUrl(
  parsed.data.GOOGLE_REDIRECT_URI,
  "GOOGLE_REDIRECT_URI"
);
const googleJwksUrl =
  validateOptionalHttpUrl(parsed.data.GOOGLE_JWKS_URL, "GOOGLE_JWKS_URL") ??
  "https://www.googleapis.com/oauth2/v3/certs";
const googleTokenUrl =
  validateOptionalHttpUrl(parsed.data.GOOGLE_TOKEN_URL, "GOOGLE_TOKEN_URL") ??
  "https://oauth2.googleapis.com/token";

if ((googleClientId && !googleClientSecret) || (!googleClientId && googleClientSecret)) {
  throw new Error(
    "GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET must be configured together."
  );
}

const adminEmails = (parsed.data.ADMIN_EMAILS ?? "")
  .split(",")
  .map((e) => e.trim().toLowerCase())
  .filter(Boolean);

const otpPepper = parsed.data.OTP_PEPPER?.trim() || undefined;
if (otpPepper && otpPepper.length < 16) {
  throw new Error("OTP_PEPPER must be at least 16 characters long when set.");
}

const geminiApiKey = parsed.data.GEMINI_API_KEY?.trim() || undefined;
const geminiApiBaseUrl =
  validateOptionalHttpUrl(parsed.data.GEMINI_API_BASE_URL, "GEMINI_API_BASE_URL") ??
  "https://generativelanguage.googleapis.com/v1beta";
const groqApiKey = parsed.data.GROQ_API_KEY?.trim() || undefined;
const groqApiBaseUrl =
  validateOptionalHttpUrl(parsed.data.GROQ_API_BASE_URL, "GROQ_API_BASE_URL") ??
  "https://api.groq.com/openai/v1";
const openrouterApiKey = parsed.data.OPENROUTER_API_KEY?.trim() || undefined;
const openrouterApiBaseUrl =
  validateOptionalHttpUrl(
    parsed.data.OPENROUTER_API_BASE_URL,
    "OPENROUTER_API_BASE_URL"
  ) ?? "https://openrouter.ai/api/v1";

if (parsed.data.NODE_ENV === "production") {
  if (!databaseUrl) {
    throw new Error("DATABASE_URL is required in production environment.");
  }
  if (!bffSharedSecret) {
    throw new Error("BFF_SHARED_SECRET is required in production environment.");
  }
}

export const env = {
  nodeEnv: parsed.data.NODE_ENV,
  port: parsed.data.PORT,
  corsOrigins,
  databaseUrl,
  directUrl,
  bffSharedSecret,
  upstashRedisRestUrl,
  upstashRedisRestToken,
  googleClientId,
  googleClientSecret,
  googleRedirectUri,
  googleJwksUrl,
  googleTokenUrl,
  adminEmails,
  otpPepper,
  sessionTtlHours: parsed.data.SESSION_TTL_HOURS,
  demoOtpTtlSeconds: parsed.data.DEMO_OTP_TTL_SECONDS,
  demoUserTtlHours: parsed.data.DEMO_USER_TTL_HOURS,
  guestDraftTtlHours: parsed.data.GUEST_DRAFT_TTL_HOURS,
  bffMaxSkewSeconds: parsed.data.BFF_MAX_SKEW_SECONDS,
  rateLimitWindowSeconds: parsed.data.RATE_LIMIT_WINDOW_SECONDS,
  rateLimitPublicMax: parsed.data.RATE_LIMIT_PUBLIC_MAX,
  rateLimitAuthMax: parsed.data.RATE_LIMIT_AUTH_MAX,
  rateLimitSensitiveMax: parsed.data.RATE_LIMIT_SENSITIVE_MAX,
  geminiApiKey,
  geminiModel: parsed.data.GEMINI_MODEL,
  geminiApiBaseUrl,
  geminiTimeoutMs: parsed.data.GEMINI_TIMEOUT_MS,
  groqApiKey,
  groqModel: parsed.data.GROQ_MODEL,
  groqApiBaseUrl,
  openrouterApiKey,
  openrouterModel: parsed.data.OPENROUTER_MODEL,
  openrouterApiBaseUrl,
  aiPrimaryProvider: parsed.data.AI_PRIMARY_PROVIDER,
  aiGlobalDailyQuota: parsed.data.AI_GLOBAL_DAILY_QUOTA,
  aiGlobalRpmQuota: parsed.data.AI_GLOBAL_RPM_QUOTA,
  aiActorDailyQuota: parsed.data.AI_ACTOR_DAILY_QUOTA,
  aiActorRpmQuota: parsed.data.AI_ACTOR_RPM_QUOTA,
  aiCacheTtlSeconds: parsed.data.AI_CACHE_TTL_SECONDS,
  openMeteoEnabled: parsed.data.OPEN_METEO_ENABLED.trim().toLowerCase() !== "false",
  routingOsrmEnabled: parsed.data.ROUTING_OSRM_ENABLED.trim().toLowerCase() !== "false",
  isProduction: parsed.data.NODE_ENV === "production",
} as const;
