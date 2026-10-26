// Yerel admin yardımcı sunucusu (YALNIZCA geliştirme): harita düzenlemelerini ve model kütüphanesini yönetir.
// Kullanım: npm run dev:admin  ->  http://127.0.0.1:3334  (yalnızca localhost; oyun sunucusundan bağımsızdır)
// Yazdığı dosyalar: packages/shared/src/mapEditsData.ts, client/public/models/ai/manifest.json (+ silinen GLB'ler assets_src/deleted_models/)
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PORT = Number(process.env.ADMIN_PORT ?? 3334);
const EDITS_FILE = join(ROOT, "packages/shared/src/mapEditsData.ts");
const MODELS_DIR = join(ROOT, "client/public/models/ai");
const MANIFEST = join(MODELS_DIR, "manifest.json");
const FLAGS = join(ROOT, "assets_src/model_flags.json");
const TRASH = join(ROOT, "assets_src/deleted_models");
const FACTORY = join(ROOT, "tools/asset_factory.ps1");
const FACTORY_LOG = join(ROOT, "assets_src/factory.log");

const NAME_RE = /^[a-z0-9_]{1,48}$/;
const jobs = new Map(); // name -> { state, startedAt, endedAt, exitCode }

// ---------------------------------------------------------------- yardımcılar
const readJson = (f, fallback) => {
  try {
    return JSON.parse(readFileSync(f, "utf8").replace(/^﻿/, ""));
  } catch {
    return fallback;
  }
};
const writeJson = (f, v) => {
  mkdirSync(dirname(f), { recursive: true });
  writeFileSync(f, JSON.stringify(v, null, 2) + "\n");
};

const num = (v) => typeof v === "number" && Number.isFinite(v) && Math.abs(v) < 5000;
const arr = (v) => (Array.isArray(v) ? v : null);

/** Gelen düzenleme gövdesini doğrular ve temiz kopyasını döndürür (geçersizse Error fırlatır). */
function sanitizeEdits(b) {
  const bad = (m) => {
    throw new Error(`geçersiz düzenleme: ${m}`);
  };
  const removedBuildings = arr(b.removedBuildings) ?? bad("removedBuildings");
  const addedBuildings = arr(b.addedBuildings) ?? bad("addedBuildings");
  const removedSpawns = arr(b.removedSpawns) ?? bad("removedSpawns");
  const addedSpawns = arr(b.addedSpawns) ?? bad("addedSpawns");
  const hiddenAreas = arr(b.hiddenAreas) ?? bad("hiddenAreas");
  if (typeof b.movedBuildings !== "object" || !b.movedBuildings) bad("movedBuildings");
  if (typeof b.movedSpawns !== "object" || !b.movedSpawns) bad("movedSpawns");

  const out = {
    removedBuildings: removedBuildings.map((s) => (typeof s === "string" && /^[\w-]{1,48}$/.test(s) ? s : bad("bina id"))),
    movedBuildings: {},
    addedBuildings: addedBuildings.map((x) => {
      if (!NAME_RE.test(x?.model ?? "") || !/^[\w-]{1,48}$/.test(x?.id ?? "")) bad("eklenen bina");
      if (![x.x, x.z, x.w, x.d, x.rotY].every(num) || x.w <= 0 || x.d <= 0) bad("eklenen bina ölçüleri");
      return {
        id: x.id,
        kind: x.kind,
        name: String(x.name ?? x.id).slice(0, 48),
        model: x.model,
        x: x.x,
        z: x.z,
        w: x.w,
        d: x.d,
        rotY: x.rotY,
        blocks: x.blocks !== false,
      };
    }),
    removedSpawns: removedSpawns.map((n) => (Number.isInteger(n) && n >= 0 && n < 10000 ? n : bad("slot sırası"))),
    movedSpawns: {},
    addedSpawns: addedSpawns.map((s) => {
      if (!NAME_RE.test(s?.monsterId ?? "") || ![s.x, s.z].every(num) || !(Number.isInteger(s.count) && s.count >= 1 && s.count <= 30)) bad("eklenen slot");
      return { monsterId: s.monsterId, x: s.x, z: s.z, count: s.count };
    }),
    hiddenAreas: hiddenAreas.map((a) => {
      if (![a?.x, a?.z, a?.r].every(num) || a.r <= 0 || a.r > 400) bad("gizli alan");
      return { x: a.x, z: a.z, r: a.r };
    }),
  };
  for (const [id, m] of Object.entries(b.movedBuildings)) {
    if (!/^[\w-]{1,48}$/.test(id) || ![m?.x, m?.z, m?.rotY].every(num)) bad("taşınan bina");
    out.movedBuildings[id] = { x: m.x, z: m.z, rotY: m.rotY };
  }
  for (const [i, m] of Object.entries(b.movedSpawns)) {
    if (!/^\d{1,4}$/.test(i) || ![m?.x, m?.z].every(num) || !(Number.isInteger(m.count) && m.count >= 1 && m.count <= 30)) bad("taşınan slot");
    out.movedSpawns[i] = { x: m.x, z: m.z, count: m.count };
  }
  return out;
}

function readEdits() {
  try {
    const txt = readFileSync(EDITS_FILE, "utf8");
    const start = txt.indexOf("= {") + 2;
    const end = txt.lastIndexOf("};") + 1;
    return JSON.parse(txt.slice(start, end));
  } catch {
    return null;
  }
}

function writeEdits(edits) {
  const src =
    "// Bu dosya tools/admin_server.mjs tarafından yazılır (admin harita düzenleyicisi). Elle düzenlemeyin.\n" +
    'import type { MapEdits } from "./mapEdits";\n\n' +
    `export const MAP_EDITS: MapEdits = ${JSON.stringify(edits, null, 2)};\n`;
  writeFileSync(EDITS_FILE, src);
}

/** GLB'yi başlık düzeyinde doğrular: sihirli sayı, uzunluk, JSON parçası, mesh/accessor sayısı. */
function inspectGlb(file) {
  try {
    const buf = readFileSync(file);
    if (buf.length < 28) return "dosya çok küçük";
    if (buf.toString("ascii", 0, 4) !== "glTF") return "GLB başlığı yok";
    if (buf.readUInt32LE(8) !== buf.length) return "GLB uzunluğu uyuşmuyor (yarım yazılmış)";
    const jsonLen = buf.readUInt32LE(12);
    if (buf.toString("ascii", 16, 20) !== "JSON" || 20 + jsonLen > buf.length) return "JSON parçası bozuk";
    const gltf = JSON.parse(buf.toString("utf8", 20, 20 + jsonLen));
    if (!Array.isArray(gltf.meshes) || gltf.meshes.length === 0) return "mesh yok";
    if (!Array.isArray(gltf.accessors) || gltf.accessors.length === 0) return "geometri verisi yok";
    return null;
  } catch (e) {
    return `okunamadı: ${e.message}`;
  }
}

function listModels() {
  const manifest = readJson(MANIFEST, {});
  const flags = readJson(FLAGS, {});
  const files = existsSync(MODELS_DIR) ? readdirSync(MODELS_DIR).filter((f) => f.endsWith(".glb")) : [];
  const names = new Set([...Object.keys(manifest), ...files.map((f) => f.slice(0, -4))]);
  const factory = existsSync(FACTORY) ? readFileSync(FACTORY, "utf8") : "";
  return [...names].sort().map((name) => {
    const entry = manifest[name];
    const path = join(MODELS_DIR, `${name}.glb`);
    const exists = existsSync(path);
    const problems = [];
    if (!entry) problems.push("manifestte yok");
    if (!exists) problems.push("dosya yok");
    else {
      const bad = inspectGlb(path);
      if (bad) problems.push(bad);
    }
    if (flags[name]) problems.push("elle bozuk işaretlendi");
    return {
      name,
      kind: entry?.kind ?? name.split("_")[0],
      faces: entry?.faces ?? null,
      mb: exists ? Math.round((statSync(path).size / 1048576) * 100) / 100 : null,
      broken: problems.length > 0,
      flagged: !!flags[name],
      problems,
      canRegenerate: factory.includes(`id = "${name}"`),
      job: jobs.get(name) ?? null,
    };
  });
}

function deleteModel(name) {
  const manifest = readJson(MANIFEST, {});
  const path = join(MODELS_DIR, `${name}.glb`);
  mkdirSync(TRASH, { recursive: true });
  if (existsSync(path)) renameSync(path, join(TRASH, `${name}-${Date.now()}.glb`));
  delete manifest[name];
  writeJson(MANIFEST, manifest);
  const flags = readJson(FLAGS, {});
  delete flags[name];
  writeJson(FLAGS, flags);
}

function regenerate(name) {
  if (jobs.get(name)?.state === "running") throw new Error("bu model zaten üretiliyor");
  const factory = readFileSync(FACTORY, "utf8");
  if (!factory.includes(`id = "${name}"`)) throw new Error("tools/asset_factory.ps1 içinde bu model için tarif yok");
  const job = { state: "running", startedAt: Date.now(), endedAt: null, exitCode: null };
  jobs.set(name, job);
  const child = spawn("powershell", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", FACTORY, "-Only", name, "-Force"], {
    cwd: ROOT,
    stdio: "ignore",
    windowsHide: true,
  });
  child.on("error", () => Object.assign(job, { state: "failed", endedAt: Date.now() }));
  child.on("exit", (code) => Object.assign(job, { state: code === 0 ? "done" : "failed", exitCode: code, endedAt: Date.now() }));
}

// ---------------------------------------------------------------- HTTP
const ALLOWED_ORIGIN = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;

const server = createServer(async (req, res) => {
  const origin = req.headers.origin ?? "";
  if (origin && !ALLOWED_ORIGIN.test(origin)) {
    res.writeHead(403).end();
    return;
  }
  if (origin) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Access-Control-Allow-Methods", "GET,PUT,POST,DELETE,OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "content-type");
  }
  if (req.method === "OPTIONS") {
    res.writeHead(204).end();
    return;
  }
  const send = (code, body) => {
    res.writeHead(code, { "content-type": "application/json" }).end(JSON.stringify(body));
  };
  try {
    const url = new URL(req.url ?? "/", "http://x");
    const parts = url.pathname.split("/").filter(Boolean); // api, models, name, action
    let body = null;
    if (req.method === "PUT" || req.method === "POST") {
      const chunks = [];
      let size = 0;
      for await (const c of req) {
        size += c.length;
        if (size > 1_000_000) throw new Error("gövde çok büyük");
        chunks.push(c);
      }
      body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString("utf8")) : {};
    }
    if (parts[0] !== "api") return send(404, { error: "bulunamadı" });

    if (parts[1] === "ping") return send(200, { ok: true });
    if (parts[1] === "edits" && req.method === "GET") return send(200, readEdits());
    if (parts[1] === "edits" && req.method === "PUT") {
      writeEdits(sanitizeEdits(body));
      return send(200, { ok: true });
    }
    if (parts[1] === "models" && parts.length === 2 && req.method === "GET") return send(200, listModels());

    const name = parts[2];
    if (parts[1] === "models" && name) {
      if (!NAME_RE.test(name)) return send(400, { error: "geçersiz model adı" });
      if (req.method === "DELETE") {
        deleteModel(name);
        return send(200, { ok: true });
      }
      if (req.method === "POST" && parts[3] === "flag") {
        const flags = readJson(FLAGS, {});
        if (body?.broken) flags[name] = true;
        else delete flags[name];
        writeJson(FLAGS, flags);
        return send(200, { ok: true });
      }
      if (req.method === "POST" && parts[3] === "regenerate") {
        regenerate(name);
        return send(202, { ok: true });
      }
      if (req.method === "GET" && parts[3] === "log") {
        const log = existsSync(FACTORY_LOG) ? readFileSync(FACTORY_LOG, "utf8").split(/\r?\n/).slice(-30) : [];
        return send(200, { log });
      }
    }
    return send(404, { error: "bulunamadı" });
  } catch (e) {
    return send(400, { error: e.message });
  }
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`[admin] http://127.0.0.1:${PORT} hazır (yalnızca localhost)`);
});
