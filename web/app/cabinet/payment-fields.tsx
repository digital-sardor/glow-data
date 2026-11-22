import { Field, Select } from "../../components/ui";

export function PaymentMethod() {
  return <Field label="Способ оплаты"><Select name="method" defaultValue="cash">
    <option value="cash">Наличные</option>
    <option value="transfer">Перевод</option>
    <option value="card">Карта</option>
  </Select></Field>;
}
