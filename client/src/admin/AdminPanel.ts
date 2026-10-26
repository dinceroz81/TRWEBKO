import {
  BASE_LAYOUT_BUILDINGS,
  BASE_MONSTER_SPAWNS,
  LAYOUT,
  LAYOUT_ZONES,
  LayoutBuilding,
  LayoutBuildingKind,
  MAP_EDITS,
  MapEdits,
  applyBuildingEdits,
} from "@trwebko/shared";
import { ArcRotateCamera, Color4, Engine, HemisphericLight, Scene, SceneLoader, Vector3 } from "@babylonjs/core";
import "@babylonjs/loaders/glTF";
import { drawLayout } from "../world/mapDraw";

/**
 * Admin paneli (YALNIZCA geliştirme, F4): harita düzenleyici + model kütüphanesi.
 * Düzenlemeler `npm run dev:admin` (tools/admin_server.mjs, 127.0.0.1:3334) ile shared/mapEditsData.ts'e yazılır;
 * oyun sunucusu ve istemci o dosyayı okur, yani istemci oyun durumunu çalışma anında değiştiremez (Zero Client Trust).
 */
const API = "http://127.0.0.1:3334/api";

type Tool = "select" | "building" | "spawn" | "hide";
type ItemKind = "bld" | "spawn" | "hide";

interface Item {
  kind: ItemKind;
  /** bld: bina id'si; spawn/hide: base ise temel sıra no, değilse eklenen listedeki sıra */
  key: string;
  base: boolean;
  idx: number;
  label: string;
  x: number;
  z: number;
  /** yarıçap (spawn/hide) ya da ayak izi (bld) */
  w: number;
  d: number;
  rotY: number;
  count?: number;
}

interface ModelRow {
  name: string;
  kind: string;
  faces: number | null;
  mb: number | null;
  broken: boolean;
  flagged: boolean;
  problems: string[];
  canRegenerate: boolean;
  job: { state: "running" | "done" | "failed" } | null;
}

const BUILDING_KINDS: LayoutBuildingKind[] = ["HOUSE", "MARKET_STALL", "SMITH", "INN", "TEMPLE", "BARRACKS", "FOUNTAIN"];

const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, css = "", text = ""): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  if (css) e.style.cssText = css;
  if (text) e.textContent = text;
  return e;
};

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: init?.body ? { "content-type": "application/json" } : undefined,
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
  return data;
}

export function installAdminPanel(): void {
  const root = el(
    "div",
    "position:fixed;inset:0;z-index:10000;background:#14110d;color:#eadfc8;font:13px/1.35 system-ui,sans-serif;display:none;flex-direction:column"
  );
  document.body.appendChild(root);

  let open = false;
  const toggle = (v: boolean) => {
    open = v;
    root.style.display = v ? "flex" : "none";
    if (v) document.body.dataset.adminOpen = "1";
    else delete document.body.dataset.adminOpen;
    if (v) {
      void loadEdits();
      void loadModels();
      resize();
    }
  };
  window.addEventListener("keydown", (e) => {
    if (e.key === "F4" && !e.repeat) {
      e.preventDefault();
      toggle(!open);
    }
  });

  // ------------------------------------------------------------------ durum
  let edits: MapEdits = clone(MAP_EDITS);
  let dirty = false;
  let models: ModelRow[] = [];
  let tool: Tool = "select";
  let selected: Item | null = null;
  const view = { cx: 0, cz: 0, s: 0.9 };
  let tab: "map" | "lib" = "map";

  // ------------------------------------------------------------------ iskelet
  const header = el("div", "display:flex;align-items:center;gap:8px;padding:8px 12px;background:#221c14;border-bottom:1px solid #4a3b2e");
  header.appendChild(el("b", "color:#ffd97d;margin-right:8px", "ADMİN PANELİ"));
  const btn = (text: string, on: () => void, css = ""): HTMLButtonElement => {
    const b = el(
      "button",
      "background:#3a2f21;color:#eadfc8;border:1px solid #6b5a43;border-radius:4px;padding:4px 10px;cursor:pointer;" + css,
      text
    );
    b.addEventListener("click", on);
    return b;
  };
  const tabMap = btn("Harita Düzenleyici", () => setTab("map"));
  const tabLib = btn("Model Kütüphanesi", () => setTab("lib"));
  const status = el("span", "margin-left:auto;color:#9fd69f");
  const saveBtn = btn("Kaydet", () => void save(), "background:#3d6b3d");
  const revertBtn = btn("Geri al", () => void loadEdits(true));
  const closeBtn = btn("Kapat (F4)", () => toggle(false));
  header.append(tabMap, tabLib, status, saveBtn, revertBtn, closeBtn);
  root.appendChild(header);

  const body = el("div", "flex:1;min-height:0;display:flex");
  root.appendChild(body);

  const say = (m: string, bad = false) => {
    status.textContent = m;
    status.style.color = bad ? "#ff8a8a" : "#9fd69f";
  };
  const refreshHeader = () => {
    saveBtn.disabled = !dirty;
    saveBtn.style.opacity = dirty ? "1" : "0.5";
    revertBtn.disabled = !dirty;
    tabMap.style.borderColor = tab === "map" ? "#ffd97d" : "#6b5a43";
    tabLib.style.borderColor = tab === "lib" ? "#ffd97d" : "#6b5a43";
  };

  // ------------------------------------------------------------------ harita sekmesi
  const mapPane = el("div", "flex:1;min-width:0;display:flex");
  const side = el("div", "width:250px;flex:none;padding:10px;background:#1b1610;border-right:1px solid #4a3b2e;overflow:auto;display:flex;flex-direction:column;gap:6px");
  const canvasWrap = el("div", "flex:1;min-width:0;position:relative");
  const canvas = el("canvas", "position:absolute;inset:0;width:100%;height:100%;cursor:crosshair");
  const coords = el("div", "position:absolute;left:8px;bottom:6px;background:rgba(0,0,0,.6);padding:2px 6px;border-radius:3px;font:11px monospace");
  canvasWrap.append(canvas, coords);
  mapPane.append(side, canvasWrap);
  const ctx = canvas.getContext("2d")!;

  const toolBtns = new Map<Tool, HTMLButtonElement>();
  const setTool = (t: Tool) => {
    tool = t;
    for (const [k, b] of toolBtns) b.style.borderColor = k === t ? "#ffd97d" : "#6b5a43";
    paramsBox.style.display = t === "select" ? "none" : "flex";
    for (const [k, box] of Object.entries(paramBoxes)) box.style.display = k === t ? "flex" : "none";
    canvas.style.cursor = t === "select" ? "default" : "copy";
  };
  const addTool = (t: Tool, text: string) => {
    const b = btn(text, () => setTool(t), "text-align:left");
    toolBtns.set(t, b);
    side.appendChild(b);
  };
  side.appendChild(el("div", "color:#ffd97d;font-weight:600", "Araçlar"));
  addTool("select", "Seç / Taşı (sürükle)");
  addTool("building", "+ Bina / Prop yerleştir");
  addTool("spawn", "+ Yaratık slotu ekle");
  addTool("hide", "+ Dekor gizle (daire)");

  const paramsBox = el("div", "flex-direction:column;gap:4px;padding:6px;border:1px solid #4a3b2e;border-radius:4px");
  const field = (label: string, input: HTMLElement): HTMLElement => {
    const row = el("label", "display:flex;justify-content:space-between;gap:6px;align-items:center");
    row.append(el("span", "", label), input);
    return row;
  };
  const inp = (value: string | number, w = "70px"): HTMLInputElement => {
    const i = el("input", `width:${w};background:#2a2218;color:#eadfc8;border:1px solid #6b5a43;padding:2px 4px`);
    i.value = String(value);
    return i;
  };
  const sel = (opts: string[]): HTMLSelectElement => {
    const s = el("select", "max-width:140px;background:#2a2218;color:#eadfc8;border:1px solid #6b5a43");
    for (const o of opts) s.add(new Option(o, o));
    return s;
  };
  const bModel = sel([]);
  const bKind = sel(BUILDING_KINDS);
  const bW = inp(6);
  const bD = inp(6);
  const bBlocks = el("input");
  bBlocks.type = "checkbox";
  bBlocks.checked = true;
  const boxBuilding = el("div", "flex-direction:column;gap:4px");
  boxBuilding.append(field("Model", bModel), field("Tür", bKind), field("Genişlik (m)", bW), field("Derinlik (m)", bD), field("Çarpışsın", bBlocks));

  const monsterIds = [...new Set([...BASE_MONSTER_SPAWNS.map((s) => s.monsterId), ...LAYOUT_ZONES.flatMap((z) => z.monsters)])].sort();
  const sMon = sel(monsterIds);
  const sCount = inp(3);
  const boxSpawn = el("div", "flex-direction:column;gap:4px");
  boxSpawn.append(field("Yaratık", sMon), field("Adet", sCount));

  const hRad = inp(15);
  const boxHide = el("div", "flex-direction:column;gap:4px");
  boxHide.append(field("Yarıçap (m)", hRad));
  boxHide.append(el("div", "color:#a89a80;font-size:11px", "Yalnızca görsel: ağaç/kaya/prop çizilmez, çarpışma değişmez."));

  const paramBoxes: Record<string, HTMLElement> = { building: boxBuilding, spawn: boxSpawn, hide: boxHide };
  paramsBox.append(boxBuilding, boxSpawn, boxHide);
  side.appendChild(paramsBox);

  side.appendChild(el("div", "color:#ffd97d;font-weight:600;margin-top:8px", "Seçili öğe"));
  const info = el("div", "color:#cdbd9c;min-height:48px;white-space:pre-line", "Hiçbir şey seçili değil.");
  side.appendChild(info);
  const selBtns = el("div", "display:flex;flex-wrap:wrap;gap:4px");
  const delBtn = btn("Sil (Del)", () => removeSelected(), "background:#6b3030");
  const rotL = btn("⟲ 15°", () => rotateSelected(-Math.PI / 12));
  const rotR = btn("⟳ 15°", () => rotateSelected(Math.PI / 12));
  const cntMinus = btn("Adet −", () => bumpCount(-1));
  const cntPlus = btn("Adet +", () => bumpCount(1));
  selBtns.append(delBtn, rotL, rotR, cntMinus, cntPlus);
  side.appendChild(selBtns);
  side.appendChild(
    el(
      "div",
      "color:#a89a80;font-size:11px;margin-top:8px",
      "Kaydet: dosyaya yazar. Sunucu otomatik yeniden başlamazsa `npm run dev:server`'ı yeniden başlatın (slotlar ve çarpışma sunucuda okunur). Etiketler için oyunda F3."
    )
  );

  // ---- öğe modeli
  const quarterSwap = (rotY: number, w: number, d: number) => (Math.abs(Math.round(rotY / (Math.PI / 2))) % 2 === 1 ? { w: d, d: w } : { w, d });

  function currentBuildings(): LayoutBuilding[] {
    return applyBuildingEdits(BASE_LAYOUT_BUILDINGS, edits);
  }

  function allItems(): Item[] {
    const out: Item[] = [];
    const baseIds = new Set(BASE_LAYOUT_BUILDINGS.map((b) => b.id));
    for (const b of currentBuildings()) {
      const fp = quarterSwap(b.rotY, b.w, b.d);
      out.push({
        kind: "bld",
        key: b.id,
        base: baseIds.has(b.id),
        idx: edits.addedBuildings.findIndex((a) => a.id === b.id),
        label: `${b.name} (${b.model})`,
        x: b.x,
        z: b.z,
        w: fp.w,
        d: fp.d,
        rotY: b.rotY,
      });
    }
    const removed = new Set(edits.removedSpawns);
    BASE_MONSTER_SPAWNS.forEach((s, i) => {
      if (removed.has(i)) return;
      const mv = edits.movedSpawns[String(i)];
      out.push({ kind: "spawn", key: `b${i}`, base: true, idx: i, label: s.monsterId, x: mv?.x ?? s.x, z: mv?.z ?? s.z, w: 0, d: 0, rotY: 0, count: mv?.count ?? s.count });
    });
    edits.addedSpawns.forEach((s, i) => out.push({ kind: "spawn", key: `a${i}`, base: false, idx: i, label: s.monsterId, x: s.x, z: s.z, w: 0, d: 0, rotY: 0, count: s.count }));
    edits.hiddenAreas.forEach((a, i) => out.push({ kind: "hide", key: `h${i}`, base: false, idx: i, label: "gizli alan", x: a.x, z: a.z, w: a.r, d: a.r, rotY: 0 }));
    return out;
  }

  const sameItem = (a: Item | null, b: Item | null) => !!a && !!b && a.kind === b.kind && a.key === b.key;

  function mutate(fn: () => void) {
    fn();
    dirty = true;
    refreshHeader();
    // seçimi yeni durumla eşle
    if (selected) selected = allItems().find((i) => sameItem(i, selected)) ?? null;
    updateInfo();
    draw();
  }

  function moveItem(it: Item, x: number, z: number) {
    x = Math.round(x * 10) / 10;
    z = Math.round(z * 10) / 10;
    if (it.kind === "bld") {
      if (it.base) edits.movedBuildings[it.key] = { x, z, rotY: it.rotY };
      else {
        edits.addedBuildings[it.idx].x = x;
        edits.addedBuildings[it.idx].z = z;
      }
    } else if (it.kind === "spawn") {
      if (it.base) edits.movedSpawns[String(it.idx)] = { x, z, count: it.count ?? 1 };
      else {
        edits.addedSpawns[it.idx].x = x;
        edits.addedSpawns[it.idx].z = z;
      }
    } else {
      edits.hiddenAreas[it.idx].x = x;
      edits.hiddenAreas[it.idx].z = z;
    }
  }

  function removeSelected() {
    const it = selected;
    if (!it) return;
    mutate(() => {
      if (it.kind === "bld") {
        if (it.base) {
          edits.removedBuildings.push(it.key);
          delete edits.movedBuildings[it.key];
        } else edits.addedBuildings.splice(it.idx, 1);
      } else if (it.kind === "spawn") {
        if (it.base) {
          edits.removedSpawns.push(it.idx);
          delete edits.movedSpawns[String(it.idx)];
        } else edits.addedSpawns.splice(it.idx, 1);
      } else edits.hiddenAreas.splice(it.idx, 1);
      selected = null;
    });
  }

  function rotateSelected(delta: number) {
    const it = selected;
    if (!it || it.kind !== "bld") return;
    mutate(() => {
      const r = Math.round((it.rotY + delta) * 1000) / 1000;
      if (it.base) edits.movedBuildings[it.key] = { x: it.x, z: it.z, rotY: r };
      else edits.addedBuildings[it.idx].rotY = r;
    });
  }

  function bumpCount(delta: number) {
    const it = selected;
    if (!it || it.kind !== "spawn") return;
    const n = Math.max(1, Math.min(30, (it.count ?? 1) + delta));
    mutate(() => {
      if (it.base) edits.movedSpawns[String(it.idx)] = { x: it.x, z: it.z, count: n };
      else edits.addedSpawns[it.idx].count = n;
    });
  }

  function updateInfo() {
    const it = selected;
    if (!it) {
      info.textContent = "Hiçbir şey seçili değil.";
    } else {
      const extra = it.kind === "spawn" ? `\nadet: ${it.count}` : it.kind === "hide" ? `\nyarıçap: ${it.w} m` : `\nrotY: ${it.rotY.toFixed(2)}`;
      info.textContent = `${it.label}\n${it.base ? "temel veri" : "eklenen"} · x ${it.x.toFixed(1)}, z ${it.z.toFixed(1)}${extra}`;
    }
    const has = !!it;
    delBtn.disabled = !has;
    rotL.disabled = rotR.disabled = !(it?.kind === "bld");
    cntMinus.disabled = cntPlus.disabled = !(it?.kind === "spawn");
    for (const b of [delBtn, rotL, rotR, cntMinus, cntPlus]) b.style.opacity = b.disabled ? "0.4" : "1";
  }

  // ---- çizim
  const px = (wx: number) => canvas.width / 2 + (wx - view.cx) * view.s;
  const py = (wz: number) => canvas.height / 2 - (wz - view.cz) * view.s;
  const toWorld = (sx: number, sy: number) => ({ x: view.cx + (sx - canvas.width / 2) / view.s, z: view.cz - (sy - canvas.height / 2) / view.s });

  function draw() {
    if (!open || tab !== "map") return;
    ctx.fillStyle = "#2b3a22";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    // dünya sınırı
    const H = LAYOUT.WORLD_HALF;
    ctx.fillStyle = "#33452a";
    ctx.fillRect(px(-H), py(H), H * 2 * view.s, H * 2 * view.s);
    drawLayout(ctx, { x: px, y: py, s: view.s }, { buildings: currentBuildings() });

    // yaratık slotları
    ctx.textAlign = "center";
    ctx.font = "11px monospace";
    const items = allItems();
    for (const it of items) {
      if (it.kind === "hide") {
        ctx.strokeStyle = "rgba(255,255,255,.7)";
        ctx.setLineDash([6, 4]);
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(px(it.x), py(it.z), it.w * view.s, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = "rgba(255,255,255,.08)";
        ctx.fill();
      } else if (it.kind === "spawn") {
        const r = Math.max(5, 3 * view.s);
        ctx.fillStyle = it.base ? "rgba(214,60,60,.9)" : "rgba(255,140,0,.95)";
        ctx.beginPath();
        ctx.arc(px(it.x), py(it.z), r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#000";
        ctx.lineWidth = 1;
        ctx.stroke();
        if (view.s > 1.8) {
          ctx.fillStyle = "#fff";
          ctx.fillText(`${it.label}×${it.count}`, px(it.x), py(it.z) - r - 3);
        }
      } else if (view.s > 2.2) {
        ctx.fillStyle = "#fff";
        ctx.fillText(it.label, px(it.x), py(it.z) - (it.d * view.s) / 2 - 3);
      }
    }
    // seçim
    if (selected) {
      const it = allItems().find((i) => sameItem(i, selected));
      if (it) {
        ctx.strokeStyle = "#ffe14a";
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        if (it.kind === "bld") ctx.rect(px(it.x) - (it.w * view.s) / 2 - 2, py(it.z) - (it.d * view.s) / 2 - 2, it.w * view.s + 4, it.d * view.s + 4);
        else ctx.arc(px(it.x), py(it.z), it.kind === "hide" ? it.w * view.s : Math.max(8, 3 * view.s + 3), 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }

  function hit(wx: number, wz: number): Item | null {
    const tol = 6 / view.s;
    let best: Item | null = null;
    let bestScore = Infinity;
    for (const it of allItems()) {
      let score: number;
      if (it.kind === "spawn") {
        const d = Math.hypot(wx - it.x, wz - it.z);
        if (d > Math.max(3, tol)) continue;
        score = d;
      } else if (it.kind === "bld") {
        if (Math.abs(wx - it.x) > it.w / 2 + tol * 0.3 || Math.abs(wz - it.z) > it.d / 2 + tol * 0.3) continue;
        score = 50 + it.w * it.d * 0.01;
      } else {
        const d = Math.hypot(wx - it.x, wz - it.z);
        if (d > it.w) continue;
        score = 1000 + it.w;
      }
      if (score < bestScore) {
        best = it;
        bestScore = score;
      }
    }
    return best;
  }

  // ---- fare
  let drag: { mode: "pan" | "move"; sx: number; sy: number; moved: boolean; item?: Item; ox?: number; oz?: number } | null = null;
  const local = (e: MouseEvent) => {
    const r = canvas.getBoundingClientRect();
    return { sx: ((e.clientX - r.left) * canvas.width) / r.width, sy: ((e.clientY - r.top) * canvas.height) / r.height };
  };
  canvas.addEventListener("mousedown", (e) => {
    const { sx, sy } = local(e);
    const w = toWorld(sx, sy);
    if (e.button === 1 || e.button === 2 || e.shiftKey) {
      drag = { mode: "pan", sx, sy, moved: false };
      return;
    }
    if (tool === "select") {
      const it = hit(w.x, w.z);
      selected = it;
      updateInfo();
      draw();
      drag = it ? { mode: "move", sx, sy, moved: false, item: it, ox: it.x - w.x, oz: it.z - w.z } : { mode: "pan", sx, sy, moved: false };
      return;
    }
    place(w.x, w.z);
  });
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());
  window.addEventListener("mousemove", (e) => {
    if (!open || tab !== "map") return;
    const { sx, sy } = local(e);
    const w = toWorld(sx, sy);
    coords.textContent = `x ${w.x.toFixed(1)}   z ${w.z.toFixed(1)}   ölçek ${view.s.toFixed(2)} px/m`;
    if (!drag) return;
    if (drag.mode === "pan") {
      view.cx -= (sx - drag.sx) / view.s;
      view.cz += (sy - drag.sy) / view.s;
      drag.sx = sx;
      drag.sy = sy;
      draw();
    } else if (drag.item) {
      if (!drag.moved && Math.hypot(sx - drag.sx, sy - drag.sy) < 4) return;
      const item = drag.item;
      if (!drag.moved) drag.moved = true;
      mutate(() => moveItem(item, w.x + (drag!.ox ?? 0), w.z + (drag!.oz ?? 0)));
      drag.item = allItems().find((i) => sameItem(i, item)) ?? item;
    }
  });
  window.addEventListener("mouseup", () => (drag = null));
  canvas.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      const { sx, sy } = local(e);
      const before = toWorld(sx, sy);
      view.s = Math.min(14, Math.max(0.25, view.s * (e.deltaY < 0 ? 1.15 : 1 / 1.15)));
      const after = toWorld(sx, sy);
      view.cx += before.x - after.x;
      view.cz += before.z - after.z;
      draw();
    },
    { passive: false }
  );
  window.addEventListener("keydown", (e) => {
    if (!open || tab !== "map" || e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
    if (e.key === "Delete") removeSelected();
    else if (e.key === "Escape") setTool("select");
  });

  function place(wx: number, wz: number) {
    const x = Math.round(wx * 10) / 10;
    const z = Math.round(wz * 10) / 10;
    if (tool === "building") {
      const model = bModel.value;
      if (!model) return say("Önce bir model seçin (kütüphane boşsa `npm run dev:admin` çalışıyor mu?)", true);
      const w = Number(bW.value);
      const d = Number(bD.value);
      if (!(w > 0 && d > 0)) return say("Genişlik/derinlik geçersiz", true);
      const id = `ed_${Date.now().toString(36)}`;
      mutate(() => {
        edits.addedBuildings.push({ id, kind: bKind.value as LayoutBuildingKind, name: model, model, x, z, w, d, rotY: 0, blocks: bBlocks.checked });
        selected = null;
      });
      selected = allItems().find((i) => i.key === id) ?? null;
      updateInfo();
      draw();
    } else if (tool === "spawn") {
      const count = Math.round(Number(sCount.value));
      if (!(count >= 1 && count <= 30)) return say("Adet 1–30 olmalı", true);
      mutate(() => edits.addedSpawns.push({ monsterId: sMon.value, x, z, count }));
    } else if (tool === "hide") {
      const r = Number(hRad.value);
      if (!(r > 0 && r <= 400)) return say("Yarıçap 0–400 olmalı", true);
      mutate(() => edits.hiddenAreas.push({ x, z, r }));
    }
  }

  // ---- yükle / kaydet
  async function loadEdits(revert = false) {
    try {
      const data = await api<MapEdits | null>("/edits");
      edits = data ?? clone(MAP_EDITS);
      dirty = false;
      selected = null;
      refreshHeader();
      updateInfo();
      draw();
      say(revert ? "Değişiklikler geri alındı" : "Yardımcı sunucuya bağlı (127.0.0.1:3334)");
    } catch {
      edits = clone(MAP_EDITS);
      draw();
      say("Yardımcı sunucu kapalı: `npm run dev:admin` çalıştırın", true);
    }
  }

  async function save() {
    try {
      await api("/edits", { method: "PUT", body: JSON.stringify(edits) });
      dirty = false;
      refreshHeader();
      say("Kaydedildi. İstemci yenilenir; sunucu otomatik yeniden başlamazsa elle yeniden başlatın.");
    } catch (e) {
      say(`Kaydedilemedi: ${(e as Error).message}`, true);
    }
  }

  // ------------------------------------------------------------------ kütüphane sekmesi
  const libPane = el("div", "flex:1;min-width:0;display:none");
  const libLeft = el("div", "flex:1;min-width:0;display:flex;flex-direction:column");
  const libBar = el("div", "display:flex;gap:10px;align-items:center;padding:8px 12px;border-bottom:1px solid #4a3b2e");
  const search = inp("", "160px");
  search.placeholder = "ara…";
  const onlyBroken = el("input");
  onlyBroken.type = "checkbox";
  const libCount = el("span", "margin-left:auto;color:#a89a80");
  libBar.append(search, el("label", "display:flex;gap:4px;align-items:center", ""), libCount);
  libBar.children[1].append(onlyBroken, document.createTextNode("yalnızca bozuklar"));
  libBar.appendChild(btn("Yenile", () => void loadModels()));
  const tableWrap = el("div", "flex:1;overflow:auto");
  libLeft.append(libBar, tableWrap);
  const previewBox = el("div", "width:360px;flex:none;border-left:1px solid #4a3b2e;padding:10px;display:flex;flex-direction:column;gap:6px;background:#1b1610");
  const previewTitle = el("div", "color:#ffd97d;font-weight:600", "Önizleme");
  const previewCanvas = el("canvas", "width:340px;height:340px;background:#0f0d0a;border-radius:4px");
  const previewMsg = el("div", "color:#a89a80;min-height:36px;white-space:pre-line");
  const logBox = el("pre", "margin:0;color:#8ea58e;font:11px/1.3 monospace;white-space:pre-wrap;max-height:200px;overflow:auto");
  previewBox.append(previewTitle, previewCanvas, previewMsg, logBox);
  libPane.append(libLeft, previewBox);
  search.addEventListener("input", renderTable);
  onlyBroken.addEventListener("change", renderTable);

  body.append(mapPane, libPane);

  let pollTimer = 0;
  async function loadModels() {
    try {
      models = await api<ModelRow[]>("/models");
      const usable = models.filter((m) => !m.broken && /^(bld|prop)_/.test(m.name)).map((m) => m.name);
      const prev = bModel.value;
      bModel.length = 0;
      for (const n of usable) bModel.add(new Option(n, n));
      if (usable.includes(prev)) bModel.value = prev;
      renderTable();
      const running = models.some((m) => m.job?.state === "running");
      window.clearTimeout(pollTimer);
      if (running && open) {
        pollTimer = window.setTimeout(() => void loadModels(), 4000);
        void api<{ log: string[] }>("/models/_/log").then((r) => (logBox.textContent = r.log.join("\n"))).catch(() => undefined);
      }
    } catch {
      models = [];
      tableWrap.replaceChildren(el("div", "padding:16px;color:#ff8a8a", "Yardımcı sunucuya bağlanılamadı. `npm run dev:admin` çalıştırın."));
    }
  }

  function renderTable() {
    const q = search.value.trim().toLowerCase();
    const rows = models.filter((m) => (!q || m.name.includes(q) || m.kind.includes(q)) && (!onlyBroken.checked || m.broken));
    libCount.textContent = `${rows.length}/${models.length} model · ${models.filter((m) => m.broken).length} bozuk`;
    const table = el("table", "width:100%;border-collapse:collapse");
    const head = el("tr", "text-align:left;color:#ffd97d;position:sticky;top:0;background:#221c14");
    for (const h of ["Ad", "Tür", "Yüz", "MB", "Durum", "İşlem"]) head.appendChild(el("th", "padding:6px 10px", h));
    table.appendChild(head);
    for (const m of rows) {
      const tr = el("tr", "border-top:1px solid #2e261b");
      tr.appendChild(el("td", "padding:4px 10px;font-family:monospace", m.name));
      tr.appendChild(el("td", "padding:4px 10px", m.kind));
      tr.appendChild(el("td", "padding:4px 10px", m.faces?.toString() ?? "–"));
      tr.appendChild(el("td", "padding:4px 10px", m.mb?.toString() ?? "–"));
      const st = el("td", "padding:4px 10px");
      const jobTxt = m.job ? ` · üretim: ${m.job.state === "running" ? "sürüyor…" : m.job.state === "done" ? "bitti" : "başarısız"}` : "";
      st.textContent = (m.broken ? `⚠ ${m.problems.join(", ")}` : "✓ sağlam") + jobTxt;
      st.style.color = m.broken ? "#ff9a7a" : "#9fd69f";
      tr.appendChild(st);
      const act = el("td", "padding:4px 10px;display:flex;gap:4px;flex-wrap:wrap");
      act.appendChild(btn("Önizle", () => void preview(m.name)));
      act.appendChild(
        btn(m.flagged ? "İşareti kaldır" : "Bozuk işaretle", () =>
          void run(`/models/${m.name}/flag`, { method: "POST", body: JSON.stringify({ broken: !m.flagged }) })
        )
      );
      const regen = btn(m.job?.state === "running" ? "Üretiliyor…" : "Yeniden üret", () => {
        if (confirm(`${m.name} yeniden üretilsin mi? ComfyUI açık olmalı; dakikalar sürer.`))
          void run(`/models/${m.name}/regenerate`, { method: "POST", body: "{}" });
      });
      regen.disabled = !m.canRegenerate || m.job?.state === "running";
      regen.title = m.canRegenerate ? "tools/asset_factory.ps1 -Only " + m.name : "asset_factory.ps1 içinde tarifi yok";
      regen.style.opacity = regen.disabled ? "0.4" : "1";
      act.appendChild(regen);
      act.appendChild(
        btn(
          "Sil",
          () => {
            if (confirm(`${m.name} silinsin mi? Dosya assets_src/deleted_models/ içine taşınır, manifestten çıkar; oyun prosedürel yedeğe düşer.`))
              void run(`/models/${m.name}`, { method: "DELETE" });
          },
          "background:#6b3030"
        )
      );
      tr.appendChild(act);
      table.appendChild(tr);
    }
    tableWrap.replaceChildren(table);
  }

  async function run(path: string, init: RequestInit) {
    try {
      await api(path, init);
      say("Tamam");
    } catch (e) {
      say((e as Error).message, true);
    }
    await loadModels();
  }

  // ---- 3B önizleme (tembel; ayrı küçük motor)
  let pEngine: Engine | null = null;
  let pScene: Scene | null = null;
  let pCam: ArcRotateCamera | null = null;
  async function preview(name: string) {
    previewTitle.textContent = `Önizleme: ${name}`;
    previewMsg.textContent = "Yükleniyor…";
    if (!pEngine) {
      pEngine = new Engine(previewCanvas, true);
      pScene = new Scene(pEngine);
      pScene.clearColor = new Color4(0.06, 0.05, 0.04, 1);
      pCam = new ArcRotateCamera("pc", Math.PI / 4, 1.2, 10, Vector3.Zero(), pScene);
      pCam.attachControl(previewCanvas, true);
      new HemisphericLight("pl", new Vector3(0.3, 1, 0.2), pScene);
      pEngine.runRenderLoop(() => open && tab === "lib" && pScene?.render());
    }
    const scene = pScene!;
    for (const m of [...scene.meshes]) m.dispose(false, true);
    try {
      const res = await SceneLoader.ImportMeshAsync("", "/models/ai/", `${name}.glb?t=${Date.now()}`, scene);
      const meshes = res.meshes.filter((m) => m.getTotalVertices() > 0);
      if (!meshes.length) throw new Error("mesh bulunamadı");
      let min = new Vector3(Infinity, Infinity, Infinity);
      let max = new Vector3(-Infinity, -Infinity, -Infinity);
      for (const m of meshes) {
        m.computeWorldMatrix(true);
        const bb = m.getBoundingInfo().boundingBox;
        min = Vector3.Minimize(min, bb.minimumWorld);
        max = Vector3.Maximize(max, bb.maximumWorld);
      }
      const size = max.subtract(min);
      pCam!.target = min.add(size.scale(0.5));
      pCam!.radius = Math.max(size.x, size.y, size.z) * 1.8 || 5;
      const faces = meshes.reduce((n, m) => n + m.getTotalIndices() / 3, 0);
      previewMsg.textContent = `Yüklendi · ${meshes.length} mesh · ${Math.round(faces)} üçgen\nboyut ${size.x.toFixed(1)} × ${size.y.toFixed(1)} × ${size.z.toFixed(1)}`;
    } catch (e) {
      previewMsg.textContent = `Yüklenemedi: ${(e as Error).message}\nBozuksa “Bozuk işaretle”yi kullanın.`;
    }
  }

  // ------------------------------------------------------------------ sekme / boyut
  function setTab(t: "map" | "lib") {
    tab = t;
    mapPane.style.display = t === "map" ? "flex" : "none";
    libPane.style.display = t === "lib" ? "flex" : "none";
    refreshHeader();
    if (t === "map") resize();
    else {
      pEngine?.resize();
      void loadModels();
    }
  }

  function resize() {
    const r = canvasWrap.getBoundingClientRect();
    if (r.width < 10) return;
    canvas.width = Math.round(r.width);
    canvas.height = Math.round(r.height);
    draw();
  }
  window.addEventListener("resize", () => open && resize());
  new ResizeObserver(() => open && resize()).observe(canvasWrap);

  setTool("select");
  setTab("map");
  updateInfo();
  refreshHeader();
}
