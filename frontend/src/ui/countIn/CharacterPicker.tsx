import type { ThemeId } from "../../theme/themes";
import { CAST, resolveCountCharacter, type CountCharacterChoice } from "./cast";
import { CountCharacter } from "./characters";
import { useCastSheet } from "./useCastSheet";

export function CharacterPicker({
  choice,
  theme,
  onChange,
}: {
  choice: CountCharacterChoice;
  theme: ThemeId;
  onChange: (choice: CountCharacterChoice) => void;
}) {
  const options: { id: CountCharacterChoice; label: string }[] = [
    { id: "auto", label: "Automático" },
    ...CAST.map((member) => ({ id: member.id, label: member.label })),
  ];
  return (
    <div className="choice-row character-row" role="group" aria-label="Personagem da contagem">
      <span>Personagem</span>
      {options.map((option) => {
        const previewId = option.id === "auto" ? resolveCountCharacter("auto", theme) : option.id;
        const selected = choice === option.id;
        return (
          <button
            key={option.id}
            type="button"
            className={`choice character-choice${selected ? " is-on" : ""}`}
            aria-pressed={selected}
            onClick={() => onChange(option.id)}
          >
            <CharacterThumb id={previewId} />
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

function CharacterThumb({ id }: { id: string }) {
  const sheet = useCastSheet(id);
  return (
    <span className="character-thumb">
      {sheet ? <CountCharacter id={id} sheet={sheet} /> : <span className="character-wait" />}
    </span>
  );
}
