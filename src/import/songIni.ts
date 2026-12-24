export type SongIni = {
  name?: string;
  artist?: string;
  /** Set only when `delay` or `offset` is present in the file. Seconds. */
  delaySec?: number;
  pro?: boolean;
  five?: boolean;
  charter?: string;
};

/** Clone Hero `song.ini`. Keys are case-insensitive. `delay` wins over `offset`. */
export function parseSongIni(text: string): SongIni {
  const ini: SongIni = {};
  let delay: number | undefined;
  let offset: number | undefined;
  for (const raw of text.replace(/^\uFEFF/, "").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#") || line.startsWith(";") || line.startsWith("[")) continue;
    const eq = line.indexOf("=");
    if (eq < 0) continue;
    const key = line.slice(0, eq).trim().toLowerCase();
    const value = unquote(line.slice(eq + 1).trim());
    if (key === "name" || key === "song") ini.name = value;
    else if (key === "artist") ini.artist = value;
    else if (key === "delay") delay = Number(value);
    else if (key === "offset") offset = Number(value);
    else if (key === "pro_drums") ini.pro = truthy(value);
    else if (key === "five_lane_drums") ini.five = truthy(value);
    else if (key === "charter" || key === "frets") ini.charter = value;
  }
  if (delay != null && Number.isFinite(delay)) ini.delaySec = delay;
  else if (offset != null && Number.isFinite(offset)) ini.delaySec = offset;
  return ini;
}

function unquote(value: string): string {
  const quoted = /^"(.*)"$/.exec(value);
  return (quoted ? quoted[1] : value).trim();
}

function truthy(value: string): boolean {
  return /^(1|true|yes)$/i.test(value.trim());
}
