"""Render installer artwork using foOom's existing app icon and exact name."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

root = Path(__file__).resolve().parents[1]
out = root / 'apps/desktop/tauri-shell/src-tauri/installer'
font = root / 'apps/desktop/ui-react/public/fonts/Roboto.ttf'
logo = Image.open(root / 'apps/desktop/ui-react/public/app-icon.png').convert('RGBA')
logo_tile = logo.resize((72, 72), Image.Resampling.LANCZOS)
def face(size):
    return ImageFont.truetype(str(font), size)

sidebar = Image.new('RGB', (328, 628), '#0f0f0f')
d = ImageDraw.Draw(sidebar)
sidebar.paste(logo_tile, (40, 44), logo_tile)
d.text((40, 140), 'foOom', font=face(60), fill='#f7f7f7')
d.text((42, 222), 'SETUP FOR WINDOWS', font=face(18), fill='#9e9e9e')
d.line((42, 264, 286, 264), fill='#333333', width=2)
for n, y, title, note in [(1, 308, 'Location', 'Choose your folder.'), (2, 402, 'Install', 'Set up local tools.'), (3, 496, 'Ready', 'Open your studio.')]:
    d.ellipse((40, y, 84, y+44), fill='#282828', outline='#575757', width=2)
    d.text((55, y+8), str(n), font=face(23), fill='#f0f0f0')
    d.text((102, y-3), title, font=face(31), fill='#f7f7f7')
    d.text((102, y+39), note, font=face(18), fill='#9e9e9e')
sidebar.save(out / 'sidebar.bmp')

header = Image.new('RGB', (300, 114), '#0f0f0f')
d = ImageDraw.Draw(header)
header.paste(logo_tile, (18, 21), logo_tile)
d.text((108, 28), 'foOom', font=face(42), fill='#f7f7f7')
header.save(out / 'header.bmp')
print('Generated header.bmp and sidebar.bmp')
