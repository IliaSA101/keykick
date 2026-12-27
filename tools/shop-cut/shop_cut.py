"""Лавка (067 Т12): вырезки вещей для карточек из кадров макета → public/art/shop/<id>.webp.

Запуск: python3 tools/shop-cut/shop_cut.py
Рамки и источники — tools/shop-cut/shop-cut.json. Новых картинок не рисует: только режет готовые кадры макета
(docs/mockups/map-yard/img) и ужимает бутсы из docs/mockups/collection/img/kit.
"""
import json
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
only = set(sys.argv[1:])
cfg = json.loads((ROOT / 'tools/shop-cut/shop-cut.json').read_text(encoding='utf8'))
src_dir = ROOT / 'docs/mockups/map-yard/img'
out_dir = ROOT / 'public/art/shop'
out_dir.mkdir(parents=True, exist_ok=True)
awards_dir = ROOT / 'public/art/awards'
awards_dir.mkdir(parents=True, exist_ok=True)
fw, fh = cfg['frame']
sq_w = cfg.get('squareWidth', 520)


def widen(rect, asp):
    """Рамка вещи, расширенная вокруг центра до соотношения asp и не выходящая за кадр (как в макете)."""
    x0, y0, x1, y1 = rect
    w, h = x1 - x0, y1 - y0
    if w / h < asp:
        nw = h * asp
        x0 -= (nw - w) / 2
        w = nw
    else:
        nh = w / asp
        y0 -= (nh - h) / 2
        h = nh
    x0 = min(max(0, x0), fw - w)
    y0 = min(max(0, y0), fh - h)
    return round(x0), round(y0), round(x0 + w), round(y0 + h)


def save_crop(im, box, out_path, w, h=None, quality=84):
    """Вырезка из кадра (с пересчётом под ширину источника) и сохранение в webp."""
    k = im.width / fw
    crop = im.crop(tuple(round(v * k) for v in box))
    th = h if h is not None else round(w / (box[2] - box[0]) * (box[3] - box[1]))
    crop = crop.resize((w, th), Image.LANCZOS)
    crop.save(out_path, quality=quality, method=6)
    return crop.size


for item, c in cfg['cut'].items():
    if only and item not in only:
        continue
    im = Image.open(src_dir / f"{c['src']}.webp").convert('RGB')
    box = tuple(c['rect']) if c.get('whole') else widen(c['rect'], cfg['aspect'])  # whole — кадр целиком, без выравнивания
    sz = save_crop(im, box, out_dir / f'{item}.webp', c.get('width', cfg['width']))
    # Квадратное превью 520×520 для инспектора витрины 1:1 (073, Момент 3).
    sq_box = ((fw - fh) // 2, 0, (fw + fh) // 2, fh) if c.get('whole') else widen(c['rect'], 1.0)
    sq_sz = save_crop(im, sq_box, out_dir / f'{item}-sq.webp', sq_w, sq_w, quality=82)
    print(item, box, sz, 'sq:', sq_box, sq_sz)

for item, c in cfg.get('awards', {}).items():
    if only and item not in only:
        continue
    im = Image.open(src_dir / f"{c['src']}.webp").convert('RGB')
    box = widen(c['rect'], cfg['aspect'])
    sq_box = widen(c['rect'], 1.0)
    sz = save_crop(im, box, awards_dir / f'{item}.webp', cfg['width'], quality=c.get('quality', 84))
    sq_sz = save_crop(im, sq_box, awards_dir / f'{item}-sq.webp', sq_w, sq_w, quality=82)
    print('award', item, box, sz, 'sq:', sq_box, sq_sz)

for item, name in cfg['boots'].items():
    if only and item not in only:
        continue
    im = Image.open(ROOT / f'docs/mockups/collection/img/kit/{name}.png').convert('RGBA')
    im = im.resize((330, round(330 * im.height / im.width)), Image.LANCZOS)
    im.save(out_dir / f'{item}.webp', quality=88, method=6)
    print(item, im.size)
