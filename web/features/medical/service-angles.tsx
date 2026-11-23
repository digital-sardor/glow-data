import { Field } from "../../components/ui";
import { MutationForm } from "../../components/ui/mutation-form";
import { can } from "../../lib/features";
import { cabinet } from "../../lib/practice";
import { requiredAngles } from "./angle-data";
import { saveAngles } from "./angle-action";
import { MedicalDisclosure } from "./disclosure";

export async function ServiceAngleSettings({ serviceId }: { serviceId: string }) {
  if (!(await can("coursePhotos"))) return null;
  const angles = await cabinet((sql) => requiredAngles(sql, serviceId));
  return (
    <MedicalDisclosure id="medical-angles" summary="Обязательные ракурсы" icon="camera">
      <MutationForm
        save={saveAngles.bind(null, serviceId)}
        submit="Сохранить ракурсы"
        done="Ракурсы сохранены"
      >
        <input type="hidden" name="original" value={angles.join("\n")} />
        <Field
          label="Какие ракурсы снять"
          hint="По одному на строку. Для закрытия приёма нужен снимок каждого указанного ракурса."
        >
          <textarea name="angles" rows={4} maxLength={800} defaultValue={angles.join("\n")} />
        </Field>
      </MutationForm>
    </MedicalDisclosure>
  );
}
