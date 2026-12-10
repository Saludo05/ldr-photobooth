const ROMANTIC_PREFIXES = ["LOVE", "KISS", "HUGS", "MOON", "STAR", "ROSE", "DEAR", "SOUL", "WARM", "HOME"];
const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/**
 * Generates a 6-character uppercase room code (e.g., "LOVE99" or "STAR4K").
 */
export function generateRoomCode(): string {
  const useRomanticPrefix = Math.random() < 0.65;
  if (useRomanticPrefix) {
    const prefix = ROMANTIC_PREFIXES[Math.floor(Math.random() * ROMANTIC_PREFIXES.length)];
    const c1 = CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
    const c2 = CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
    return `${prefix}${c1}${c2}`;
  }

  let code = "";
  for (let i = 0; i < 6; i++) {
    code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  }
  return code;
}

export function normalizeRoomCode(input: string): string {
  return input.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
}

export function isValidRoomCode(code: string): boolean {
  return /^[A-Z0-9]{6}$/.test(code);
}
