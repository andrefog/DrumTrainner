declare const __APP_VERSION__: string | undefined;
declare const __APP_BUILD_COMMIT__: string | undefined;
declare const __APP_BUILD_TIME__: string | undefined;

export const APP_VERSION = typeof __APP_VERSION__ === "string" ? __APP_VERSION__ : "0.2.0";
export const APP_BUILD_COMMIT =
  typeof __APP_BUILD_COMMIT__ === "string" && __APP_BUILD_COMMIT__.trim()
    ? __APP_BUILD_COMMIT__.trim()
    : "dev";
export const APP_BUILD_TIME =
  typeof __APP_BUILD_TIME__ === "string" && __APP_BUILD_TIME__.trim()
    ? __APP_BUILD_TIME__.trim()
    : "";

export function formatBuildStamp(): string {
  const shortCommit = APP_BUILD_COMMIT.slice(0, 7);
  if (!APP_BUILD_TIME) {
    return `v${APP_VERSION} · ${shortCommit}`;
  }
  const date = new Date(APP_BUILD_TIME);
  if (Number.isNaN(date.getTime())) {
    return `v${APP_VERSION} · ${shortCommit}`;
  }
  const dd = String(date.getDate()).padStart(2, "0");
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const hh = String(date.getHours()).padStart(2, "0");
  const min = String(date.getMinutes()).padStart(2, "0");
  return `v${APP_VERSION} · ${shortCommit} · ${dd}/${mm} ${hh}:${min}`;
}
