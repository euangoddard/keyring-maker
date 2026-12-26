import { component$, type Signal } from "@qwik.dev/core";

interface RangeFieldProps {
  label: string;
  value: Signal<number>;
  min: number;
  max: number;
  step: number;
  unit?: string;
}

export const RangeField = component$<RangeFieldProps>(
  ({ label, value, min, max, step, unit = "mm" }) => (
    <label class="range-field">
      <span>{label}</span>
      <output>
        {value.value}
        {unit === "°" ? unit : ` ${unit}`}
      </output>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value.value}
        onInput$={(_, input) => (value.value = input.valueAsNumber)}
      />
    </label>
  ),
);
