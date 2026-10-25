"""PBR dokularini istemci icin paketler (ambientCG CC0 kaynaklarindan turetilir).
Cikti: client/public/assets/pbr_packed/
  terrain_<k>_cr.webp  : RGB renk, A pürüzlülük
  terrain_<k>_na.webp  : R,G normal.xy, B AO
  orm_<k>.jpg          : R=AO, G=pürüzlülük, B=0 (PBRMaterial metallicTexture)
Kullanim: python3 tools/pack_pbr.py
"""
from PIL import Image
import os

SRC = "client/public/assets/pbr"
OUT = "client/public/assets/pbr_packed"
SIZE = 512
os.makedirs(OUT, exist_ok=True)

def load(mat, name, mode):
    im = Image.open(f"{SRC}/{mat}/{name}.jpg").convert(mode)
    if im.size[0] != im.size[1]:  # 2:1 doku: dikeyde 2 kez döşeyip kareye tamamla (dikişsiz)
        w, h = im.size
        sq = Image.new(mode, (w, w))
        for y in range(0, w, h):
            sq.paste(im, (0, y))
        im = sq
    return im.resize((SIZE, SIZE), Image.LANCZOS)

TERRAIN = {"stone": "PavingStones150", "dirt": "Ground109", "grass": "Grass005",
           "mud": "Ground110", "rock": "Rock058", "snow": "Snow015"}
NORMALS = {"stone", "dirt", "grass", "rock"}
for k, mat in TERRAIN.items():
    c = load(mat, "color", "RGB")
    r = load(mat, "roughness", "L")
    c.putalpha(r)
    c.save(f"{OUT}/terrain_{k}_cr.webp", quality=84, method=6)
    if k in NORMALS:
        n = load(mat, "normal", "RGB")
        a = load(mat, "ao", "L")
        na = Image.merge("RGB", (n.split()[0], n.split()[1], a))
        na.save(f"{OUT}/terrain_{k}_na.webp", quality=84, method=6)

ORM = {"wall": "Bricks113A", "wall2": "Bricks106A", "roof": "RoofingTiles014A", "roofdark": "RoofingTiles013A", "plank": "Planks037A"}
for k, mat in ORM.items():
    ao = load(mat, "ao", "L")
    ro = load(mat, "roughness", "L")
    Image.merge("RGB", (ao, ro, Image.new("L", (SIZE, SIZE), 0))).save(f"{OUT}/orm_{k}.jpg", quality=86)
    load(mat, "color", "RGB").save(f"{OUT}/{k}_color.jpg", quality=86)
    load(mat, "normal", "RGB").save(f"{OUT}/{k}_normal.jpg", quality=88)
print("ok")
