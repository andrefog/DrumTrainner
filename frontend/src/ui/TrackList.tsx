import { FULL_MIX_DRUMS_NOTE } from "../audio/guideDrums";
import type { MixRow } from "../audio/mixRows";
import { isAudible, type TrackMix } from "../audio/trackMix";
import { BandInstrumentIcon, type IconTheme } from "./BandInstrumentIcons";
import { iconForMixRow } from "./trackIcon";
import { HeadphonesIcon, SpeakerOffIcon } from "./transportIcons";

export function TrackList({
  rows,
  mix,
  notice,
  progress,
  blocked,
  iconTheme,
  onMute,
  onSolo,
  onSeparate,
}: {
  rows: MixRow[];
  mix: TrackMix;
  notice: boolean;
  progress: string;
  blocked: string;
  iconTheme: IconTheme;
  onMute: (id: string) => void;
  onSolo: (id: string) => void;
  onSeparate?: () => void;
}) {
  return (
    <div className="track-list" data-screen="tracks">
      {notice ? (
        <p className="track-note">
          {progress ? "A bateria está dentro da música. Estou separando." : FULL_MIX_DRUMS_NOTE}
          {!progress && onSeparate ? (
            <button type="button" className="track-separate" onClick={onSeparate}>Separar</button>
          ) : null}
        </p>
      ) : null}
      {progress ? <p className="track-note" role="status">{progress}</p> : null}
      {blocked && !progress ? <p className="track-note">{blocked}</p> : null}
      <ul>
        {rows.map((row) => {
          const solo = mix.solo === row.id;
          const muted = Boolean(mix.muted[row.id]);
          const quiet = !isAudible(mix, row.id);
          return (
            <li key={row.id} className={`track-row${solo ? " is-solo" : ""}${quiet ? " is-quiet" : ""}`} data-track={row.id}>
              <span className="track-mark" aria-hidden="true">
                <BandInstrumentIcon instrument={iconForMixRow(row)} theme={iconTheme} size={26} />
              </span>
              <span className="track-name">{row.label}</span>
              <button
                type="button"
                className={`track-solo${solo ? " is-on" : ""}`}
                aria-label={`Solo ${row.label}`}
                aria-pressed={solo}
                title={`Solo ${row.label}`}
                onClick={() => onSolo(row.id)}
              >
                <HeadphonesIcon size={22} />
              </button>
              <button
                type="button"
                className={`track-mute${muted ? " is-on" : ""}`}
                aria-label={muted ? `Ouvir ${row.label}` : `Tirar ${row.label}`}
                aria-pressed={muted}
                title={muted ? `Ouvir ${row.label}` : `Tirar ${row.label}`}
                onClick={() => onMute(row.id)}
              >
                <SpeakerOffIcon size={22} />
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
