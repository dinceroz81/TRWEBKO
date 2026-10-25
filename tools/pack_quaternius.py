"""Kaynak kodda geçen Quaternius parcalarini (CC0) web icin kucultur.
Cikti: client/public/models/qweb/<grup>/<Parca>.gltf (+ .bin kopyasi) ve paylasilan WebP dokular (<=1024 px).
Parca adlari client/src/world/*.ts icinde duz string olarak taranir (index.json'daki adlarla eslesenler).
Kullanim: python3 tools/pack_quaternius.py
"""
import json, glob, os, re, shutil
from PIL import Image

ROOT = "client/public/models/quaternius"
OUT = "client/public/models/qweb"
MAXTEX = 1024
index = json.load(open(f"{ROOT}/index.json", encoding="utf-8-sig"))
names = {n: g for g, l in index.items() for n in l}
src = "\n".join(open(f, encoding="utf-8").read() for f in glob.glob("client/src/world/*.ts"))
used = sorted({m for m in re.findall(r'"([A-Za-z0-9_]+)"', src) if m in names})
print(len(used), "parca")

done = {}
def conv(group, uri):
    key = (group, uri)
    if key in done: return done[key]
    p = f"{ROOT}/{group}/{uri}"
    im = Image.open(p)
    if max(im.size) > MAXTEX:
        r = MAXTEX / max(im.size)
        im = im.resize((int(im.size[0]*r), int(im.size[1]*r)), Image.LANCZOS)
    new = os.path.splitext(uri)[0] + ".webp"
    os.makedirs(f"{OUT}/{group}", exist_ok=True)
    if im.mode not in ("RGB", "RGBA"): im = im.convert("RGBA" if "A" in im.getbands() else "RGB")
    # normal/ORM/roughness dokularda renk kalitesi onemli: yuksek kalite
    im.save(f"{OUT}/{group}/{new}", quality=88, method=4)
    done[key] = new
    return new

for n in used:
    g = names[n]
    os.makedirs(f"{OUT}/{g}", exist_ok=True)
    d = json.load(open(f"{ROOT}/{g}/{n}.gltf", encoding="utf-8-sig"))
    for im in d.get("images", []):
        im["uri"] = conv(g, im["uri"])
        im.pop("mimeType", None)
    for b in d.get("buffers", []):
        shutil.copy(f"{ROOT}/{g}/{b['uri']}", f"{OUT}/{g}/{b['uri']}")
    json.dump(d, open(f"{OUT}/{g}/{n}.gltf", "w"), separators=(",", ":"))
print("dokular:", len(done))
