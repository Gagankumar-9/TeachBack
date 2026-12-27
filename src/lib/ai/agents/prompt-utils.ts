/**
 * Escapes XML/angle-bracket tag structures in untrusted user input so embedded
 * content cannot break out of prompt delimiter blocks.
 */
export function sanitizeUntrustedDelimiters(text: string): string {
  return text.replace(/<\/?[a-zA-Z][a-zA-Z0-9_-]*(?:\s[^>]*)?>/g, "[filtered-tag]");
}

/**
 * Wraps untrusted text inside sanitized XML delimiters for safe LLM prompt framing.
 */
export function wrapUntrustedBlock(tag: string, content: string): string {
  const safeTag = tag.replace(/[^a-zA-Z0-9_-]/g, "") || "context";
  return `<${safeTag}>\n${sanitizeUntrustedDelimiters(content)}\n</${safeTag}>`;
}

/**
 * Generates a unique prefixed entity ID using crypto.randomUUID when available,
 * with a clean deterministic fallback for restricted runtimes.
 */
export function createUniqueEntityId(prefix: string): string {
  const safePrefix = prefix.trim() || "item";
  if (
    typeof globalThis.crypto !== "undefined" &&
    typeof globalThis.crypto.randomUUID === "function"
  ) {
    return `${safePrefix}-${globalThis.crypto.randomUUID()}`;
  }
  return `${safePrefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}
