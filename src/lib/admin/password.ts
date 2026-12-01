// A temporary password that is easy to read aloud and type at a register:
// three groups of four, without look-alikes such as 0/O and 1/l/I.
const LETTERS = "abcdefghjkmnpqrstuvwxyz";
const DIGITS = "23456789";
const ALPHABET = LETTERS + DIGITS;

export function suggestPassword(random: (size: number) => Uint8Array = randomBytes): string {
  for (;;) {
    const bytes = random(16);
    // 248 is the largest multiple of the alphabet size (31) below 256, so
    // every character is equally likely.
    const chars = [...bytes].filter((b) => b < 248).map((b) => ALPHABET[b % ALPHABET.length]);
    if (chars.length < 12) continue;
    const value = `${chars.slice(0, 4).join("")}-${chars.slice(4, 8).join("")}-${chars.slice(8, 12).join("")}`;
    if (/[a-z]/.test(value) && /[0-9]/.test(value)) return value;
  }
}

function randomBytes(size: number) {
  const bytes = new Uint8Array(size);
  crypto.getRandomValues(bytes);
  return bytes;
}
