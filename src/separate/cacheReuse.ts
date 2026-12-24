/** Same rule the separator uses before it spends a Demucs run. */
export function reuseCachedStems(
  cached: { bass?: unknown } | null | undefined,
  keepFour: boolean,
): boolean {
  return Boolean(cached && (!keepFour || cached.bass));
}
