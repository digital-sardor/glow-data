import { ActionLink, Disclosure, Stack } from "../../components/ui";
import { PhotoTile } from "../../components/ui/photo-tile";
import { cabinet, dateText } from "../../lib/practice";
import { MedicalDisclosure } from "./disclosure";
import { progressPhotos, progressSteps, type ProgressPhoto } from "./progress-data";

export async function CourseProgress({ clientId }: { clientId: string }) {
  const { steps, photos } = await cabinet(async (sql) => ({
    steps: await progressSteps(sql, clientId),
    photos: await progressPhotos(sql, clientId),
  }));
  const groups = new Map(steps.map((s) => [s.groupId, s.title]));
  const singles = photos.filter((p) => !p.groupId);
  const link = (id: string) => "/medical/show/" + clientId + "?course=" + id;
  const show = (id: string) => (
    <ActionLink href={link(id)} target="_blank" rel="noopener noreferrer" icon="compare">
      Показать клиентке
    </ActionLink>
  );
  const tiles = (items: ProgressPhoto[]) => (
    <ul className="photos">
      {items.map((p) => (
        <li key={p.id}>
          <PhotoTile photo={p} href={"/cabinet/photos/" + p.id} />
        </li>
      ))}
    </ul>
  );
  return (
    <MedicalDisclosure id="medical-progress" summary="Фотографии курса" icon="image">
      <Stack>
        {Array.from(groups, ([id, title]) => {
          const items = photos.filter((p) => p.groupId === id);
          return (
            <Disclosure key={id} summary={title} quiet>
              <Stack>
                <ol className="medical-timeline">
                  {steps
                    .filter((s) => s.groupId === id)
                    .map((s) => {
                      const pictures = items.filter((p) => p.step === s.step);
                      return (
                        <li key={s.step}>
                          <strong>Процедура {s.step}</strong>
                          <p className="small muted">
                            {s.day && dateText(s.day) + " · "}
                            {s.done ? "Завершена" : "По плану"}
                          </p>
                          {pictures.length ? (
                            tiles(pictures)
                          ) : (
                            <p className="small muted">Снимков пока нет</p>
                          )}
                        </li>
                      );
                    })}
                </ol>
                {items.length > 0 && show(id)}
              </Stack>
            </Disclosure>
          );
        })}
        {singles.length > 0 && (
          <Disclosure summary="Снимки вне курса" quiet>
            <Stack>
              {tiles(singles)}
              {show("other")}
            </Stack>
          </Disclosure>
        )}
        {!groups.size && !singles.length && (
          <p className="small muted">Здесь появятся этапы плана и фотографии с приёмов.</p>
        )}
      </Stack>
    </MedicalDisclosure>
  );
}
