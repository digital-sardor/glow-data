"""Листы для проверки.

python3 tools/sheets.py storyboard <dir16x9> <dir9x16> <out.jpg> [подписи через |]
    — пары ключевых кадров 16:9 и 9:16 рядом, по 3 пары в ряд.
python3 tools/sheets.py frames <video.mp4> <out-prefix> [шаг_с=1]
    — кадры раз в шаг секунд с отметкой времени, по 20 на лист.
"""
import glob
import math
import os
import subprocess
import sys
import tempfile

from PIL import Image, ImageDraw, ImageFont

FONT = "/System/Library/Fonts/Supplemental/Arial Bold.ttf"


def font(size):
    try:
        return ImageFont.truetype(FONT, size)
    except OSError:
        return ImageFont.load_default()


def label(draw, x, y, text, size=22):
    f = font(size)
    w = draw.textlength(text, font=f)
    draw.rectangle([x, y, x + w + 16, y + size + 12], fill=(200, 20, 40))
    draw.text((x + 8, y + 5), text, fill="white", font=f)


def storyboard(dh, dv, out, names):
    fh = sorted(glob.glob(os.path.join(dh, "frame-*.png")))
    fv = sorted(glob.glob(os.path.join(dv, "frame-*.png")))
    n = min(len(fh), len(fv), len(names) if names else 999)
    H = 300
    wh, wv = int(H * 16 / 9), int(H * 9 / 16)
    cell_w, cell_h = wh + wv + 30, H + 50
    cols = 3
    rows = math.ceil(n / cols)
    sheet = Image.new("RGB", (cols * cell_w + 20, rows * cell_h + 20), (34, 36, 40))
    d = ImageDraw.Draw(sheet)
    for i in range(n):
        x = 10 + (i % cols) * cell_w
        y = 10 + (i // cols) * cell_h
        sheet.paste(Image.open(fh[i]).convert("RGB").resize((wh, H)), (x, y + 40))
        sheet.paste(Image.open(fv[i]).convert("RGB").resize((wv, H)), (x + wh + 10, y + 40))
        d.text((x, y + 6), names[i] if names else str(i + 1), fill="white", font=font(26))
    sheet.save(out, quality=88)
    print(out, sheet.size)


def frames(video, prefix, step):
    probe = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", video],
                           capture_output=True, text=True, check=True)
    dur = float(probe.stdout.strip())
    wh = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height",
                         "-of", "csv=p=0", video], capture_output=True, text=True, check=True).stdout.strip().split(",")
    vert = int(wh[1]) > int(wh[0])
    tmp = tempfile.mkdtemp()
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", video, "-vf", f"fps=1/{step},scale=-2:{640 if vert else 360}",
                    os.path.join(tmp, "%04d.jpg")], check=True)
    files = sorted(glob.glob(os.path.join(tmp, "*.jpg")))
    per = 20 if not vert else 14
    for s in range(0, len(files), per):
        chunk = files[s:s + per]
        ims = [Image.open(f).convert("RGB") for f in chunk]
        w, h = ims[0].size
        cols = 5 if w > h else 7
        rows = math.ceil(len(ims) / cols)
        sheet = Image.new("RGB", (cols * (w + 8) + 8, rows * (h + 8) + 8), (34, 36, 40))
        d = ImageDraw.Draw(sheet)
        for i, im in enumerate(ims):
            x, y = 8 + (i % cols) * (w + 8), 8 + (i // cols) * (h + 8)
            sheet.paste(im, (x, y))
            t = (s + i) * step + step / 2
            label(d, x, y, f"{t:.1f}s", 18)
        out = f"{prefix}-{s // per + 1}.jpg"
        sheet.save(out, quality=86)
        print(out, sheet.size)
    print(f"длительность {dur:.2f} с, кадров {len(files)}")


if __name__ == "__main__":
    if sys.argv[1] == "storyboard":
        storyboard(sys.argv[2], sys.argv[3], sys.argv[4], sys.argv[5].split("|") if len(sys.argv) > 5 else None)
    else:
        frames(sys.argv[2], sys.argv[3], float(sys.argv[4]) if len(sys.argv) > 4 else 1.0)
