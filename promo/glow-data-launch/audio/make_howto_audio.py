"""Звук ролика «Как пользоваться»: куски готовой дорожки промо по тем же тактам, что и картинка.

Склейки по 120 мс с равной мощностью, затем громкость к −14 LUFS, пик ≤ −1.5 dBTP.
Читает audio/howto-cues.json (пишет build-howto.mjs) и assets/audio/soundtrack.wav (промо).
Пишет assets/audio/howto.wav.
"""
import json
import os
import subprocess
import sys

import numpy as np
from scipy.io import wavfile

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, HERE)
from make_audio import loudnorm  # noqa: E402

H = json.load(open(os.path.join(HERE, "howto-cues.json")))
sr, x = wavfile.read(os.path.join(ROOT, "assets", "audio", "soundtrack.wav"))
x = x.astype(np.float64)
if np.abs(x).max() > 2:
    x /= 32768.0
XF = int(0.12 * sr)
N = int(H["total"] * sr)
out = np.zeros((N, 2))
for i, (a, b, h) in enumerate(H["segments"]):
    s0, s1 = int(a * sr), int(b * sr)
    seg = x[max(0, s0 - (XF if i else 0)):s1].copy()
    d0 = int(h * sr) - (XF if i else 0)
    if i:
        k = np.linspace(0, 1, XF)[:, None]
        seg[:XF] *= np.sin(k * np.pi / 2)  # вход куска
        # хвост предыдущего куска гаснет на той же длине
        tail = out[d0:d0 + XF]
        out[d0:d0 + XF] = tail * np.cos(k * np.pi / 2)
    out[d0:d0 + len(seg)] += seg[: N - d0]
pre = os.path.join(HERE, "out", "howto-pre.wav")
os.makedirs(os.path.dirname(pre), exist_ok=True)
wavfile.write(pre, sr, out.astype(np.float32))
loudnorm(pre, os.path.join(ROOT, "assets", "audio", "howto.wav"))
print("готово: assets/audio/howto.wav")
