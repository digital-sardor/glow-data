# Уменьшенные учебные лица для книги: аватар 96×96 и пара «до/после» 240×320 на каждого клиента.
# Лица вымышленные (docs/demo-data/photos/README.md). Клиент N получает face-NN, как в загрузчике демо-кабинета.
# Запуск: python3 docs/brand/src/make-faces.py
import os, json
from PIL import Image
here = os.path.dirname(os.path.abspath(__file__))
src = os.path.join(here, '../../demo-data/photos')
out = os.path.join(here, 'assets/faces')
os.makedirs(out, exist_ok=True)
clients = json.load(open(os.path.join(here, '../../demo-data/demo-cabinet.json')))['clients']
count = len([f for f in os.listdir(src) if f.endswith('-before.webp')])
for i, c in enumerate(clients):
    n = f'{i % count + 1:02d}'
    for kind in ('before', 'after'):
        im = Image.open(os.path.join(src, f'face-{n}-{kind}.webp')).convert('RGB')
        im.resize((240, 320), Image.LANCZOS).save(os.path.join(out, f'{c["id"]}-{kind}.webp'), 'WEBP', quality=62, method=6)
        if kind == 'after':
            w, h = im.size  # 576×768: квадрат по лицу — верхняя часть кадра
            s = int(w * 0.72); x = (w - s) // 2; y = int(h * 0.12)
            im.crop((x, y, x + s, y + s)).resize((96, 96), Image.LANCZOS).save(os.path.join(out, f'{c["id"]}-ava.webp'), 'WEBP', quality=70, method=6)
print(len(clients), 'клиентов, лиц в наборе', count)
