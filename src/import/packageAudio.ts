/** Bytes of a package audio file, fetched from the blob URL the importer already holds. */

export type NamedAudioUrl = { role: string; url: string; name: string };

export function mixFileOf(files: readonly NamedAudioUrl[]): { url: string; name: string } | null {
  const mix = files.find((file) => file.role === "mix" && file.url);
  return mix ? { url: mix.url, name: mix.name } : null;
}

export function firstAudioOf(files: readonly NamedAudioUrl[]): { url: string; name: string } | null {
  const file = files.find((item) => item.url);
  return file ? { url: file.url, name: file.name } : null;
}

export async function fileFromUrl(url: string, name: string): Promise<File> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Não consegui ler o áudio (${response.status}).`);
  const blob = await response.blob();
  return new File([blob], name || "audio", { type: blob.type || "application/octet-stream" });
}
