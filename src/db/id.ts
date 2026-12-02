import { v4 as uuidv4 } from 'uuid';

/**
 * Generate a UUID v4 string. Uses `uuid` when `crypto.getRandomValues` is
 * available, with a pure-JS RFC4122 v4 fallback if a runtime lacks WebCrypto.
 */
export function generateId(): string {
  try {
    return uuidv4();
  } catch {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0;
      const v = c === 'x' ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  }
}
