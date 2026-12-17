import type { components } from "../../api/schema";
import "./MemberContextFields.css";
import "./CwruDetailsFields.css";

export type MemberContext = components["schemas"]["MemberContextUpdate"];
type CwruDetailsUpdate = components["schemas"]["CwruDetailsUpdate"];
type Member = components["schemas"]["UserResponse"];
export type Affiliation = MemberContext["affiliations"][number];

const AFFILIATIONS: { value: Affiliation; label: string }[] = [
  { value: "current_student", label: "Current student" },
  { value: "alumni", label: "Alumni" },
  { value: "not_cwru", label: "Not part of CWRU" },
];
// Someone with no CWRU tie can't also be a student or alum, so choosing either side clears the other.
const NOT_CWRU: Affiliation = "not_cwru";

export function MemberContextFields({
  affiliations,
  onAffiliationsChange,
}: {
  affiliations: Affiliation[];
  onAffiliationsChange: (affiliations: Affiliation[]) => void;
}) {
  function change(value: Affiliation, checked: boolean) {
    onAffiliationsChange(
      AFFILIATIONS.map((option) => option.value).filter((option) => {
        if (option === value) return checked;
        if (checked && (option === NOT_CWRU || value === NOT_CWRU)) return false;
        return affiliations.includes(option);
      }),
    );
  }

  return (
    <fieldset className="member-context">
      <legend>At CWRU</legend>
      <div className="member-context-choices">
        {AFFILIATIONS.map(({ value, label }) => (
          <label className="choice" key={value}>
            <input
              type="checkbox"
              checked={affiliations.includes(value)}
              onChange={(event) => change(value, event.target.checked)}
            />
            <span>{label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** City, program and class year as typed (board CwruFields, Josef 2026-12-09). */
export type CwruDetails = { city: string; program: string; classYear: string };

export function cwruDetailsOf(user: Member | null | undefined): CwruDetails {
  return {
    city: user?.city ?? "",
    program: user?.program ?? "",
    classYear: user?.class_year ? String(user.class_year) : "",
  };
}

/** What the API is sent: an empty field clears it. A class year that isn't four digits yet is null: `yearUnfinished`
 *  says so, for Settings to wait for the rest of it. */
export function cwruBody(details: CwruDetails): CwruDetailsUpdate {
  const year = details.classYear.trim();
  return {
    city: details.city.trim() || null,
    program: details.program.trim() || null,
    class_year: /^\d{4}$/.test(year) ? Number(year) : null,
  };
}
export const yearUnfinished = (details: CwruDetails) => /^\d{1,3}$/.test(details.classYear.trim());

/** The three optional fields: City and state (where they live now, so it leads), then Program (degree
 *  and field as people say it: "MBA", "BS Biomedical Engineering") and Class year. Plain text, no hints, no
 *  suggestions; they never come and go with the chips. Labels take their setting's own style (the welcome card's small
 *  caps, Settings' field labels). */
export function CwruDetailsFields({
  value,
  onChange,
  onBlur,
}: {
  value: CwruDetails;
  onChange: (next: CwruDetails) => void;
  onBlur?: () => void;
}) {
  const field = (key: keyof CwruDetails, label: string, extra: Record<string, string | number>) => (
    <label className={`field cwru-field cwru-${key}`}>
      <span>{label}</span>
      <input
        value={value[key]}
        onChange={(event) => {
          const typed =
            key === "classYear" ? event.target.value.replace(/\D/g, "").slice(0, 4) : event.target.value;
          onChange({ ...value, [key]: typed });
        }}
        onBlur={onBlur}
        {...extra}
      />
    </label>
  );
  return (
    <div className="cwru-fields">
      {field("city", "City and state", { autoComplete: "off", maxLength: 120 })}
      {field("program", "Program", { autoComplete: "off", maxLength: 120 })}
      {field("classYear", "Class year", { inputMode: "numeric", autoComplete: "off", maxLength: 4 })}
    </div>
  );
}
