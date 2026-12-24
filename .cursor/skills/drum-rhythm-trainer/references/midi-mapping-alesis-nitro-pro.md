# Alesis Nitro Pro — Canonical MIDI & UI Mapping

Primary kit target for Web MIDI. GM-ish note numbers as reported by Nitro Pro (and common e-kit defaults). Always filter **velocity === 0** and **noteOff**; apply **~25–30ms per-piece debounce** to reduce crosstalk double-triggers.

## Piece table

| Piece ID | Role | MIDI notes | Keyboard | Color | Rock Band 3D | Staff (percussion) |
|----------|------|------------|----------|-------|--------------|--------------------|
| `kick` | Kick / bass drum | **36**, 35 | `Space` | `#f97316` | Full horizontal bar across all 4 lanes | Space 1, filled notehead, stem down |
| `snare` | Snare | **38**, 40, 37 | `F` or `D` | `#ef4444` | Lane 1 pad (Red) | Space 3, filled |
| `hihat_closed` | Closed hi-hat stick | **42**, 22, 23 | `J` | `#eab308` | Shared Chimbal lane, closed art | Above line 5, X notehead |
| `hihat_open` | Open hi-hat stick | **46**, 26 | `U` | `#ec4899` | Same Chimbal lane, pale solid border | Above line 5, X with `o` articulation |
| `hihat_pedal` | Hi-hat pedal chick | **44** | `Y` | `#06b6d4` | Same Chimbal lane, dashed border and foot plate | Above line 5, X with pedal mark |
| `tom_high` | High tom | **48**, 50 | `G` | `#eab308` | Lane 2 pad (Yellow) | Space 4, filled |
| `ride` | Ride | **51**, 53, 59 | `L` | `#3b82f6` | Lane 3 cymbal (Blue) | Line 5, X notehead |
| `tom_mid` | Mid tom | **45**, 47 | `H` | `#3b82f6` | Lane 3 pad (Blue) | Line 4, filled |
| `crash` | Crash | **49**, 55, 57 | `I` | `#22c55e` | Lane 4 cymbal (Green) | Ledger above staff, X + stroke |
| `tom_floor` | Floor tom | **43**, 41, 58 | `K` | `#22c55e` | Lane 4 pad (Green) | Space 2, filled |

**Bold** MIDI numbers are the preferred / primary mapping when multiple notes share a piece.

## Rock Band Pro Drums lane colors

Fixed receptor order left → right:

1. **Red** — snare (`#ef4444`)
2. **Yellow** — hi-hat lane / high tom (`#eab308`). Closed, open, and pedal share this one lane.
3. **Blue** — ride / mid tom (`#3b82f6`)
4. **Green** — crash / floor tom (`#22c55e`)

Kick is **not** a fifth lane gem: flash a subtle orange bar across the full highway width on kick hit / kick gem.

## Input rules

1. `navigator.requestMIDIAccess({ sysex: false })`
2. Device `<select>` listing inputs; subscribe to `midimessage` on the selected port
3. Live monitor: last note number + velocity
4. Ignore `command === 0x80` (note off) and note-on with `velocity === 0`
5. Map note → `piece` via the table above; unknown notes ignored (optionally show in monitor only)
6. Debounce: if the same `piece` fires again within **25–30ms**, drop the duplicate
7. Keyboard: `keydown` (ignore auto-repeat) → same `piece` pipeline as MIDI

## Hit judge windows (shared)

| Judgment | Window |
|----------|--------|
| PERFEITO | \|Δt\| ≤ 45ms |
| CEDO / TARDE | 45ms < \|Δt\| ≤ 95ms |
| ERRO (miss) | \|Δt\| > 95ms or no hit |

User **Latência** control (−100…+100ms) shifts the effective hit time relative to the audio clock so hardware/USB delay can be compensated.
