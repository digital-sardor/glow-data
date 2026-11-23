"use client";

import { useState } from "react";
import { Field, Input, Select, Stack } from "../../components/ui";
import { MutationForm } from "../../components/ui/mutation-form";
import { dateShort } from "../../lib/dates";
import { formatQty, toMilli } from "../stock2/quantity";
import { saveMap } from "./face-action";
import { faceZones, type MapProduct } from "./face-zones";

export function FaceEditor({ appointmentId, products }: { appointmentId: string; products: MapProduct[] }) {
  const [id, setId] = useState(products[0].id);
  const selected = products.find((p) => p.id === id) ?? products[0];
  return (
    <Stack>
      <Field label="Препарат для карты">
        <Select value={selected.id} onChange={(e) => setId(e.target.value)}>
          {products.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} · {p.unit}
            </option>
          ))}
        </Select>
      </Field>
      <ZoneForm key={selected.id + "-" + selected.revision} item={selected} appointmentId={appointmentId} />
    </Stack>
  );
}

function ZoneForm({ item, appointmentId }: { item: MapProduct; appointmentId: string }) {
  const [values, setValues] = useState(
    faceZones.map((_, i) => (item.current?.[i] ? formatQty(item.current[i]).replace(/\s/g, "") : "")),
  );
  return (
    <MutationForm save={saveMap.bind(null, appointmentId)} submit="Сохранить карту" done="Карта сохранена">
      <input type="hidden" name="revision" value={item.revision ?? ""} />
      <input type="hidden" name="product" value={item.id} />
      <div className="medical-map">
        <figure>
          <svg viewBox="0 0 200 180" role="img" aria-label="Распределение по зонам лица, вид спереди">
            <g
              className="medical-outline"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            >
              <path d="M43 66 C43 25 65 8 100 8 C135 8 157 25 157 66 L153 105 Q145 142 115 164 Q100 174 85 164 Q55 142 47 105Z" />
              <path d="M51 62 Q65 54 83 63 M117 63 Q135 54 149 62 M56 72 Q70 80 82 72 M118 72 Q130 80 144 72 M97 80 L91 103 Q99 109 108 102 M83 124 Q98 117 117 124 Q101 138 83 124" />
            </g>
            {faceZones.map(({ key, x, y }, i) => {
              let n = 0;
              try {
                n = toMilli(values[i] || "0");
              } catch {
                /* Ошибку поля покажет сохранение. */
              }
              return (
                n > 0 && (
                  <g key={key} className="medical-zone">
                    <rect x={x - 22} y={y - 9} width="44" height="18" rx="8" />
                    <text x={x} y={y + 1} dominantBaseline="middle" textAnchor="middle">
                      {formatQty(n)}
                    </text>
                  </g>
                )
              );
            })}
          </svg>
          <figcaption className="small muted">Вид спереди · {item.unit}</figcaption>
        </figure>
        <div className="medical-zone-fields">
          {faceZones.map(({ key, label }, i) => (
            <Input
              label={label}
              name={key}
              value={values[i]}
              key={key}
              maxLength={20}
              inputMode="decimal"
              hint={item.previous ? "Прошлый раз · " + formatQty(item.previous[i], item.unit) : undefined}
              onChange={(e) => setValues((list) => list.map((v, j) => (j === i ? e.target.value : v)))}
            />
          ))}
        </div>
      </div>
      <p className="small muted">
        {item.previousDay
          ? "Сравнение с картой от " + dateShort(item.previousDay)
          : "Предыдущей карты с этим препаратом пока нет."}
        {item.used !== null && " Списано на приёме · " + formatQty(item.used, item.unit)}
      </p>
    </MutationForm>
  );
}
