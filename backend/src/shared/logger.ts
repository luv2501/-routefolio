const SENSITIVE_KEY_PATTERN =
  /(secret|token|password|authorization|cookie|otp|key|credential|email|phone|databaseurl|directurl|connectionstring)/i;

function sanitizeString(input: string): string {
  return input.replace(
    /postgres(?:ql)?:\/\/[^\s@]+@/gi,
    "postgresql://[REDACTED]@"
  );
}

function sanitizeMeta(
  meta?: Record<string, unknown>
): Record<string, unknown> | undefined {
  if (!meta) return undefined;
  const clean: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(meta)) {
    if (SENSITIVE_KEY_PATTERN.test(key)) {
      clean[key] = "[REDACTED]";
    } else if (typeof value === "string") {
      clean[key] = sanitizeString(value);
    } else {
      clean[key] = value;
    }
  }
  return clean;
}

function writeLog(
  level: "info" | "warn" | "error",
  message: string,
  meta?: Record<string, unknown>
): void {
  const entry = {
    level,
    timestamp: new Date().toISOString(),
    message: sanitizeString(message),
    ...(meta ? { meta: sanitizeMeta(meta) } : {}),
  };
  const line = JSON.stringify(entry);
  if (level === "error") {
    console.error(line);
  } else if (level === "warn") {
    console.warn(line);
  } else {
    console.info(line);
  }
}

export const logger = {
  info: (message: string, meta?: Record<string, unknown>) =>
    writeLog("info", message, meta),
  warn: (message: string, meta?: Record<string, unknown>) =>
    writeLog("warn", message, meta),
  error: (message: string, meta?: Record<string, unknown>) =>
    writeLog("error", message, meta),
};
