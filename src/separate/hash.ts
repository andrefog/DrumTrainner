/** Cache key for a user audio file. The bytes never leave the browser. */
export async function sha256Hex(data: BufferSource): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function stemCacheKey(audioHash: string): string {
  return `stems:${audioHash}`;
}
