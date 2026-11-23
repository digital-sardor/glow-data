"""Звук ролика: своя музыка + шумы из лицензированных наборов, сведение и громкость.

python3 audio/make_audio.py
  читает audio/cues.json (пишет build.mjs из src/timing.mjs),
  пишет audio/out/music.wav, audio/out/sfx.wav, assets/audio/soundtrack.wav (−14 LUFS, пик ≤ −1.5 dBTP).

Музыка написана этим скриптом (синтез на numpy), поэтому права на неё принадлежат проекту.
Шумы — audio/sfx/ (источники и лицензии — CREDITS.md).
"""
import json
import re
import os
import subprocess

import numpy as np
from scipy import signal as ss
from scipy.io import wavfile

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
SR = 48000
CUES = json.load(open(os.path.join(HERE, "cues.json")))
BPM = CUES["bpm"]
BEAT = 60.0 / BPM
BAR = 4 * BEAT
TOTAL = CUES["total"]
N = int((TOTAL + 0.05) * SR)
rng = np.random.default_rng(20261123)


def hz(m):
    return 440.0 * 2 ** ((m - 69) / 12)


def t_of(n):
    return np.arange(n) / SR


def lp(x, fc, order=2):
    b, a = ss.butter(order, min(fc, SR * 0.45) / (SR / 2), "low")
    return ss.lfilter(b, a, x, axis=0)


def hp(x, fc, order=2):
    b, a = ss.butter(order, fc / (SR / 2), "high")
    return ss.lfilter(b, a, x, axis=0)


def bp(x, f1, f2, order=2):
    b, a = ss.butter(order, [f1 / (SR / 2), f2 / (SR / 2)], "band")
    return ss.lfilter(b, a, x, axis=0)


def add(buf, sig, t0, gain=1.0, pan=0.0):
    """Кладёт моно или стерео сигнал в стерео-буфер с момента t0."""
    i = int(round(t0 * SR))
    if i >= len(buf):
        return
    if sig.ndim == 1:
        l, r = np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)
        sig = np.stack([sig * l * 1.414, sig * r * 1.414], axis=1)
    if i < 0:
        sig = sig[-i:]
        i = 0
    n = min(len(sig), len(buf) - i)
    buf[i:i + n] += sig[:n] * gain


def env_adsr(n, a, d, s, r, sustain_len):
    t = t_of(n)
    e = np.ones(n) * s
    e = np.where(t < a, t / max(a, 1e-4), e)
    e = np.where((t >= a) & (t < a + d), 1 - (1 - s) * (t - a) / max(d, 1e-4), e)
    rel = t > sustain_len
    e = np.where(rel, s * np.exp(-(t - sustain_len) / max(r, 1e-4)), e)
    return e


# ---------------- инструменты ----------------
def saw(f, n, phase=0.0):
    t = t_of(n)
    return 2 * ((f * t + phase) % 1.0) - 1


def pad_note(m, dur, bright):
    n = int((dur + 1.6) * SR)
    f = hz(m)
    sig = np.zeros(n)
    for det, ph in ((-0.09, 0.1), (0.0, 0.47), (0.1, 0.8)):
        sig += saw(f * 2 ** (det / 12), n, ph)
    sig = sig / 3 + 0.35 * np.sin(2 * np.pi * f * t_of(n))
    sig = lp(sig, 380 + 2600 * bright, 2)
    return sig * env_adsr(n, 0.55, 0.4, 0.8, 0.9, dur)


def pad_chord(notes, t0, dur, bright, gain, buf):
    for k, m in enumerate(notes):
        add(buf, pad_note(m, dur, bright), t0, gain / len(notes) ** 0.5, pan=(-0.5 + k / max(1, len(notes) - 1)) * 0.7)


def epiano(m, vel=1.0, dec=1.3):
    n = int((dec * 3) * SR)
    t = t_of(n)
    f = hz(m)
    idx = 1.6 * np.exp(-t / 0.35) + 0.25
    mod = np.sin(2 * np.pi * f * t)
    car = np.sin(2 * np.pi * f * t + idx * mod)
    tine = 0.22 * np.sin(2 * np.pi * f * 7.0 * t) * np.exp(-t / 0.07)
    a = np.minimum(t / 0.004, 1) * np.exp(-t / dec)
    return (car + tine) * a * vel


def bell(m, vel=1.0):
    n = int(3.5 * SR)
    t = t_of(n)
    f = hz(m)
    idx = 2.2 * np.exp(-t / 0.6)
    car = np.sin(2 * np.pi * f * t + idx * np.sin(2 * np.pi * f * 3.5 * t))
    car += 0.3 * np.sin(2 * np.pi * f * 2 * t) * np.exp(-t / 0.4)
    return car * np.minimum(t / 0.003, 1) * np.exp(-t / 1.4) * vel


def bass_note(m, dur):
    n = int((dur + 0.3) * SR)
    t = t_of(n)
    f = hz(m)
    s = np.sin(2 * np.pi * f * t) + 0.45 * np.sin(4 * np.pi * f * t) + 0.3 * np.sin(6 * np.pi * f * t)
    s = np.tanh(2.2 * s) / np.tanh(2.2)
    e = np.minimum(t / 0.01, 1) * np.where(t < dur, np.exp(-t / 1.6), np.exp(-dur / 1.6) * np.exp(-(t - dur) / 0.06))
    return lp(s * e, 1500)


def kick():
    n = int(0.45 * SR)
    t = t_of(n)
    f = 46 + 110 * np.exp(-t / 0.035)
    ph = 2 * np.pi * np.cumsum(f) / SR
    s = np.sin(ph) * np.exp(-t / 0.22)
    click = hp(rng.standard_normal(n), 3000) * np.exp(-t / 0.002) * 0.25
    return np.tanh(1.5 * (s + click))


def clap():
    n = int(0.35 * SR)
    t = t_of(n)
    noise = bp(rng.standard_normal(n), 1100, 4200)
    e = np.zeros(n)
    for k, off in enumerate((0, 0.009, 0.018)):
        e += np.where(t >= off, np.exp(-(t - off) / (0.012 if k < 2 else 0.11)), 0)
    return noise * e * 0.5


def shaker(vel=1.0):
    n = int(0.12 * SR)
    t = t_of(n)
    return hp(rng.standard_normal(n), 6500, 2) * np.minimum(t / 0.006, 1) * np.exp(-t / 0.03) * vel


def reverb(x, secs=2.4, wet=0.25):
    n = int(secs * SR)
    t = t_of(n)
    ir = rng.standard_normal((n, 2)) * np.exp(-t / (secs / 5.5))[:, None]
    ir = lp(ir, 5200)
    ir[: int(0.012 * SR)] = 0
    ir /= np.sqrt((ir ** 2).sum(axis=0))
    out = np.stack([ss.fftconvolve(x[:, c], ir[:, c])[: len(x)] for c in range(2)], axis=1)
    return x * (1 - wet) + out * wet * 1.6


# ---------------- гармония и форма ----------------
CH = {
    "Am9": (33, [55, 59, 60, 64]), "F#11": (29, [52, 57, 59, 60]),
    "F": (41, [53, 57, 60, 64]), "C/E": (40, [52, 55, 60, 62]), "Dm9": (38, [50, 53, 57, 60, 64]),
    "Bb": (34, [50, 53, 57, 60]), "Gm9": (43, [53, 58, 62, 57]), "Asus": (45, [55, 57, 62, 64]),
    "A": (45, [55, 57, 61, 64]), "Csus": (36, [53, 55, 60, 65]), "Fmaj9": (41, [57, 60, 64, 67]),
    "Bbmaj7": (34, [50, 53, 57, 62]),
}
S = CUES["scenes"]
nbars = int(np.ceil(TOTAL / BAR))


def section(bar):
    t = bar * BAR + 0.01
    if t < S["dark"]:
        return "intro"
    if t < S["flash"]:
        return "N2"
    if t < S["quiet"]:
        return "A"
    if t < S["remind"]:
        return "B"
    if t < S["money"]:
        return "A2"
    if t < S["settle"]:
        return "M"
    if t < S["evening"]:
        return "D"
    if t < S["end"]:
        return "C"
    return "E"


def chord_for(bar):
    sec = section(bar)
    if sec in ("intro", "N2"):
        return ["Am9", "F#11"][bar % 2]
    if sec in ("A", "B", "A2", "M"):
        return ["F", "C/E", "Dm9", "Bb"][(bar - int(round(S["flash"] / BAR))) % 4]
    if sec == "C":
        k = bar - int(round(S["evening"] / BAR))
        seq = ["Dm9", "Bbmaj7", "Gm9", "Asus", "Dm9", "Bbmaj7", "Gm9", "A"]
        return seq[min(k, len(seq) - 1)] if k < len(seq) else seq[k % 4]
    if sec == "D":
        return "Csus"
    k = bar - int(round(S["end"] / BAR))
    return ["Fmaj9", "Bbmaj7", "Fmaj9", "Fmaj9"][min(k, 3)]


def build_music():
    pads = np.zeros((N, 2))
    keys = np.zeros((N, 2))
    bells = np.zeros((N, 2))
    bass = np.zeros((N, 2))
    drums = np.zeros((N, 2))
    kicks = []
    K, CL = kick(), clap()

    for bar in range(nbars):
        t0 = bar * BAR
        sec = section(bar)
        name = chord_for(bar)
        root, notes = CH[name]
        # пэд
        bright = {"intro": 0.05 + 0.08 * min(bar, 4), "N2": 0.08, "A": 0.55, "B": 0.3, "A2": 0.55, "M": 0.85, "C": 0.28, "D": 0.5, "E": 0.7}[sec]
        g = {"intro": 0.75, "N2": 0.85, "A": 0.55, "B": 0.6, "A2": 0.55, "M": 0.6, "C": 0.62, "D": 0.8, "E": 0.7}[sec]
        pad_chord(notes, t0, BAR, bright, g, pads)
        # клавиши: восьмые по нотам аккорда
        if sec in ("A", "A2", "M", "C", "E") or (sec == "B"):
            arp = [0, 2, 1, 3, 2, 1, 3, 2] if sec != "C" else [0, 2, 1, 2, 0, 2, 1, 3]
            for k in range(8):
                if sec == "B" and k % 2:
                    continue
                if sec == "E" and t0 + k * BEAT / 2 > TOTAL - 2.0:
                    continue
                m = notes[arp[k] % len(notes)] + 12
                vel = (0.55 if k % 2 == 0 else 0.38) * (0.75 if sec == "C" else 1.0)
                add(keys, epiano(m, vel, 0.9), t0 + k * BEAT / 2, 0.6, pan=0.25 * np.sin(k))
        elif sec in ("intro", "N2") and bar >= 1:
            for k in (0, 3, 6):
                add(keys, epiano(notes[k % len(notes)] + 12, 0.28, 1.6), t0 + k * BEAT / 2, 0.3, pan=-0.2)
        # бас
        if sec in ("A", "A2", "M", "C", "E"):
            pattern = [(0, 1.4), (1.5, 0.45), (2, 1.4), (3.5, 0.4)] if sec != "C" else [(0, 1.8), (2.5, 1.2)]
            if sec == "E":
                pattern = [(0, 3.6)]
            for b, d in pattern:
                add(bass, bass_note(root, d * BEAT), t0 + b * BEAT, 0.5)
        # ударные
        if sec in ("A", "A2", "M") or (sec == "C" and bar - int(round(S["evening"] / BAR)) >= 2):
            for b in (0, 2) if sec not in ("C", "M") else (0, 2, 2.75):
                add(drums, K, t0 + b * BEAT, 0.62)
                kicks.append(t0 + b * BEAT)
            for b in (1, 3):
                add(drums, CL, t0 + b * BEAT, 0.28, pan=0.05)
        if sec == "C" and bar - int(round(S["evening"] / BAR)) < 2 and bar * BAR >= S["evening"]:
            add(drums, K, t0, 0.55)
            kicks.append(t0)
        if sec in ("A", "A2", "M", "C"):
            for k in range(16 if sec != "B" else 8):
                step = BEAT / 4 if sec != "B" else BEAT / 2
                sw = 0.018 if k % 2 else 0
                add(drums, shaker(0.9 if k % 4 == 2 else 0.5), t0 + k * step + sw, 0.22, pan=0.35)
    HH = hp(rng.standard_normal(int(0.08 * SR)), 8000, 2) * np.exp(-t_of(int(0.08 * SR)) / 0.018)
    for bar in range(nbars):
        t0 = bar * BAR
        if S["money"] <= t0 < S["settle"]:
            k = (t0 - S["money"]) / (S["settle"] - S["money"])
            for b in range(8):
                add(drums, HH, t0 + b * BEAT / 2 + BEAT / 4, 0.12 + 0.22 * k, pan=-0.3)
    # колокольчик-мотив: на шторке и в финале
    motif = [(0, 77), (0.5, 76), (1.0, 72), (2.0, 74), (3.0, 72)]
    for start in (12.35, 29.25, S["quiet"] + BEAT * 0.5, S["end"] + BEAT * 0.5):
        for b, m in motif:
            add(bells, bell(m, 0.5), start + b * BEAT, 0.5, pan=0.15)
    # подъём к названию: шум, раскрывающийся фильтром
    rl = 2.4
    n = int(rl * SR)
    t = t_of(n)
    noise = rng.standard_normal(n)
    swell = np.zeros(n)
    for c0 in range(0, n, 2400):
        seg = noise[c0:c0 + 2400]
        fc = 300 + 5500 * (c0 / n) ** 2
        swell[c0:c0 + len(seg)] = lp(seg, fc)
    swell *= (t / rl) ** 2.2 * 0.5
    add(pads, swell, S["flash"] - rl, 0.5)

    # сайдчейн по бочке: пэд и бас приседают
    duck = np.ones(N)
    tt = t_of(N)
    for kt in kicks:
        i = int(kt * SR)
        m = min(N - i, int(0.5 * SR))
        duck[i:i + m] = np.minimum(duck[i:i + m], 1 - 0.38 * np.exp(-tt[:m] / 0.14))
    pads *= duck[:, None]
    bass *= duck[:, None]

    pads = hp(pads, 110, 2)
    music = reverb(pads, 3.0, 0.35) + reverb(keys, 2.2, 0.28) * 0.9 + reverb(bells, 3.2, 0.4) + bass + reverb(drums, 1.2, 0.08)
    # темнота глуше и тише, вдох перед вспышкой, подъём в деньгах, пауза на долгах
    tt = t_of(N)
    dark = (tt >= S["dark"]) & (tt < S["flash"])
    music[dark] = lp(music, 1800)[dark] * 0.72
    g = np.ones(N)
    night = tt < S["dark"]
    g[night] = 0.68 + 0.27 * np.clip((tt[night] - 0.6) / 4.2, 0, 1)
    g[dark] = 0.66
    g = np.where((tt >= S["quiet"]) & (tt < S["remind"]), 0.6, g)
    g = np.where((tt >= 24.2) & (tt < 24.8), 0.7, g)
    g = np.where((tt >= 9.34) & (tt < S["flash"]), np.clip((9.40 - tt) / 0.06, 0, 1), g)
    mm = (tt >= S["money"]) & (tt < S["settle"])
    g[mm] = 0.82 + 0.36 * (tt[mm] - S["money"]) / (S["settle"] - S["money"])
    g = np.where((tt >= S["settle"]) & (tt < S["evening"]), 0.7, g)
    g = ss.lfilter([0.002], [1, -0.998], g) / 1.0  # сглаживаем ступени (~10 мс)
    g[(tt >= 9.40) & (tt < S["flash"])] = 0
    music *= g[:, None]
    fade_n = int(0.6 * SR)
    music[N - fade_n:] *= np.linspace(1, 0, fade_n)[:, None] ** 1.5
    music = hp(music, 32)
    music = music - 0.3 * lp(music, 120) + 0.6 * hp(music, 1500)
    music = np.tanh(music * 0.9)
    return music / (np.abs(music).max() + 1e-9) * 0.7


# ---------------- шумы ----------------
SFX_DIR = os.path.join(HERE, "sfx")


def load(name):
    path = os.path.join(SFX_DIR, name)
    sr, x = wavfile.read(path)
    x = x.astype(np.float32)
    if x.dtype.kind == "i" or np.abs(x).max() > 2:
        x /= 32768.0
    if x.ndim == 1:
        x = np.stack([x, x], axis=1)
    assert sr == SR, f"{name}: {sr}"
    return x


def anchor(x):
    """Момент, когда звук «бьёт»: первая точка, где огибающая доходит до 50 % пика."""
    e = np.abs(x).max(axis=1)
    e = np.convolve(e, np.ones(96) / 96, mode="same")
    return int(np.argmax(e >= 0.5 * e.max()))


def chord_at(t):
    return CH[chord_for(int(t // BAR))]


def synth_hit(c):
    """Удар с телом в 150–2000 Гц, в тон аккорду: на телефоне слышен, с басом не спорит."""
    root, notes = chord_at(c["t"] + 0.05)
    n = int(3.2 * SR)
    t = t_of(n)
    f0 = hz(root + 12)
    body = np.sin(2 * np.pi * f0 * t) + 0.6 * np.sin(2 * np.pi * f0 * 2 * t) + 0.35 * np.sin(2 * np.pi * hz(notes[1] + 12) * t)
    body = body + 0.7 * np.sin(2 * np.pi * hz(root + 24) * t) + 0.45 * np.sin(2 * np.pi * hz(notes[2] + 24) * t)
    body = np.tanh(2.5 * body) * (0.45 * np.exp(-t / 0.25) + 0.75 * np.exp(-t / 1.4))  # длинный хвост
    sub = np.sin(2 * np.pi * hz(root) * t) * np.exp(-t / 0.9) * 0.7
    crack = bp(rng.standard_normal(n), 300, 3500) * np.exp(-t / 0.035) * 1.2
    tail = lp(rng.standard_normal(n), 2500) * np.exp(-t / 0.4) * 0.25
    x = (body * 1.0 + sub * 0.4 + crack * 1.6 + tail * 1.5) * np.minimum(t / 0.002, 1)
    x = np.stack([x, x], axis=1)
    return reverb(x, 2.6, 0.3) / np.abs(x).max()


def synth_riser(c):
    """Подъём: шум открывается фильтром, тон ползёт вверх на октаву, громкость растёт до конца."""
    d = c["end"] - c["t"]
    n = int(d * SR)
    t = t_of(n)
    k = t / d
    noise = rng.standard_normal(n)
    out = np.zeros(n)
    for c0 in range(0, n, 2400):
        seg = noise[c0:c0 + 2400]
        fc = 400 + 7000 * (c0 / n) ** 1.8
        out[c0:c0 + len(seg)] = bp(seg, fc * 0.5, min(fc * 1.6, SR * 0.45))
    root, _ = chord_at(c["t"])
    f = hz(root + 24) * 2 ** k
    tone = np.sin(2 * np.pi * np.cumsum(f) / SR) * 0.5
    x = (out * 0.8 + tone) * k ** 2.2
    x[-int(0.02 * SR):] *= np.linspace(1, 0, int(0.02 * SR))  # без щелчка на обрыве перед паузой
    x = np.stack([x * (1 - 0.3 * k), x * (1 + 0.3 * k)], axis=1)
    return x / np.abs(x).max()


def synth_close(c):
    """Закрывающая точка: колокольчиковый аккорд Fmaj9 с мягким низом."""
    n = int(2.4 * SR)
    x = np.zeros(n)
    for i, m in enumerate((65, 69, 72, 76, 79)):
        b = bell(m, 0.6)[:n]
        x[int(i * 0.012 * SR):int(i * 0.012 * SR) + len(b)] += b[: n - int(i * 0.012 * SR)]
    t = t_of(n)
    x += np.sin(2 * np.pi * hz(53) * t) * np.exp(-t / 0.8) * 0.8
    x = np.stack([x, x], axis=1)
    return reverb(x, 2.4, 0.3) / np.abs(x).max()


def build_sfx():
    buf = np.zeros((N, 2))
    log = []
    for c in CUES.get("sfx", []):
        if c["file"].startswith("synth:"):
            kind = c["file"][6:]
            x = {"hit": synth_hit, "riser": synth_riser, "close": synth_close}[kind](c)
            t = c["t"] + (0 if kind == "riser" else 1 / 30)
            add(buf, x, t, 10 ** (c.get("db", 0) / 20))
            log.append((c["t"], c["file"], 0))
            continue
        x = load(c["file"])
        if c.get("rate"):
            n = len(x)
            idx = np.arange(0, n - 1, c["rate"])
            x = np.stack([np.interp(idx, np.arange(n), x[:, ch]) for ch in range(2)], axis=1)
        if c.get("align") == "end":
            x = x[-int((c["end"] - c["t"]) * SR):].copy()
            fi = int(0.4 * SR)
            x[:fi] *= np.linspace(0, 1, fi)[:, None]
        if c.get("dur"):
            x = x[: int(c["dur"] * SR)].copy()
            fn = min(len(x), int(0.05 * SR))
            x[-fn:] *= np.linspace(1, 0, fn)[:, None]
        a = 0 if c.get("align") in ("start", "end") else anchor(x)
        # звук бьёт через один кадр после картинки
        t = c["t"] + (0 if c.get("align") == "end" else 1 / 30) - a / SR
        add(buf, x, t, 10 ** (c.get("db", 0) / 20), pan=c.get("pan", 0))
        log.append((c["t"], c["file"], round(a / SR, 3)))
    return buf, log


def loudnorm(src, dst):
    """Громкость к −14 LUFS одним линейным усилением; редкие пики (удар) срезает мягкий ограничитель
    до −2 дБ, поэтому динамика ролика не сплющивается (раньше ffmpeg уходил в динамический режим)."""
    def measure(path):
        cmd = ["ffmpeg", "-hide_banner", "-i", path, "-af", "ebur128=peak=true", "-f", "null", "-"]
        out = subprocess.run(cmd, capture_output=True, text=True).stderr
        return float(re.findall(r"I:\s+(-?[\d.]+) LUFS", out)[-1])
    sr, x = wavfile.read(src)
    x = x.astype(np.float64)
    for _ in range(3):
        g = 10 ** ((-14.0 - measure(src)) / 20)
        y = x * g
        thr = 10 ** (-2.0 / 20)
        env = np.abs(y).max(axis=1)
        # огибающая: мгновенная атака, отпускание 80 мс; заглядывание вперёд на 2 мс
        look = int(0.002 * sr)
        env = np.maximum.accumulate(np.lib.stride_tricks.sliding_window_view(np.pad(env, (0, look)), look + 1).max(axis=1)[None, :], axis=0)[0]
        gr = np.minimum(1.0, thr / np.maximum(env, 1e-9))
        gr = ss.lfilter([1 - np.exp(-1 / (0.08 * sr))], [1, -np.exp(-1 / (0.08 * sr))], 1 - gr)
        gr = 1 - np.maximum(gr, 1 - np.minimum(1.0, thr / np.maximum(env, 1e-9)))
        y = y * gr[:, None]
        tmp = dst + ".tmp.wav"
        wavfile.write(tmp, sr, y.astype(np.float32))
        err = -14.0 - measure(tmp)
        if abs(err) < 0.15:
            break
        x = x * 10 ** (err / 20)
    y = np.clip(y, -0.999, 0.999)
    wavfile.write(dst, sr, (y * 32767).astype(np.int16))
    os.remove(tmp)


if __name__ == "__main__":
    os.makedirs(os.path.join(HERE, "out"), exist_ok=True)
    music = build_music()
    sfx, log = build_sfx()
    wavfile.write(os.path.join(HERE, "out", "music.wav"), SR, music.astype(np.float32))
    wavfile.write(os.path.join(HERE, "out", "sfx.wav"), SR, sfx.astype(np.float32))
    # музыка приседает под шумы (до −4 дБ), чтобы щелчки не тонули
    env = np.abs(hp(sfx, 300, 2)).max(axis=1)
    env = ss.lfilter([1 - np.exp(-1 / (0.03 * SR))], [1, -np.exp(-1 / (0.03 * SR))], env)
    duck = 1 - 0.37 * np.clip(env / (env.max() * 0.25 + 1e-9), 0, 1)
    # под ударом (synth:hit) музыка не приседает: вспышка не проваливается
    m = np.zeros(len(duck))
    for c in CUES.get("sfx", []):
        if c["file"] == "synth:hit":
            m[int(c["t"] * SR):int((c["t"] + 1.3) * SR)] = 1
    m = ss.lfilter([1 - np.exp(-1 / (0.05 * SR))], [1, -np.exp(-1 / (0.05 * SR))], m)
    duck = duck + (1 - duck) * m
    mix = music * 0.78 * duck[:, None] + sfx * CUES.get("sfx_gain", 0.55)
    tail = int(0.4 * SR)  # общий хвост: закрывающий аккорд гаснет вместе с музыкой, без обрыва
    mix[-tail:] *= np.linspace(1, 0, tail)[:, None] ** 2
    mix = mix / max(1.0, np.abs(mix).max() / 0.95)
    pre = os.path.join(HERE, "out", "mix-pre.wav")
    wavfile.write(pre, SR, mix.astype(np.float32))
    os.makedirs(os.path.join(ROOT, "assets", "audio"), exist_ok=True)
    loudnorm(pre, os.path.join(ROOT, "assets", "audio", "soundtrack.wav"))
    for row in log:
        print("sfx", *row)
    print("готово:", os.path.join(ROOT, "assets", "audio", "soundtrack.wav"))
