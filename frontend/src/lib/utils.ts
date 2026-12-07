export type ClassInput = string | false | null | undefined;

/** Joins truthy class strings cleanly without runtime overhead. */
export function cn(...inputs: ClassInput[]): string {
  return inputs.filter(Boolean).join(" ");
}
