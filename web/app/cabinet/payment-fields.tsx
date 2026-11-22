import { Field } from "../../components/ui";

export function PaymentMethod() {
  return <Field label="Способ оплаты"><select name="method" defaultValue="cash">
    <option value="cash">Наличные</option>
    <option value="transfer">Перевод</option>
    <option value="card">Карта</option>
  </select></Field>;
}
