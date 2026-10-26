import type { LayoutBuilding } from "./worldLayout";
import type { MonsterSpawn } from "./monsters";
import { MAP_EDITS } from "./mapEditsData";

/**
 * Admin harita düzenleyicisinin (client/src/admin) ürettiği düzenlemeler. Temel `LAYOUT_BUILDINGS` ve
 * `MONSTER_SPAWNS` listelerinin üstüne uygulanır; hem sunucu (çarpışma, doğma) hem istemci (çizim) aynı veriyi okur.
 * Veri `mapEditsData.ts` içindedir ve yalnızca `tools/admin_server.mjs` tarafından yazılır.
 */
export interface MapEdits {
  removedBuildings: string[];
  movedBuildings: Record<string, { x: number; z: number; rotY: number }>;
  addedBuildings: LayoutBuilding[];
  /** Temel MONSTER_SPAWNS dizisindeki sıra numaraları */
  removedSpawns: number[];
  movedSpawns: Record<string, { x: number; z: number; count: number }>;
  addedSpawns: MonsterSpawn[];
  /** Yalnızca görsel: bu dairenin içindeki prop/ağaç/kaya örnekleri çizilmez (çarpışmayı etkilemez). */
  hiddenAreas: Array<{ x: number; z: number; r: number }>;
}

export const EMPTY_MAP_EDITS: MapEdits = {
  removedBuildings: [],
  movedBuildings: {},
  addedBuildings: [],
  removedSpawns: [],
  movedSpawns: {},
  addedSpawns: [],
  hiddenAreas: [],
};

export function applyBuildingEdits(base: readonly LayoutBuilding[], e: MapEdits): LayoutBuilding[] {
  const removed = new Set(e.removedBuildings);
  const out: LayoutBuilding[] = [];
  for (const b of base) {
    if (removed.has(b.id)) continue;
    const mv = e.movedBuildings[b.id];
    out.push(mv ? { ...b, x: mv.x, z: mv.z, rotY: mv.rotY } : b);
  }
  return [...out, ...e.addedBuildings];
}

export function applySpawnEdits(base: readonly MonsterSpawn[], e: MapEdits): MonsterSpawn[] {
  const removed = new Set(e.removedSpawns);
  const out: MonsterSpawn[] = [];
  base.forEach((s, i) => {
    if (removed.has(i)) return;
    const mv = e.movedSpawns[String(i)];
    out.push(mv ? { ...s, x: mv.x, z: mv.z, count: mv.count } : s);
  });
  return [...out, ...e.addedSpawns];
}

/** Kayıtlı düzenlemelerde gizlenmiş bir alanın içinde mi? (yalnızca görsel dekor için) */
export function isHiddenSpot(x: number, z: number): boolean {
  for (const a of MAP_EDITS.hiddenAreas) {
    if (Math.hypot(x - a.x, z - a.z) <= a.r) return true;
  }
  return false;
}

export { MAP_EDITS };
