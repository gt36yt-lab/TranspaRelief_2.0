import type { HouseholdComposition } from "./householdComposition";

const DEPENDENT_FIELDS = [
  { key: "infantsToddlers", label: "Infants/Toddlers (0–3 yrs)" },
  { key: "seniors", label: "Seniors (60+)" },
  { key: "pwds", label: "PWDs" },
  { key: "femaleCount", label: "Female Members (Menstruating Age)" },
  { key: "pregnantCount", label: "Pregnant Woman/Women" },
] as const;

export function HouseholdCompositionFields({
  value,
  onChange,
}: {
  value: HouseholdComposition;
  onChange: (value: HouseholdComposition) => void;
}) {
  function updateMembers(rawValue: string) {
    const members = Math.max(1, Math.min(30, Math.floor(Number(rawValue) || 1)));
    onChange({
      ...value,
      members,
      householdSize: members,
      infantsToddlers: Math.min(value.infantsToddlers, members),
      seniors: Math.min(value.seniors, members),
      pwds: Math.min(value.pwds, members),
      femaleCount: Math.min(value.femaleCount, members),
      pregnantCount: Math.min(value.pregnantCount, members),
    });
  }

  return (
    <div className="grid grid-cols-2 sm:grid-cols-6 gap-3 items-end">
      <label className="text-xs font-medium text-ink-950">
        Household Size
        <input
          type="number"
          min={1}
          max={30}
          value={value.members}
          onChange={(event) => updateMembers(event.target.value)}
          className="mt-1.5 h-11 w-full rounded-lg border border-paper-300 bg-paper-50 px-3 text-sm"
        />
      </label>
      {DEPENDENT_FIELDS.map(({ key, label }) => (
        <label key={key} className="text-xs font-medium text-ink-950">
          {label}
          <input
            type="number"
            min={0}
            max={value.members}
            value={value[key]}
            onChange={(event) => {
              const count = Math.max(0, Math.min(value.members, Math.floor(Number(event.target.value) || 0)));
              onChange({ ...value, [key]: count });
            }}
            className="mt-1.5 h-11 w-full rounded-lg border border-paper-300 bg-paper-50 px-3 text-sm"
          />
        </label>
      ))}
    </div>
  );
}
