"""Rebuild the OFL Japanese webfont. Pass a local copy of the unmodified
NotoSansJP[wght].ttf from https://github.com/google/fonts/tree/main/ofl/notosansjp
Requires Python 3, fonttools 4.69.1 and brotli 1.2.1. No network at build time.
"""
import hashlib
from pathlib import Path
import sys

from fontTools import subset
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'src/ui/tamagawa-jp.woff2'
REFERENCE = 'c2f3b4d463500a2ddcd3849cded1fceeb9fd6d1c32e6cbecd568453ba50fc68f'


def characters():
    chars = set(range(32, 127))
    for file in (ROOT / 'index.html', *(ROOT / 'src').rglob('*.ts'), *(ROOT / 'src/ui').glob('*.css')):
        chars.update(ord(c) for c in file.read_text(encoding='utf8') if ord(c) > 127)
    # Regex range boundary in garage.ts, never a rendered character.
    chars.discard(ord('龯'))
    return chars


def build(path):
    if hashlib.sha256(path.read_bytes()).hexdigest() != REFERENCE:
        raise ValueError('Unexpected source file. Check the font version and license first.')
    font = TTFont(path, recalcTimestamp=False)
    options = subset.Options()
    options.name_IDs = ['*']
    options.name_languages = ['*']
    options.layout_features = ['kern', 'locl', 'ccmp', 'liga']
    worker = subset.Subsetter(options)
    worker.populate(unicodes=characters())
    worker.subset(font)
    names = {1: 'Tamagawa UI JP', 3: '2.004;TamagawaUIJP', 4: 'Tamagawa UI JP',
             6: 'TamagawaUIJP', 16: 'Tamagawa UI JP', 25: 'TamagawaUIJP'}
    for rec in font['name'].names:
        if rec.nameID in names:
            rec.string = names[rec.nameID].encode(rec.getEncoding())
    font.flavor = 'woff2'
    font.save(OUT)


if __name__ == '__main__':
    if sys.argv[1:] != ['--check']:
        build(Path(sys.argv[1]))
    built = TTFont(OUT)
    missing = characters().difference(built.getBestCmap())
    if missing:
        raise SystemExit('Missing glyphs: ' + ''.join(chr(c) for c in sorted(missing)))
    print(f'{len(built.getBestCmap())} glyphs, {OUT.stat().st_size:,} bytes')
