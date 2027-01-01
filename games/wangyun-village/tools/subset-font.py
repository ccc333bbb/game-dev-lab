"""Build the Traditional Chinese subset from Noto Serif CJK TC 2.003. Requires fonttools[woff]."""
from pathlib import Path
from sys import argv
from fontTools import subset
from fontTools.ttLib import TTCollection

root = Path(__file__).resolve().parents[1]
collection = TTCollection(argv[1] if len(argv) > 1 else '/usr/share/fonts/opentype/noto/NotoSerifCJK-Regular.ttc', lazy=True)
font = next(f for f in collection.fonts if f['name'].getDebugName(1) == 'Noto Serif CJK TC')
paths = [root / 'index.html', *root.glob('src/**/*.ts'), *root.glob('src/ui/*.css'), *root.glob('data/**/*.yaml')]
chars = set(''.join(p.read_text(encoding='utf-8') for p in paths))
cmap = font.getBestCmap()
missing = sorted(c for c in chars if '\u3400' <= c <= '\u9fff' and ord(c) not in cmap)
if missing:
    raise ValueError(f'缺字 {missing}')
options = subset.Options()
options.name_IDs = ['*']
options.hinting = False
options.recalc_timestamp = False
s = subset.Subsetter(options)
s.populate(text=''.join(sorted(chars)))
s.subset(font)
names = {1:'Wangyun Song', 3:'Wangyun Song Regular 2.003', 4:'Wangyun Song Regular', 6:'WangyunSong-Regular', 16:'Wangyun Song'}
for n in font['name'].names:
    if n.nameID in names:
        n.string = names[n.nameID].encode(n.getEncoding())
cff = font['CFF '].cff
cff.fontNames[0] = names[6]
cff.topDictIndex[0].FullName = names[4]
cff.topDictIndex[0].FamilyName = names[1]
font.flavor = 'woff2'
out = root / 'public/assets/font/wangyun.woff2'
font.save(out)
print(len(font.getBestCmap()), 'code points,', out.stat().st_size, 'bytes')
