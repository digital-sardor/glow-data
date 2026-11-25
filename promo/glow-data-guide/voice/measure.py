# Замеры дублей: распознавание (Whisper large-v3-turbo), совпадение текста, темп, паузы, высота голоса, громкость.
# python3 measure.py "<текст>" file1.wav file2.wav ...  → JSON-строки
import sys, json, re, difflib, subprocess, numpy as np, mlx_whisper
from scipy.io import wavfile
from scipy.signal import resample_poly
def norm(s):
    s = s.lower().replace('ё', 'е')
    s = re.sub(r'\d+', ' ', s)
    for w in ['один','миллион','двести','тысяч','сум','сумм']: s = s.replace(w, ' ')
    return ' '.join(re.findall(r'[а-яa-z]+', s))
def load(f):
    sr, x = wavfile.read(f); x = x.astype(np.float32)
    if x.ndim > 1: x = x.mean(1)
    x /= (np.abs(x).max() or 1)
    if sr != 16000: x = resample_poly(x, 16000, sr); sr = 16000
    return sr, x
def pitch(x, sr):
    fr, hop = int(0.04*sr), int(0.01*sr); out = []
    for i in range(0, len(x)-fr, hop):
        w = x[i:i+fr]
        if np.sqrt((w**2).mean()) < 0.03: continue
        w = w - w.mean(); ac = np.correlate(w, w, 'full')[fr-1:]
        lo, hi = int(sr/400), int(sr/70); k = lo + np.argmax(ac[lo:hi])
        if ac[k] > 0.45*ac[0]: out.append(sr/k)
    return float(np.median(out)) if out else 0, float(np.std(12*np.log2(np.array(out)/np.median(out)))) if out else 0
def lufs(f):
    r = subprocess.run(['ffmpeg','-hide_banner','-i',f,'-af','ebur128','-f','null','-'],capture_output=True,text=True).stderr
    m = re.findall(r'I:\s+(-?[\d.]+) LUFS', r); return float(m[-1]) if m else None
text = sys.argv[1]
for f in sys.argv[2:]:
    r = mlx_whisper.transcribe(f, path_or_hf_repo='mlx-community/whisper-large-v3-turbo', language='ru', word_timestamps=True)
    words = [w for s in r['segments'] for w in s['words']]
    hyp = r['text'].strip()
    match = difflib.SequenceMatcher(None, norm(text), norm(hyp)).ratio()
    gaps = [round(b['start']-a['end'],2) for a,b in zip(words, words[1:]) if b['start']-a['end'] > 0.7]
    sr, x = load(f); dur = len(x)/sr
    speech = words[-1]['end'] - words[0]['start'] if words else 0
    nw = len(text.split())
    p, pj = pitch(x, sr)
    nums = all(n in hyp.replace(' ', '') for n in ['1миллион200тысяч']) or 'миллион двести' in hyp
    print(json.dumps({'file': f, 'dur': round(dur,2), 'speech': round(speech,2), 'wpm': round(nw/speech*60) if speech else 0, 'long_pauses': gaps, 'match': round(match,3), 'numbers_ok': nums, 'pitch_hz': round(p), 'pitch_spread_st': round(pj,2), 'lufs': lufs(f), 'heard': hyp}, ensure_ascii=False))
