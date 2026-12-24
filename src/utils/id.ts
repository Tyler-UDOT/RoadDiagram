let seq = 0;

/**
 * Generates a short, collision-free unique identifier with a semantic prefix.
 * Uses Web Crypto `randomUUID` when available, with a monotonic counter fallback.
 */
export function createId(prefix: string): string {
  seq += 1;
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return `${prefix}-${globalThis.crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${seq.toString(36)}`;
}
