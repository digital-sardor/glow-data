"""Звук сцены гайда: своя музыка (синтез), шумы интерфейса по журналу действий, голос, приседание музыки под голос.

python3 audio/mix.py audio/cues-<id>.json [--mood lift] [--music-db -21] [--no-master]
  → audio/out/<id>.wav (48 кГц стерео). Для отдельной сцены — мастер −14 LUFS, пик ≤ −1 dBTP;
    для глав фильма громкость выравнивается при склейке (--no-master).
Шумы выставляются по началу их удара (onset), чтобы щелчок совпал с кадром нажатия.
"""
import json, os, sys, subprocess, argparse
import numpy as np
from scipy import signal as ss
from scipy.io import wavfile

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
SR = 48000
ap = argparse.ArgumentParser()
ap.add_argument('cues'); ap.add_argument('--mood', default=None); ap.add_argument('--music-db', type=float, default=None)
ap.add_argument('--no-master', action='store_true'); ap.add_argument('--out', default=None); ap.add_argument('--seed', type=int, default=20261123)
a = ap.parse_args()
C = json.load(open(a.cues))
DUR = C['duration']; N = int((DUR + 0.02) * SR)
rng = np.random.default_rng(a.seed)
MOOD = a.mood or C.get('mood') or 'flow'

def t_of(n): return np.arange(n) / SR
def hz(m): return 440.0 * 2 ** ((m - 69) / 12)
def lp(x, fc, order=2):
    b, a_ = ss.butter(order, min(fc, SR * 0.45) / (SR / 2), 'low'); return ss.lfilter(b, a_, x, axis=0)
def hp(x, fc, order=2):
    b, a_ = ss.butter(order, fc / (SR / 2), 'high'); return ss.lfilter(b, a_, x, axis=0)
def add(buf, sig, t0, gain=1.0, pan=0.0):
    i = int(round(t0 * SR))
    if i >= len(buf): return
    if sig.ndim == 1:
        l, r = np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)
        sig = np.stack([sig * l * 1.414, sig * r * 1.414], axis=1)
    if i < 0: sig = sig[-i:]; i = 0
    n = min(len(sig), len(buf) - i); buf[i:i + n] += sig[:n] * gain
def env_adsr(n, at, d, s, r, sus):
    t = t_of(n); e = np.ones(n) * s
    e = np.where(t < at, t / max(at, 1e-4), e)
    e = np.where((t >= at) & (t < at + d), 1 - (1 - s) * (t - at) / max(d, 1e-4), e)
    return np.where(t > sus, s * np.exp(-(t - sus) / max(r, 1e-4)), e)
def saw(f, n, ph=0.0): return 2 * ((f * t_of(n) + ph) % 1.0) - 1
def pad_note(m, dur, bright):
    n = int((dur + 1.8) * SR); f = hz(m); s = np.zeros(n)
    for det, ph in ((-0.08, 0.1), (0.0, 0.47), (0.09, 0.8)): s += saw(f * 2 ** (det / 12), n, ph)
    s = s / 3 + 0.4 * np.sin(2 * np.pi * f * t_of(n))
    return lp(s, 320 + 1900 * bright, 2) * env_adsr(n, 0.8, 0.5, 0.8, 1.2, dur)
def epiano(m, vel=1.0, dec=1.4):
    n = int(dec * 3 * SR); t = t_of(n); f = hz(m)
    idx = 1.4 * np.exp(-t / 0.3) + 0.2
    car = np.sin(2 * np.pi * f * t + idx * np.sin(2 * np.pi * f * t))
    tine = 0.18 * np.sin(2 * np.pi * f * 7.0 * t) * np.exp(-t / 0.06)
    return (car + tine) * np.minimum(t / 0.004, 1) * np.exp(-t / dec) * vel
def pluck(m, vel=1.0):
    n = int(1.2 * SR); t = t_of(n); f = hz(m)
    s = np.sin(2 * np.pi * f * t) + 0.35 * np.sin(4 * np.pi * f * t) * np.exp(-t / 0.08)
    return lp(s, 3200) * np.minimum(t / 0.002, 1) * np.exp(-t / 0.32) * vel
def bass_note(m, dur):
    n = int((dur + 0.3) * SR); t = t_of(n); f = hz(m)
    s = np.sin(2 * np.pi * f * t) + 0.3 * np.sin(4 * np.pi * f * t)
    e = np.minimum(t / 0.015, 1) * np.where(t < dur, np.exp(-t / 2.2), np.exp(-dur / 2.2) * np.exp(-(t - dur) / 0.08))
    return lp(s * e, 900)
def kick():
    n = int(0.4 * SR); t = t_of(n); f = 48 + 90 * np.exp(-t / 0.03)
    return np.tanh(1.3 * np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.2))
def shaker(vel=1.0):
    n = int(0.1 * SR); t = t_of(n)
    return hp(rng.standard_normal(n), 7000, 2) * np.minimum(t / 0.006, 1) * np.exp(-t / 0.025) * vel
def reverb(x, secs=2.6, wet=0.28):
    n = int(secs * SR); t = t_of(n)
    ir = rng.standard_normal((n, 2)) * np.exp(-t / (secs / 5.5))[:, None]; ir = lp(ir, 5000); ir[:int(0.015 * SR)] = 0
    ir /= np.sqrt((ir ** 2).sum(axis=0))
    out = np.stack([ss.fftconvolve(x[:, c], ir[:, c])[:len(x)] for c in range(2)], axis=1)
    return x * (1 - wet) + out * wet * 1.5

# ---------- музыка ----------
CH = {'Fmaj9': (41, [57, 60, 64, 67]), 'C/E': (40, [52, 55, 60, 62]), 'Dm9': (38, [50, 53, 57, 60, 64]), 'Bbmaj7': (34, [50, 53, 57, 62]),
      'Gm9': (43, [53, 58, 62, 57]), 'Csus': (36, [53, 55, 60, 65]), 'Am7': (45, [55, 60, 64, 67]), 'Bbmaj9': (34, [53, 57, 60, 62])}
MOODS = {
    'calm':   dict(bpm=84, prog=['Fmaj9', 'C/E', 'Dm9', 'Bbmaj7'], bright=0.35, keys=True, arp=False, kick=False, shake=False, bass=True),
    'flow':   dict(bpm=92, prog=['Fmaj9', 'Am7', 'Dm9', 'Bbmaj9'], bright=0.5, keys=True, arp=True, kick=False, shake=True, bass=True),
    'lift':   dict(bpm=96, prog=['Dm9', 'Bbmaj7', 'Fmaj9', 'Csus'], bright=0.6, keys=True, arp=True, kick=True, shake=True, bass=True),
    'resolve':dict(bpm=84, prog=['Bbmaj9', 'Fmaj9', 'Gm9', 'Fmaj9'], bright=0.4, keys=True, arp=False, kick=False, shake=False, bass=True),
}
def build_music(dur, mood, offset_bars=0):
    M = MOODS[mood]; beat = 60 / M['bpm']; bar = 4 * beat; n = int((dur + 0.05) * SR)
    pads, keys, arp, bass, dr = (np.zeros((n, 2)) for _ in range(5))
    K = kick()
    for b in range(int(np.ceil(dur / bar)) + 1):
        t0 = b * bar; root, notes = CH[M['prog'][(b + offset_bars) % len(M['prog'])]]
        for k, m in enumerate(notes): add(pads, pad_note(m, bar + 0.3, M['bright']), t0, 0.16 / len(notes) ** 0.5, pan=(-0.6 + 1.2 * k / max(1, len(notes) - 1)))
        if M['bass']: add(bass, bass_note(root, bar * 0.9), t0, 0.22)
        if M['keys']:
            for q, v in ((0, 0.11), (2.5, 0.07)):
                for k, m in enumerate(notes[:4]): add(keys, epiano(m + 12, v), t0 + q * beat + 0.012 * k, 1.0, pan=0.15 * (k - 1.5))
        if M['arp']:
            seq = [notes[i % len(notes)] + 12 for i in (0, 2, 1, 3, 2, 4, 3, 1)]
            for i, m in enumerate(seq): add(arp, pluck(m, 0.05 if i % 2 else 0.07), t0 + i * beat / 2, 1.0, pan=0.35 if i % 2 else -0.35)
        if M['kick']:
            for q in (0, 2): add(dr, K, t0 + q * beat, 0.16)
        if M['shake']:
            for i in range(8): add(dr, shaker(0.05 if i % 2 else 0.03), t0 + i * beat / 2, 1.0, pan=0.3)
    mus = reverb(pads + keys + arp * 0.9, 3.0, 0.32) + bass + dr
    mus = lp(mus, 9000)
    return mus

# ---------- шумы ----------
SFX = {}
def sfx(name):
    if name not in SFX:
        sr, x = wavfile.read(os.path.join(HERE, 'sfx', name + '.wav')); x = x.astype(np.float32) / 32768.0
        if x.ndim == 1: x = np.stack([x, x], 1)
        env = np.abs(x).max(1); pk = env.max() or 1
        on = int(np.argmax(env > pk * 0.12)); on = max(0, on - int(0.002 * SR))
        SFX[name] = (x / pk, on / SR)
    return SFX[name]
def put(buf, name, t, db, pan=0.0, rate=1.0):
    x, on = sfx(name)
    if rate != 1.0:
        idx = np.arange(0, len(x) - 1, rate); x = np.stack([np.interp(idx, np.arange(len(x)), x[:, c]) for c in range(2)], 1); on /= rate
    l, r = np.cos((pan + 1) * np.pi / 4) * 1.414, np.sin((pan + 1) * np.pi / 4) * 1.414
    add(buf, x * np.array([l, r]), t - on, 10 ** (db / 20))

def blip(f, n=0.09):
    k = int(n * SR); t = t_of(k); s = np.sin(2 * np.pi * f * t) * np.exp(-t / 0.03) * np.minimum(t / 0.002, 1)
    return np.stack([s, s], 1)

def build_sfx():
    buf = np.zeros((N, 2)); phone = C['device'] == 'phone'
    ev = sorted(C['events'], key=lambda e: e['t'])
    for i, e in enumerate(ev):
        k, t = e['kind'], e['t']
        if k == 'focus' or k == 'point':
            add(buf, blip(1568) * 0.5 + blip(2093) * 0.25, t + 0.06, 10 ** (-27 / 20))   # обводка: тихий стеклянный «тик»
            if e.get('label'): put(buf, 'psnap', t + 0.15, -27)                      # подпись
            put(buf, 'px-whoosh-short', t - 0.45, -30)                                 # камера подъезжает
        elif k == 'tap':
            put(buf, 'px-click-soft', t, -12); put(buf, 'pop', t + 0.005, -28)
        elif k == 'click':
            put(buf, 'px-click', t, -13)
        elif k == 'type':
            n = len(e.get('text', '')); d = e.get('dur', n * 0.09)
            for j in range(n):
                put(buf, 'px-key-press', t + d * j / max(1, n), -24 + 3 * rng.random(), pan=-0.1 + 0.2 * rng.random(), rate=0.9 + 0.25 * rng.random())
        elif k == 'scroll':
            put(buf, 'swipe', t, -30)
        elif k == 'shutter':
            put(buf, 'px-click', t, -10); put(buf, 'latch', t + 0.05, -16)
    for s in C.get('stingers', []): put(buf, s['name'], s['t'], s.get('db', -18))
    return buf

def build_voice():
    buf = np.zeros((N, 2)); spans = []
    for st in C['steps']:
        if not st.get('vo'): continue
        sr, x = wavfile.read(os.path.join(ROOT, st['vo'])); x = x.astype(np.float32) / 32768.0
        if x.ndim == 1: x = np.stack([x, x], 1)
        t = st['start'] + st.get('voAt', 0.25); add(buf, x, t); spans.append((t, t + len(x) / SR))
    return buf, spans

def duck(mus, voice, depth_db=9.0):
    env = np.abs(voice).max(1)
    win = int(0.03 * SR); env = np.sqrt(np.convolve(env ** 2, np.ones(win) / win, 'same'))
    on = (env > 0.02).astype(np.float32)
    # атака 80 мс, отпуск 450 мс
    g = np.zeros_like(on); a_, r_ = np.exp(-1 / (0.08 * SR)), np.exp(-1 / (0.45 * SR)); y = 0.0
    for i in range(0, len(on), 48):
        target = on[i]; c = a_ ** 48 if target > y else r_ ** 48; y = target + (y - target) * c; g[i:i + 48] = y
    gain = 10 ** (-depth_db * g / 20)
    return mus * gain[:, None]

mus = build_music(DUR, MOOD)[:N]
mus = np.pad(mus, ((0, max(0, N - len(mus))), (0, 0)))
fi, fo = int(0.8 * SR), int(1.2 * SR)
mus[:fi] *= np.linspace(0, 1, fi)[:, None]; mus[-fo:] *= np.linspace(1, 0, fo)[:, None]
voice, spans = build_voice()
sfx_ = build_sfx()
def rms_db(x): return 20 * np.log10(np.sqrt((x ** 2).mean()) + 1e-9)
mdb = a.music_db if a.music_db is not None else -24
mus *= 10 ** ((mdb - rms_db(mus)) / 20)
mus = duck(mus, voice, 9.0)
mix = voice + mus + sfx_
os.makedirs(os.path.join(HERE, 'out'), exist_ok=True)
out = a.out or os.path.join(HERE, 'out', f"{C['id']}.wav")
tmp = out + '.raw.wav'
wavfile.write(tmp, SR, (np.clip(mix, -1, 1) * 32767).astype(np.int16))
if a.no_master:
    os.replace(tmp, out)
else:
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', tmp, '-af', 'loudnorm=I=-14:TP=-1.2:LRA=9,aresample=48000', '-c:a', 'pcm_s16le', out], check=True)
    os.remove(tmp)
print(out, f'{DUR:.2f} s, mood {MOOD}, voice lines {len(spans)}')
