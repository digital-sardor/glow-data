"use client";

import { useEffect, useState } from "react";
import { Button, Field, Row, Select, Sheet, Stack } from "../../components/ui";
import { dateShort, dateText } from "../../lib/dates";
import { photoLabels } from "../../lib/photo-metadata";
import type { ProgressPhoto } from "./progress-data";
import "./medical.css";

function label(p: ProgressPhoto) {
  return [p.step && "Процедура " + p.step, dateText(p.day), photoLabels[p.kind], p.angle]
    .filter(Boolean)
    .join(" · ");
}
export function PhotoPresentation({ clientId, photos }: { clientId: string; photos: ProgressPhoto[] }) {
  const [left, setLeft] = useState(0),
    [right, setRight] = useState(() => {
      const matching = photos.findLastIndex(
        (p) => p.angle.toLocaleLowerCase() === photos[0].angle.toLocaleLowerCase(),
      );
      return matching > 0 ? matching : photos.length - 1;
    });
  const [ask, setAsk] = useState(false),
    [native, setNative] = useState(false),
    [fullscreen, setFullscreen] = useState(false);
  useEffect(() => {
    setNative(!!document.fullscreenEnabled);
    function changed() {
      setFullscreen(!!document.fullscreenElement);
    }
    document.addEventListener("fullscreenchange", changed);
    return () => document.removeEventListener("fullscreenchange", changed);
  }, []);
  useEffect(() => {
    function guard() {
      history.pushState({ ...history.state, medicalShow: true }, "", location.href);
    }
    if (!history.state?.medicalShow) guard();
    function back() {
      guard();
      setAsk(true);
    }
    function key(e: KeyboardEvent) {
      if (e.key === "Escape" && !document.querySelector('[role="dialog"]')) setAsk(true);
    }
    addEventListener("popstate", back);
    addEventListener("keydown", key);
    return () => {
      removeEventListener("popstate", back);
      removeEventListener("keydown", key);
    };
  }, []);
  const figure = (index: number, side: "left" | "right") => (
    <figure>
      <img src={"/api/records/photos/" + photos[index].id} alt={label(photos[index])} />
      <figcaption>
        {photos.length === 1 ? (
          label(photos[index])
        ) : (
          <Field label={side === "left" ? "Первый кадр" : "Второй кадр"}>
            <Select
              value={String(index)}
              onChange={(e) => {
                const next = Number(e.target.value);
                if (side === "left") {
                  if (next === right) setRight(left);
                  setLeft(next);
                } else {
                  if (next === left) setLeft(right);
                  setRight(next);
                }
              }}
            >
              {photos.map((p, i) => (
                <option key={p.id} value={String(i)}>
                  {[
                    p.step,
                    dateShort(p.day),
                    p.kind === "before" ? "До" : p.kind === "after" ? "После" : "Контроль",
                    p.angle,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </option>
              ))}
            </Select>
          </Field>
        )}
      </figcaption>
    </figure>
  );
  return (
    <main className="medical-show" data-medical="show">
      <header>
        <h1>Сравнение снимков</h1>
        <div className="medical-tools">
          {native && (
            <Button
              onClick={() => {
                if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
                else void document.documentElement.requestFullscreen().catch(() => setNative(false));
              }}
            >
              {fullscreen ? "Свернуть экран" : "Во весь экран"}
            </Button>
          )}
          <Button onClick={() => setAsk(true)}>Завершить показ</Button>
        </div>
      </header>
      <div className="medical-pair">
        {figure(left, "left")}
        {photos.length > 1 && figure(right, "right")}
      </div>
      <Sheet open={ask} onClose={() => setAsk(false)} title="Завершить показ?">
        <Stack>
          <p>Откроется карточка клиентки.</p>
          <Row>
            <Button onClick={() => setAsk(false)}>Продолжить показ</Button>
            <Button
              variant="primary"
              onClick={() => location.replace("/cabinet/clients/" + clientId + "#medical-progress")}
            >
              Вернуться в карточку
            </Button>
          </Row>
        </Stack>
      </Sheet>
    </main>
  );
}
