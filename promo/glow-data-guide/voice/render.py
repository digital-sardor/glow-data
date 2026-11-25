# Озвучка по списку фраз: дубли VoxCPM2 (клон голоса-образца), выбор дубля по распознаванию и замерам, обработка.
# python3 voice/render.py <lines.json> <outdir> [--voice vera] [--seeds 7,21,88]
#   lines.json: [{"id": "open", "text": "..."}]   (текст с числами словами; словарь voice/lexicon.txt применяется сам)
# Результат: <outdir>/<id>.wav (48 кГц, моно→стерео, около −16 LUFS), <outdir>/picks.json с замерами.
# VoiceStudio общий: перед каждым дублем выбирается VoxCPM2, в конце возвращается прежний движок.
import sys, os, json, re, difflib, subprocess, argparse, urllib.request
import numpy as np
from scipy.io import wavfile

HERE = os.path.dirname(os.path.abspath(__file__))
API = 'http://127.0.0.1:3900'
REF_TEXT = 'Это Глоу Дата — ваш рабочий кабинет косметолога. Откройте запись клиента прямо из расписания. Из аванса спишется один миллион двести тысяч сум, а остаток на складе посчитается сам.'

ap = argparse.ArgumentParser()
ap.add_argument('lines'); ap.add_argument('outdir')
ap.add_argument('--voice', default='vera'); ap.add_argument('--seeds', default='7,21,88')
ap.add_argument('--force', action='store_true')
a = ap.parse_args()
lines = json.load(open(a.lines))
out = os.path.abspath(a.outdir); takes = os.path.join(out, 'takes'); os.makedirs(takes, exist_ok=True)
lex = []
lp = os.path.join(HERE, 'lexicon.txt')
if os.path.exists(lp):
    for l in open(lp, encoding='utf8'):
        if '->' in l and not l.strip().startswith('#'):
            k, v = [x.strip() for x in l.split('->', 1)]; lex.append((k, v))
def tts_text(t):
    for k, v in lex: t = t.replace(k, v)
    return t

def curl(args):
    return subprocess.run(['curl', '-s'] + args, capture_output=True)
eng = json.loads(curl([f'{API}/engines/tts']).stdout)
before = {'backend_id': eng['active'], 'model_id': 'voxcpm2' if 'VoxCPM2' in (eng.get('active_model') or '') else eng.get('active_model')}

def take(text, seed, f):
    curl(['-X', 'POST', f'{API}/engines/select', '-H', 'Content-Type: application/json', '-d', json.dumps({'family': 'tts', 'backend_id': 'mlx-audio', 'model_id': 'voxcpm2'})])
    rt = REF_TEXT if a.voice != 'ilya' else REF_TEXT.split(', а остаток')[0]
    curl(['-o', f, '-X', 'POST', f'{API}/generate', '-F', f'ref_audio=@{HERE}/refs/{a.voice}.wav', '-F', f'ref_text={rt}', '-F', 'language=ru',
          '-F', f'seed={seed}', '-F', 'effect_preset=raw', '-F', f'text={text}'])
    ok = subprocess.run(['ffprobe', '-v', 'error', f], capture_output=True).returncode == 0
    if not ok: os.remove(f)
    return ok

import mlx_whisper
NUMW = {'ноль':0,'один':1,'одна':1,'одну':1,'два':2,'две':2,'три':3,'четыре':4,'пять':5,'шесть':6,'семь':7,'восемь':8,'девять':9,'десять':10,'одиннадцать':11,'двенадцать':12,'тринадцать':13,'четырнадцать':14,'пятнадцать':15,'шестнадцать':16,'семнадцать':17,'восемнадцать':18,'девятнадцать':19,'двадцать':20,'тридцать':30,'сорок':40,'пятьдесят':50,'шестьдесят':60,'семьдесят':70,'восемьдесят':80,'девяносто':90,'сто':100,'двести':200,'триста':300,'четыреста':400,'пятьсот':500,'шестьсот':600,'семьсот':700,'восемьсот':800,'девятьсот':900}
def words_to_num(ws):
    total, cur, used = 0, 0, False
    for w in ws:
        w = w.lower()
        if w in NUMW: cur += NUMW[w]; used = True
        elif w.startswith('тысяч'): total += (cur or 1) * 1000; cur = 0; used = True
        elif w.startswith('миллион'): total += (cur or 1) * 1000000; cur = 0; used = True
        else: break
    return total + cur if used else None
def nums_of(s):
    s = s.lower().replace('ё', 'е'); toks = re.findall(r'\d[\d\s]*\d|\d|[а-я]+', s); res = []; i = 0
    while i < len(toks):
        t = toks[i]
        if t[0].isdigit():
            v = int(t.replace(' ', ''))
            j = i + 1
            while j < len(toks) and (toks[j].startswith('тысяч') or toks[j].startswith('миллион') or toks[j][0].isdigit()):
                if toks[j].startswith('тысяч'): v *= 1000
                elif toks[j].startswith('миллион'): v *= 1000000
                else: v += int(toks[j].replace(' ', ''))
                j += 1
            res.append(v); i = j; continue
        if t in NUMW or t.startswith('тысяч') or t.startswith('миллион'):
            j = i
            while j < len(toks) and (toks[j] in NUMW or toks[j].startswith('тысяч') or toks[j].startswith('миллион')): j += 1
            v = words_to_num(toks[i:j]); res.append(v); i = j; continue
        i += 1
    # «миллион двести тысяч» распознаётся как «1 миллион 200 тысяч»: сравниваем суммы групп
    return sorted(res)
def norm(s):
    s = s.lower().replace('ё', 'е'); s = re.sub(r'\d+', ' ', s)
    s = ' '.join(w for w in re.findall(r'[а-яa-z]+', s) if w not in NUMW and not w.startswith('тысяч') and not w.startswith('миллион'))
    return s
def pitch(f):
    sr, x = wavfile.read(f); x = x.astype(np.float32); x = x.mean(1) if x.ndim > 1 else x; x /= (np.abs(x).max() or 1)
    fr, hop, out = int(0.04*sr), int(0.01*sr), []
    for i in range(0, len(x)-fr, hop*2):
        w = x[i:i+fr]
        if np.sqrt((w**2).mean()) < 0.03: continue
        w = w - w.mean(); ac = np.correlate(w, w, 'full')[fr-1:]; lo, hi = int(sr/400), int(sr/70); k = lo + np.argmax(ac[lo:hi])
        if ac[k] > 0.45*ac[0]: out.append(sr/k)
    return float(np.median(out)) if out else 0.0
def measure(f, text):
    r = mlx_whisper.transcribe(f, path_or_hf_repo='mlx-community/whisper-large-v3-turbo', language='ru', word_timestamps=True)
    ws = [w for s in r['segments'] for w in s['words']]; hyp = r['text'].strip()
    match = difflib.SequenceMatcher(None, norm(text), norm(hyp)).ratio()
    gaps = [round(b['start'] - a_['end'], 2) for a_, b in zip(ws, ws[1:]) if b['start'] - a_['end'] > 0.75]
    speech = (ws[-1]['end'] - ws[0]['start']) if ws else 0
    wpm = len(text.split()) / speech * 60 if speech else 0
    nt, nh = nums_of(text), nums_of(hyp)
    return {'match': round(match, 3), 'wpm': round(wpm), 'gaps': gaps, 'nums_ok': nt == nh, 'nums': [nt, nh], 'heard': hyp, 'pitch': round(pitch(f)),
            'lead': round(ws[0]['start'], 2) if ws else 0, 'tail': round(ws[-1]['end'], 2) if ws else 0}

seeds = [int(s) for s in a.seeds.split(',')]
picks = {}
pp = os.path.join(out, 'picks.json')
if os.path.exists(pp) and not a.force: picks = json.load(open(pp))
try:
    for L in lines:
        lid, text = L['id'], L['text']
        if lid in picks and picks[lid]['text'] == text and os.path.exists(os.path.join(out, f'{lid}.wav')): continue
        cands = []
        for s in seeds:
            f = os.path.join(takes, f'{lid}_s{s}.wav')
            if os.path.exists(f) and picks.get(lid, {}).get('text') not in (None, text): os.remove(f)
            if not os.path.exists(f) and not take(tts_text(text), s, f): print(lid, s, 'FAILED'); continue
            m = measure(f, text); m['seed'] = s; m['file'] = f
            m['score'] = m['match'] - 0.25 * (not m['nums_ok']) - 0.08 * len(m['gaps']) - 0.002 * abs(m['wpm'] - 150) - (0.3 if m['wpm'] < 105 or m['wpm'] > 200 else 0)
            cands.append(m)
            if m['match'] > 0.97 and m['nums_ok'] and not m['gaps'] and 125 <= m['wpm'] <= 175: break   # хороший дубль — дальше не тратим время
        best = max(cands, key=lambda c: c['score'])
        # обработка: обрезка тишины по словам, срез низа, присутствие, де-эссер, компрессор, около −16 LUFS
        dst = os.path.join(out, f'{lid}.wav')
        st = max(0, best['lead'] - 0.06); en = best['tail'] + 0.22
        af = (f"atrim=start={st}:end={en},asetpts=PTS-STARTPTS,highpass=f=80,equalizer=f=280:t=q:w=1.2:g=-2,equalizer=f=3300:t=q:w=1.4:g=2.5,"
              f"highshelf=f=9000:g=1.5,deesser=i=0.35,acompressor=threshold=-20dB:ratio=3:attack=8:release=120:makeup=3,"
              f"loudnorm=I=-16:TP=-1.5:LRA=7,aresample=48000,afade=t=in:d=0.02,areverse,afade=t=in:d=0.06,areverse")
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', best['file'], '-af', af, '-ac', '2', '-c:a', 'pcm_s16le', dst], check=True)
        dur = float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', dst], capture_output=True, text=True).stdout)
        picks[lid] = {'text': text, 'seed': best['seed'], 'dur': round(dur, 3), **{k: best[k] for k in ('match', 'wpm', 'gaps', 'nums_ok', 'nums', 'pitch', 'heard')}, 'tried': len(cands)}
        print(f"{lid}: seed {best['seed']} {dur:.2f} s match {best['match']} wpm {best['wpm']} nums {best['nums_ok']} gaps {best['gaps']}")
        json.dump(picks, open(pp, 'w'), ensure_ascii=False, indent=1)
finally:
    curl(['-X', 'POST', f'{API}/engines/select', '-H', 'Content-Type: application/json', '-d', json.dumps({'family': 'tts', **before})])
    print('engine restored', before)
