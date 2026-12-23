# Puts the icon set into the design: the sprite in the page markup, the sources in the script (for the Assets page).
import json, re, sys
sys.path.insert(0, __file__.rsplit('/', 1)[0])
from icons import ICONS, symbol_sprite
p = __file__.rsplit('/', 2)[0] + '/design/Main.dc.html'
d = open(p).read()
sprite = '<!--ICONS-->' + symbol_sprite() + '<!--/ICONS-->'
if '<!--ICONS-->' in d: d = re.sub(r'<!--ICONS-->.*?<!--/ICONS-->', lambda m: sprite, d, flags=re.S)
else: d = d.replace('</helmet>', '</helmet>\n' + sprite, 1)
js = '/*ICONS*/' + json.dumps({k: [v[0], v[1], v[2]] for k, v in ICONS.items()}, ensure_ascii=False) + '/*/ICONS*/'
if '/*ICONS*/' in d: d = re.sub(r'/\*ICONS\*/.*?/\*/ICONS\*/', lambda m: js, d, flags=re.S)
else: d = d.replace('    // ---------- Manage → Assets ----------', '    // ---------- Manage → Assets ----------\n    const ICON_SET = ' + js + ';', 1)
open(p, 'w').write(d)
print('icons:', len(ICONS))
