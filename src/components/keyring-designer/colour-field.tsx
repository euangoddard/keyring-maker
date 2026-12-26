import { component$, type Signal } from "@qwik.dev/core";

interface ColourFieldProps {
  label: string;
  value: Signal<string>;
}

export const ColourField = component$<ColourFieldProps>(({ label, value }) => (
  <label class="colour-field">
    <input
      type="color"
      value={value.value}
      onInput$={(_, input) => (value.value = input.value)}
    />
    <span>{label}</span>
    <code>{value.value}</code>
  </label>
));
