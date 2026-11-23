import type { SlotProps } from "../tier/slots";
import { cabinet } from "../../lib/practice";
import { passportChoices, previousPreset } from "./presets";
import { PassportPicker, RepeatButton } from "./fields";

export async function RepeatVisit({ appointmentId }: SlotProps["appointmentFields"]) {
  const last = await cabinet(async (sql) => (await previousPreset(sql, appointmentId)) ?? (false as const));
  return last && <RepeatButton preset={last.preset} missing={last.needsBatch && !last.preset.batch} />;
}
export async function PassportFields({ appointmentId }: SlotProps["appointmentFields"]) {
  const data = await cabinet((sql) => passportChoices(sql, appointmentId));
  return <PassportPicker items={data.items} productsByBatch={data.productsByBatch} />;
}
