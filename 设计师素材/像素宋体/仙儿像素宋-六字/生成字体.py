from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen

out = Path(__file__).resolve().parent
source = out / '来源-NotoSerifSC-六字子集.ttf'
chars = '仙儿冬至悬案'
grid, px, factor = 48, 20, 4
f = ImageFont.truetype(str(source), 44 * factor)
glyphs, metrics, cmap, images = {}, {}, {}, {}
pen = TTGlyphPen(None)
glyphs['.notdef'] = pen.glyph(); metrics['.notdef'] = (grid * px, 0)
for ch in chars:
    big = Image.new('L', (grid * factor, grid * factor), 0)
    ImageDraw.Draw(big).text((2 * factor, 40 * factor), ch, font=f, fill=255, anchor='ls')
    small = big.resize((grid, grid), Image.Resampling.LANCZOS).point(lambda v: 255 if v >= 96 else 0)
    images[ch] = small
    name = f'uni{ord(ch):04X}'
    pen = TTGlyphPen(None)
    # Combine adjacent pixels into horizontal runs to reduce outline size.
    for y in range(grid):
        x = 0
        while x < grid:
            if not small.getpixel((x, y)):
                x += 1; continue
            start = x
            while x < grid and small.getpixel((x, y)): x += 1
            left, right = start * px, x * px
            top, bottom = (40 - y) * px, (39 - y) * px
            pen.moveTo((left, bottom)); pen.lineTo((left, top)); pen.lineTo((right, top)); pen.lineTo((right, bottom)); pen.closePath()
    glyphs[name] = pen.glyph(); metrics[name] = (grid * px, 0); cmap[ord(ch)] = name
fb = FontBuilder(grid * px, isTTF=True)
fb.setupGlyphOrder(['.notdef'] + [cmap[ord(ch)] for ch in chars])
fb.setupCharacterMap(cmap); fb.setupGlyf(glyphs); fb.setupHorizontalMetrics(metrics)
fb.setupHorizontalHeader(ascent=800, descent=-160)
fb.setupNameTable({'familyName': 'Xianer Pixel Song 48', 'styleName': 'Regular', 'uniqueFontIdentifier': 'XianerPixelSong48-Regular-1.0', 'fullName': 'Xianer Pixel Song 48 Regular', 'psName': 'XianerPixelSong48-Regular', 'version': 'Version 1.000', 'copyright': '(c) 2017-2024 Adobe (http://www.adobe.com/). Derived from Noto Serif SC; SIL Open Font License 1.1.', 'licenseDescription': 'SIL Open Font License 1.1', 'licenseInfoURL': 'https://openfontlicense.org/open-font-license-official-text/'})
fb.setupOS2(sTypoAscender=800, sTypoDescender=-160, usWinAscent=800, usWinDescent=160)
fb.setupPost(); fb.setupMaxp(); fb.save(out / 'XianerPixelSong48-Regular.ttf')
for ch, mask in images.items():
    rgba = Image.new('RGBA', (grid, grid), (0, 0, 0, 0)); rgba.paste((255,255,255,255), mask=mask)
    rgba.resize((grid*8,grid*8), Image.Resampling.NEAREST).save(out / f'{ch}.png')
preview = Image.new('RGB', (grid*len(chars)*5+120, 340), '#120808')
for i,ch in enumerate(chars):
    tile=images[ch].resize((grid*5,grid*5),Image.Resampling.NEAREST)
    preview.paste('#ff6152',(60+i*grid*5,50),tile)
preview.save(out / '六字预览.png')
