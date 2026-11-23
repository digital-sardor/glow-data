"""Замеры звука для звукорежиссёра, который не может слушать.

python3 tools/audio_report.py <video.mp4> <out.md>
Пишет: общую громкость и пик, громкость по секундам (short-term), баланс полос по сценам,
список шумов с моментом удара и событием на картинке, стерео-корреляцию, громкость
музыки и шумов по отдельности.
"""
import json
import os
import subprocess
import sys

import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, sosfilt

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
src, out = sys.argv[1], sys.argv[2]
tmp = os.path.join(ROOT, "checks", "_audio.wav")
subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i", src, "-vn", "-ac", "2", "-ar", "48000", tmp], check=True)


def ebur(path):
    r = subprocess.run(["ffmpeg", "-hide_banner", "-v", "verbose", "-i", path, "-af", "ebur128=peak=true:framelog=verbose", "-f", "null", "-"],
                       capture_output=True, text=True).stderr
    st = {}
    for line in r.splitlines():
        if "Parsed_ebur128" in line and " t:" in line and " S:" in line:
            try:
                t = float(line.split(" t:")[1].split()[0])
                s = float(line.split(" S:")[1].split()[0])
                st.setdefault(int(t), s)
            except (ValueError, IndexError):
                pass
    summ = r[r.rindex("Summary:"):]
    I = float(summ.split("I:")[1].split("LUFS")[0])
    lra = float(summ.split("LRA:")[1].split("LU")[0])
    tp = float(summ.split("Peak:")[1].split("dBFS")[0])
    return I, lra, tp, st


I, LRA, TP, st = ebur(tmp)
sr, x = wavfile.read(tmp)
x = x.astype(np.float64) / 32768.0
mono = x.mean(axis=1)
cues = json.load(open(os.path.join(ROOT, "audio", "cues.json")))
S = cues["scenes"]
names = list(S.keys())
bounds = [(names[i], S[names[i]], S[names[i + 1]] if i + 1 < len(names) else cues["total"]) for i in range(len(names))]

bands = [("саб 20–60", 20, 60), ("бас 60–250", 60, 250), ("низ-сер 250–1к", 250, 1000), ("сер 1–4к", 1000, 4000),
         ("верх 4–10к", 4000, 10000), ("воздух 10–18к", 10000, 18000)]
filt = {b: sosfilt(butter(4, [lo, hi], btype="band", fs=sr, output="sos"), mono) for b, lo, hi in bands}

L = []
L.append("# Замеры звука\n")
L.append(f"Файл: `{os.path.basename(src)}`. Общая громкость **{I:.1f} LUFS**, разброс громкости (LRA) {LRA:.1f} LU, истинный пик {TP:.1f} dBTP.\n")
L.append("Цель: около −14 LUFS, пик не выше −1 dBTP.\n")
L.append("## Громкость по секундам (short-term, LUFS)\n")
L.append("| с | " + " | ".join(str(i) for i in range(0, 10)) + " |")
L.append("|---|" + "---|" * 10)
for row in range(0, int(cues["total"]) + 1, 10):
    L.append(f"| {row}–{row + 9} | " + " | ".join(f"{st.get(row + i, float('nan')):.1f}" for i in range(10)) + " |")
L.append("\n## Сцены: средний уровень (RMS, дБ) и полосы (дБ относительно общего уровня сцены)\n")
L.append("| сцена | с | RMS | " + " | ".join(b[0] for b in bands) + " | корреляция L/R |")
L.append("|---|---|---|" + "---|" * len(bands) + "---|")
for n, a, b in bounds:
    i0, i1 = int(a * sr), int(b * sr)
    seg = mono[i0:i1]
    rms = 20 * np.log10(np.sqrt(np.mean(seg ** 2)) + 1e-12)
    cells = []
    for bn, _, _ in bands:
        bb = filt[bn][i0:i1]
        cells.append(f"{20 * np.log10(np.sqrt(np.mean(bb ** 2)) + 1e-12) - rms:.1f}")
    l, r = x[i0:i1, 0], x[i0:i1, 1]
    corr = np.corrcoef(l, r)[0, 1]
    L.append(f"| {n} | {a:.1f}–{b:.1f} | {rms:.1f} | " + " | ".join(cells) + f" | {corr:.2f} |")

# отдельные стемы
for stem in ("music", "sfx"):
    p = os.path.join(ROOT, "audio", "out", f"{stem}.wav")
    if os.path.exists(p):
        sI, _, sTP, _ = ebur(p)
        L.append(f"\nСтем «{stem}» до сведения: {sI:.1f} LUFS, пик {sTP:.1f} dBTP.")

L.append("\n## Шумы: когда звучит и что на картинке\n")
L.append("Время «удара» шума выставлено на один кадр (33 мс) позже события на картинке. Ниже — фактический пик огибающей в итоговом файле рядом с отметкой.\n")
L.append("| событие, с | файл | громкость, дБ | пик огибающей в окне ±150 мс, с | сдвиг, мс |")
L.append("|---|---|---|---|---|")
env = np.convolve(np.abs(mono), np.ones(240) / 240, mode="same")
for c in cues.get("sfx", []):
    t = c["t"]
    i0, i1 = int((t - 0.15) * sr), int((t + 0.15) * sr)
    k = i0 + int(np.argmax(env[i0:i1]))
    L.append(f"| {t:.2f} | {c['file']} | {c.get('db', 0)} | {k / sr:.3f} | {round((k / sr - t) * 1000)} |")

L.append("\n## Сетка музыки\n")
L.append(f"Темп {cues['bpm']} ударов в минуту, такт {cues['bar']} с. Сцены начинаются на долях: " +
         ", ".join(f"{n} {v} с" for n, v in S.items()) + ".")
open(out, "w").write("\n".join(L) + "\n")
os.remove(tmp)
print("готово:", out)
