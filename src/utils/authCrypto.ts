// Client-side password hashing & verification using Web Crypto API (SHA-256 + per-user salt)

const toHex = (buffer: ArrayBuffer): string => {
  return Array.from(new Uint8Array(buffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
};

const generateSalt = (): string => {
  const array = new Uint8Array(16);
  crypto.getRandomValues(array);
  return toHex(array.buffer);
};

export const hashPassword = async (password: string, existingSalt?: string): Promise<string> => {
  const salt = existingSalt || generateSalt();
  const encoder = new TextEncoder();
  const data = encoder.encode(`${salt}:${password}`);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashHex = toHex(hashBuffer);
  return `${salt}:${hashHex}`;
};

const constantTimeEqual = (a: string, b: string): boolean => {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
};

export const verifyPassword = async (
  password: string,
  storedHash?: string,
  legacyPlaintext?: string
): Promise<{ valid: boolean; needsMigration: boolean }> => {
  if (storedHash && storedHash.includes(':')) {
    const [salt] = storedHash.split(':');
    if (salt) {
      const candidateHash = await hashPassword(password, salt);
      if (constantTimeEqual(candidateHash, storedHash)) {
        return { valid: true, needsMigration: Boolean(legacyPlaintext) };
      }
    }
  }

  if (legacyPlaintext !== undefined && legacyPlaintext !== null && legacyPlaintext !== '') {
    if (constantTimeEqual(String(password), String(legacyPlaintext))) {
      return { valid: true, needsMigration: true };
    }
  }

  return { valid: false, needsMigration: false };
};
