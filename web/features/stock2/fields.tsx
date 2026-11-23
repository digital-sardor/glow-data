import { randomUUID } from "node:crypto";
import { Field, Input, Select } from "../../components/ui";

type Choice = { id: string; label: string };

export function ChoiceField({ name, label, options }: { name: string; label: string; options: Choice[] }) {
  return <Field label={label}><Select name={name} required defaultValue="">
    <option value="" disabled>Выберите</option>
    {options.map(option => <option key={option.id} value={option.id}>{option.label}</option>)}
  </Select></Field>;
}

export function QuantityField({ label, hint = "В единицах препарата, до трёх знаков после запятой." }: { label: string; hint?: string }) {
  return <Input label={label} name="qty" inputMode="decimal" maxLength={20} required hint={hint} />;
}

export function RequestKey() { return <input type="hidden" name="key" value={randomUUID()} />; }
