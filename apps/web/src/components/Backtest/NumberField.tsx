import { FIELD, TEXT_INPUT } from "@/components/Agent/questions/styles";

type NumberFieldProps = {
  label: string;
  // Missing shows the placeholder, which is what applies when nothing is typed
  value?: number;
  onChange: (value?: number) => void;
  placeholder: string;
  unit: string;
  step?: number;
};

export function NumberField({
  label,
  value,
  onChange,
  placeholder,
  unit,
  step = 1,
}: NumberFieldProps) {
  return (
    <label className={`${FIELD} w-40`}>
      <input
        type="number"
        min={0}
        step={step}
        inputMode="decimal"
        aria-label={label}
        value={value ?? ""}
        placeholder={placeholder}
        onChange={event => {
          const text = event.target.value;
          onChange(text === "" ? undefined : Number(text));
        }}
        className={TEXT_INPUT}
      />
      <span className="text-ink-400 text-xs">{unit}</span>
    </label>
  );
}
