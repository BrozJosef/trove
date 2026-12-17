import { useId } from "react";

export type JoinAffiliation = "current_student" | "alumni";

const CHIPS: { value: JoinAffiliation | "neither"; label: string }[] = [
  { value: "current_student", label: "Student" },
  { value: "alumni", label: "Alum" },
  { value: "neither", label: "Neither" },
];

/** What Join asks first: "At CWRU", as three tick chips (board JoinCwru, Josef 2026-12-16). Student and Alum can both be
 *  ticked; Neither clears them. For now only CWRU students and alumni can join (docs/trove.md §9.2). */
export function CwruChoice({
  affiliations,
  neither,
  onChange,
}: {
  affiliations: JoinAffiliation[];
  neither: boolean;
  onChange: (next: { affiliations: JoinAffiliation[]; neither: boolean }) => void;
}) {
  const legend = useId();
  function toggle(value: JoinAffiliation | "neither", checked: boolean) {
    if (value === "neither") return onChange({ affiliations: [], neither: checked });
    const kept = affiliations.filter((one) => one !== value);
    // Ticking Student or Alum takes Neither off; the order stays Student, Alum.
    const next = checked ? [...kept, value] : kept;
    onChange({
      affiliations: CHIPS.map((chip) => chip.value).filter(
        (one): one is JoinAffiliation => one !== "neither" && next.includes(one),
      ),
      neither: false,
    });
  }
  return (
    <fieldset className="auth-cwru" aria-labelledby={legend}>
      <legend id={legend}>At CWRU</legend>
      <div className="auth-cwru-chips">
        {CHIPS.map(({ value, label }) => (
          <label className="choice" key={value}>
            <input
              type="checkbox"
              checked={value === "neither" ? neither : affiliations.includes(value)}
              onChange={(event) => toggle(value, event.target.checked)}
            />
            <span>{label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
