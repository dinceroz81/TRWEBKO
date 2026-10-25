import { Color3, Matrix, Quaternion, Scene, Vector3 } from "@babylonjs/core";
import { Placement, Template } from "./models";
import { QItem, QTint, composeTemplate, fp, mv } from "./quaternius";

/** Quaternius parçalarıyla kurulan modüler ev/tezgâh şablonları (çatı renkleri sanat yönüne göre). */

const FLOOR_H = 3.0;

/** Şablon dizeleriyle seçilen parçalar (paketleme betiği bu listeyi tarar). */
export const TOWN_PART_NAMES = [
  "Wall_Plaster_Straight", "Wall_Plaster_Door_Round", "Wall_Plaster_Window_Wide_Round", "Wall_Plaster_Window_Thin_Round",
  "Wall_UnevenBrick_Straight", "Wall_UnevenBrick_Door_Round", "Wall_UnevenBrick_Window_Wide_Round", "Wall_UnevenBrick_Window_Thin_Round",
  "Roof_Front_Brick4", "Roof_Front_Brick6", "Roof_Front_Brick8",
  "Roof_RoundTiles_4x6", "Roof_RoundTiles_4x8", "Roof_RoundTiles_6x6", "Roof_RoundTiles_6x8", "Roof_RoundTiles_6x10",
  "Roof_RoundTiles_8x6", "Roof_RoundTiles_8x8", "Roof_RoundTiles_8x10", "Roof_RoundTiles_8x12", "Roof_RoundTiles_4x4",
];

export const ROOF_TINTS: Array<{ id: string; tint: QTint }> = [
  { id: "red", tint: [[/RoundTiles/i, new Color3(1.05, 0.8, 0.72)]] },
  { id: "purple", tint: [[/RoundTiles/i, new Color3(0.6, 0.75, 3.2)]] },
  { id: "teal", tint: [[/RoundTiles/i, new Color3(0.1, 1.6, 3.4)]] },
];

export const BANNER_TINTS: QTint[] = [
  [[/Banner/i, new Color3(1.3, 0.5, 0.45)]],
  [[/Banner/i, new Color3(0.7, 0.55, 1.5)]],
  [[/Banner/i, new Color3(0.4, 1.3, 1.4)]],
];

function wallParts(brick: boolean) {
  const p = brick ? "Wall_UnevenBrick" : "Wall_Plaster";
  return {
    straight: mv(`${p}_Straight`),
    door: mv(`${p}_Door_Round`),
    wide: mv(`${p}_Window_Wide_Round`),
    thin: mv(`${p}_Window_Thin_Round`),
  };
}

/** W: genişlik modülü (2 m), L: derinlik modülü, çatı sırtı z boyunca. Kat yüksekliği 3 m. Merkez (0,0), zemin y=0. */
export function houseItems(W: 2 | 3 | 4, L: number, floors: number, brickBase: boolean): QItem[] {
  const items: QItem[] = [];
  const sides: Array<{ n: number; half: number; rot: number; at: (o: number) => [number, number] }> = [
    { n: W, half: L, rot: 0, at: (o) => [o, L] },
    { n: W, half: L, rot: Math.PI, at: (o) => [o, -L] },
    { n: L, half: W, rot: Math.PI / 2, at: (o) => [W, o] },
    { n: L, half: W, rot: -Math.PI / 2, at: (o) => [-W, o] },
  ];
  for (let f = 0; f < floors; f++) {
    const y = f * FLOOR_H;
    const parts = wallParts(f === 0 && brickBase);
    sides.forEach((s, si) => {
      for (let i = 0; i < s.n; i++) {
        const off = (i - (s.n - 1) / 2) * 2;
        const [x, z] = s.at(off);
        let part = parts.straight;
        let insert: QItem | null = null;
        if (f === 0 && si === 0 && i === Math.floor(s.n / 2)) {
          part = parts.door;
          // kapı kanadı menteşe noktasından başlar: açıklığın (-0.6..0.7) soluna oturt
          const c = Math.cos(s.rot);
          const sn = Math.sin(s.rot);
          insert = { part: mv("Door_2_Round"), x: x - 0.55 * c, y, z: z + 0.55 * sn, rotY: s.rot };
        } else if ((i + si + f) % 2 === 0) {
          part = parts.wide;
          insert = { part: (i + f) % 3 === 0 ? mv("WindowShutters_Wide_Round_Open") : mv("Window_Wide_Round1"), x, y, z, rotY: s.rot };
        } else if ((i + si) % 3 === 1) {
          part = parts.thin;
          insert = { part: mv("Window_Thin_Round1"), x, y, z, rotY: s.rot };
        }
        items.push({ part, x, y, z, rotY: s.rot });
        if (insert) items.push(insert);
      }
    });
    for (const [cx, cz] of [[W, L], [-W, L], [W, -L], [-W, -L]]) items.push({ part: mv("Corner_Exterior_Wood"), x: cx, y, z: cz });
  }
  const top = floors * FLOOR_H;
  items.push({ part: mv(`Roof_Front_Brick${2 * W}`), x: 0, y: top, z: L, rotY: 0 });
  items.push({ part: mv(`Roof_Front_Brick${2 * W}`), x: 0, y: top, z: -L, rotY: Math.PI });
  items.push({ part: mv(`Roof_RoundTiles_${2 * W}x${2 * L}`), x: 0, y: top, z: 0 });
  items.push({ part: mv("Prop_Chimney"), x: W * 0.55, y: top + 0.4, z: -L * 0.3 });
  // avlu detayları
  items.push({ part: fp("Barrel"), x: -W + 0.2, z: L + 1.2, s: 1 });
  items.push({ part: fp("Crate_Wooden"), x: W - 0.6, z: L + 1.1, rotY: 0.4 });
  return items;
}

const cache = new Map<string, Promise<Template | null>>();
function memo(key: string, make: () => Promise<Template | null>): Promise<Template | null> {
  let p = cache.get(key);
  if (!p) cache.set(key, (p = make()));
  return p;
}

/** Ev şablonu: W (genişlik modülü), L (derinlik modülü), çatı rengi ve zemin kat türü. */
export function getHouseTemplate(scene: Scene, W: 2 | 3 | 4, L: number, tint: number, brickBase: boolean): Promise<Template | null> {
  const t = ROOF_TINTS[tint % ROOF_TINTS.length];
  return memo(`house_${W}_${L}_${t.id}_${brickBase ? "b" : "p"}`, () =>
    composeTemplate(scene, `house_${W}_${L}_${t.id}`, houseItems(W, L, 2, brickBase), t.tint)
  );
}

/** Pazar tezgâhı (araba tezgâh + mallar), bayrak rengi 3 çeşit. */
export function getStallTemplate(scene: Scene, variant: number): Promise<Template | null> {
  const v = ((variant % 3) + 3) % 3;
  return memo(`stall_${v}`, () =>
    composeTemplate(
      scene,
      `stall_${v}`,
      [
        { part: fp("Stall_Cart_Empty"), x: 0, z: 0 },
        { part: fp("Crate_Wooden"), x: -2.4, z: 0.2, rotY: 0.3 },
        { part: fp("Barrel"), x: 2.3, z: -0.1 },
        { part: fp("Bag"), x: 0.8, z: -0.9, rotY: 1.1 },
        { part: fp("Potion_1"), x: -0.5, y: 0.82, z: 0.1 },
        { part: fp("Chest_Wood"), x: 1.1, z: 1.1, rotY: -0.5 },
      ],
      BANNER_TINTS[v]
    )
  );
}

/** Demirci / han önü detayları (anvil, tezgâh, silah standı, fıçı, bank). Merkez bina ayak izinin ön yüzü (+z). */
export function getDressTemplate(scene: Scene, kind: "SMITH" | "INN" | "PLAZA" | "TEMPLE"): Promise<Template | null> {
  return memo(`dress_${kind}`, () => {
    let items: QItem[] = [];
    if (kind === "SMITH") {
      items = [
        { part: fp("Anvil"), x: -3, z: 0 },
        { part: fp("Workbench"), x: 1.5, z: 0.4, rotY: 0.2 },
        { part: fp("WeaponStand"), x: 4.2, z: -0.4, rotY: -0.3 },
        { part: fp("Barrel"), x: -5.2, z: 0.6 },
        { part: fp("Crate_Metal"), x: -6.3, z: -0.4, rotY: 0.5 },
        { part: fp("Dummy"), x: 7.6, z: 0.4, rotY: 0.6 },
      ];
    } else if (kind === "INN") {
      items = [
        { part: fp("Barrel"), x: -4, z: 0 },
        { part: fp("Barrel"), x: -5.2, z: 0.4 },
        { part: fp("Table_Large"), x: 0, z: 0.5 },
        { part: fp("Bench"), x: 0, z: 2.0 },
        { part: fp("Bench"), x: 0, z: -1.0, rotY: Math.PI },
        { part: fp("Stool"), x: 3.2, z: 0.2 },
        { part: fp("Mug"), x: -0.8, y: 0.81, z: 0.5 },
        { part: fp("Chest_Wood"), x: 5, z: 0.1, rotY: -0.3 },
      ];
    } else if (kind === "TEMPLE") {
      items = [
        { part: fp("Bench"), x: -4, z: 0 },
        { part: fp("Bench"), x: 4, z: 0 },
        { part: fp("Chalice"), x: 0, z: 0.3 },
        { part: fp("CandleStick_Stand"), x: -8, z: 0 },
        { part: fp("CandleStick_Stand"), x: 8, z: 0 },
      ];
    } else {
      items = [
        { part: fp("Bench"), x: 0, z: 0 },
        { part: fp("Barrel"), x: 2.4, z: 0.3 },
        { part: fp("Crate_Wooden"), x: -2.5, z: 0.2, rotY: 0.4 },
      ];
    }
    return composeTemplate(scene, `dress_${kind}`, items);
  });
}

/** Şablonun YEREL orijini taban noktasına (base) denk gelecek yerleşim; boyut: tekdüze ölçek s. */
export function anchored(tpl: Template, base: { x: number; y: number; z: number; rotY: number }, s: number): Placement {
  const cx = (tpl.min.x + tpl.max.x) / 2;
  const cz = (tpl.min.z + tpl.max.z) / 2;
  const off = new Vector3(s * cx, s * tpl.min.y, s * cz);
  const r = Matrix.Compose(Vector3.One(), Quaternion.RotationAxis(Vector3.Up(), base.rotY), Vector3.Zero());
  const o = Vector3.TransformCoordinates(off, r);
  return {
    x: base.x + o.x,
    y: base.y + o.y,
    z: base.z + o.z,
    rotY: base.rotY,
    w: s * (tpl.max.x - tpl.min.x),
    h: s * (tpl.max.y - tpl.min.y),
    d: s * (tpl.max.z - tpl.min.z),
  };
}

/** Yerel ofsetli (bina içi koordinat) taban noktasını dünyaya çevirir. */
export function localToWorld(base: { x: number; z: number; rotY: number }, lx: number, lz: number): { x: number; z: number } {
  const c = Math.cos(base.rotY);
  const s = Math.sin(base.rotY);
  return { x: base.x + lx * c + lz * s, z: base.z - lx * s + lz * c };
}
