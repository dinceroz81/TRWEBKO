const http = require('http');
const fs = require('fs');
const net = require('net');
const path = require('path');
const { spawn } = require('child_process');
const { WebSocketServer } = require('ws');

const PORT = Number(process.env.OFFICE_PORT) || 3333;
// Varsayılan olarak yalnızca bu bilgisayardan erişilir; ağa açmak için OFFICE_HOST=0.0.0.0
const HOST = process.env.OFFICE_HOST || '127.0.0.1';
const ROOT = path.join(__dirname, '..');
const STATE_PATH = process.env.OFFICE_STATE_PATH || path.join(__dirname, 'agent_state.json');
const PUBLIC_DIR = path.join(__dirname, 'public');
const MAX_BODY = 1024 * 1024;
const MAX_LOGS = 100;

// Gerçek test komutu ("Testi koştur" düğmesi)
const TEST_CMD = process.env.OFFICE_TEST_CMD || 'npm --workspace=@trwebko/server run test';
const TEST_TIMEOUT_MS = 10 * 60 * 1000;

// Sağlık kontrolü yapılan yerel servisler
const SERVICES = [
  { key: 'game_server', name: 'Oyun Sunucusu', port: 8080 },
  { key: 'game_client', name: 'Oyun İstemcisi', port: 5173 },
  { key: 'comfyui', name: 'ComfyUI', port: 8000 },
  { key: 'ollama', name: 'Ollama', port: 11434 },
  { key: 'lmstudio', name: 'LM Studio', port: 1234 }
];
// Ajanın çalışabilmesi için açık olması gereken servis
const AGENT_SERVICE = { comfyui: 'comfyui' };
// Ajan çalışırken gösterilen animasyon durumu
const WORKING_STATUS = { deepseek: 'coding', comfyui: 'generating', antigravity: 'building', claude: 'active' };
const MANAGER_KEY = 'nvidia';

// MIME tipleri
const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon'
};

// Durumu oku
function loadState() {
  try {
    if (fs.existsSync(STATE_PATH)) {
      const s = JSON.parse(fs.readFileSync(STATE_PATH, 'utf-8'));
      s.agents = s.agents || {};
      s.tasks = s.tasks || [];
      s.logs = s.logs || [];
      return s;
    }
  } catch (err) {
    console.error('State okuma hatası:', err.message);
  }
  return { agents: {}, tasks: [], modules: [], logs: [] };
}

// Durumu kaydet (önce geçici dosya, sonra yeniden adlandırma; Drive kilitlerse doğrudan yaz)
function saveState(state) {
  state.lastUpdated = new Date().toISOString();
  const data = JSON.stringify(state, null, 2);
  const tmp = `${STATE_PATH}.tmp`;
  try {
    fs.writeFileSync(tmp, data, 'utf-8');
    fs.renameSync(tmp, STATE_PATH);
  } catch (err) {
    try {
      fs.writeFileSync(STATE_PATH, data, 'utf-8');
      if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
    } catch (err2) {
      console.error('State kaydetme hatası:', err2.message);
    }
  }
}

let currentState = loadState();
let health = {};

// Tüm değişiklikler buradan geçer: diskten taze oku, uygula, kaydet, yayınla.
// Böylece dış betiklerin (deepseek_runner vb.) yazdıkları ezilmez.
function mutate(fn) {
  const state = loadState();
  const result = fn(state);
  state.health = health;
  if (state.logs.length > MAX_LOGS) state.logs = state.logs.slice(0, MAX_LOGS);
  saveState(state);
  currentState = state;
  broadcast({ type: 'STATE_UPDATE', state });
  return result;
}

function addLog(state, agent, text) {
  const time = new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  state.logs.unshift({ time, agent, text });
}

function sortedTasks(state) {
  return state.tasks.slice().sort((a, b) => (a.order || 0) - (b.order || 0));
}

function renumber(state) {
  state.tasks.sort((a, b) => (a.order || 0) - (b.order || 0));
  state.tasks.forEach((t, i) => { t.order = i + 1; });
}

function readBody(req, res, onJson) {
  let body = '';
  req.on('data', chunk => {
    body += chunk;
    if (body.length > MAX_BODY) req.destroy();
  });
  req.on('end', () => {
    try {
      onJson(JSON.parse(body || '{}'));
    } catch (e) {
      sendJson(res, 400, { error: e.message });
    }
  });
}

function sendJson(res, code, obj) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(obj));
}

function newTask(taskData, order) {
  return {
    id: taskData.id || `task_${Date.now()}`,
    title: taskData.title || 'Yeni Görev',
    description: taskData.description || '',
    agent: taskData.agent || 'unassigned',
    priority: taskData.priority || 'MEDIUM',
    status: taskData.status || 'TODO',
    progress: taskData.progress || 0,
    order,
    files: taskData.files || [],
    updatedAt: new Date().toISOString()
  };
}

// HTTP Sunucusu
const server = http.createServer((req, res) => {
  let reqPath = req.url.split('?')[0];
  if (reqPath === '/') reqPath = '/index.html';

  // API endpointleri
  if (reqPath === '/api/state' && req.method === 'GET') {
    currentState = loadState();
    currentState.health = health;
    return sendJson(res, 200, currentState);
  }

  if (reqPath === '/api/health' && req.method === 'GET') {
    return sendJson(res, 200, health);
  }

  // GET /api/tasks
  if (reqPath === '/api/tasks' && req.method === 'GET') {
    return sendJson(res, 200, sortedTasks(loadState()));
  }

  // POST /api/tasks (Ekle veya Güncelle) — ajanlar ilerlemeyi buradan bildirir
  if (reqPath === '/api/tasks' && req.method === 'POST') {
    return readBody(req, res, (taskData) => {
      const tasks = mutate((state) => {
        const existing = state.tasks.find(t => t.id === taskData.id);
        if (existing) {
          Object.assign(existing, taskData, { updatedAt: new Date().toISOString() });
          if (existing.progress >= 100 && existing.status === 'IN_PROGRESS') existing.status = 'COMPLETED';
          addLog(state, existing.agent || 'Sistem', `Görev güncellendi: "${existing.title}" [${existing.status}, %${existing.progress || 0}]`);
        } else {
          const order = state.tasks.length > 0 ? Math.max(...state.tasks.map(t => t.order || 0)) + 1 : 1;
          const t = newTask(taskData, order);
          state.tasks.push(t);
          addLog(state, t.agent, `Yeni görev eklendi: "${t.title}" [${t.priority}]`);
        }
        return state.tasks;
      });
      sendJson(res, 200, { ok: true, tasks });
    });
  }

  // POST /api/tasks/reorder (Öncelik / Sıra Değiştirme)
  if (reqPath === '/api/tasks/reorder' && req.method === 'POST') {
    return readBody(req, res, ({ taskId, direction }) => {
      let ok = false;
      const tasks = mutate((state) => { ok = reorderTask(state, taskId, direction); return state.tasks; });
      if (ok) sendJson(res, 200, { ok: true, tasks });
      else sendJson(res, 404, { error: 'Task not found or already at boundary' });
    });
  }

  // POST /api/log
  if (reqPath === '/api/log' && req.method === 'POST') {
    return readBody(req, res, (data) => {
      mutate((state) => addLog(state, data.agent || 'Sistem', data.text || ''));
      sendJson(res, 200, { ok: true });
    });
  }

  // POST /api/agent — gerçek token/maliyet ve durum bildirimi
  if (reqPath === '/api/agent' && req.method === 'POST') {
    return readBody(req, res, (data) => {
      const { key, status, speech, tokens, cost, activity, statusText } = data;
      mutate((state) => {
        const ag = state.agents[key];
        if (!ag) return;
        if (status !== undefined) ag.status = status;
        if (speech !== undefined) ag.speech = speech;
        if (activity !== undefined) ag.activity = activity;
        if (statusText !== undefined) ag.statusText = statusText;
        if (tokens !== undefined) ag.tokens = (ag.tokens || 0) + tokens;
        if (cost !== undefined) ag.cost = Number(((ag.cost || 0) + cost).toFixed(5));
      });
      sendJson(res, 200, { ok: true });
    });
  }

  // Oyunun assets klasöründen görsel sunma (ör: /assets/...)
  if (reqPath.startsWith('/assets/')) {
    const assetsRoot = path.join(ROOT, 'client', 'public');
    const assetPath = path.join(assetsRoot, reqPath);
    if (assetPath.startsWith(assetsRoot) && fs.existsSync(assetPath)) {
      const ext = path.extname(assetPath).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
      fs.createReadStream(assetPath).pipe(res);
      return;
    }
  }

  const filePath = path.join(PUBLIC_DIR, reqPath);
  if (filePath.startsWith(PUBLIC_DIR) && fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'text/plain' });
    fs.createReadStream(filePath).pipe(res);
  } else {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('404 Not Found');
  }
});

// WebSocket Sunucusu
const wss = new WebSocketServer({ server });

function broadcast(msg) {
  const data = JSON.stringify(msg);
  wss.clients.forEach(client => {
    if (client.readyState === 1) client.send(data);
  });
}

wss.on('connection', (ws) => {
  currentState = loadState();
  currentState.health = health;
  ws.send(JSON.stringify({ type: 'INIT', state: currentState }));

  ws.on('message', (raw) => {
    try {
      handleClientAction(JSON.parse(raw));
    } catch (e) {
      console.error('Mesaj işleme hatası:', e.message);
    }
  });
});

// Görev sıralama yardımcısı
function reorderTask(state, taskId, direction) {
  if (state.tasks.length === 0) return false;
  renumber(state);
  const idx = state.tasks.findIndex(t => t.id === taskId);
  if (idx === -1) return false;
  const swapIdx = direction === 'UP' ? idx - 1 : direction === 'DOWN' ? idx + 1 : -1;
  if (swapIdx < 0 || swapIdx >= state.tasks.length) return false;
  const tmp = state.tasks[swapIdx].order;
  state.tasks[swapIdx].order = state.tasks[idx].order;
  state.tasks[idx].order = tmp;
  renumber(state);
  return true;
}

// Ajan aksiyonlarını işlet
function handleClientAction(msg) {
  if (msg.action === 'REORDER_TASKS') {
    mutate((state) => {
      if (reorderTask(state, msg.taskId, msg.direction)) {
        const task = state.tasks.find(t => t.id === msg.taskId);
        addLog(state, 'Kullanıcı', `Görev sırası değiştirildi: "${task ? task.title : 'Görev'}" [${msg.direction === 'UP' ? '▲ Yukarı' : '▼ Aşağı'}]`);
      }
    });
  }

  else if (msg.action === 'UPDATE_TASK') {
    mutate((state) => {
      const taskData = msg.task || {};
      const existing = state.tasks.find(t => t.id === taskData.id);
      if (!existing) return;
      Object.assign(existing, taskData, { updatedAt: new Date().toISOString() });
      addLog(state, existing.agent || 'Kullanıcı', `Görev güncellendi: "${existing.title}" [Öncelik: ${existing.priority}, Durum: ${existing.status}]`);
    });
  }

  else if (msg.action === 'REVISE_TASK') {
    mutate((state) => {
      const { taskId, revisionNote, newAgent, newPriority, newProgress } = msg;
      const task = state.tasks.find(t => t.id === taskId);
      if (!task) return;
      // Revizyon görevi yeniden sıraya koyar; ajan başladığında IN_PROGRESS yapar
      task.status = 'TODO';
      task.progress = typeof newProgress === 'number' ? newProgress : 0;
      if (newAgent) task.agent = newAgent;
      if (newPriority) task.priority = newPriority;

      const timeStr = new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
      task.description = (task.description || '') + `\n[⚠️ REVİZYON NOTU - ${timeStr}]: ${revisionNote || ''}`;
      task.updatedAt = new Date().toISOString();

      // Görevi en tepeye taşı
      task.order = 0;
      renumber(state);

      const ag = state.agents[task.agent];
      if (ag) ag.speech = `Revizyon geldi: "${task.title}". Not: "${String(revisionNote || '').slice(0, 45)}"`;
      addLog(state, 'Kullanıcı', `🔁 [REVİZYON]: "${task.title}" → ${String(task.agent).toUpperCase()}. Not: "${revisionNote || ''}"`);
    });
  }

  else if (msg.action === 'ADD_TASK') {
    mutate((state) => {
      const t = newTask(msg.task || {}, 0); // En tepeye ekle
      state.tasks.unshift(t);
      renumber(state);
      addLog(state, 'Kullanıcı', `➕ Yeni görev eklendi: "${t.title}" [Ajan: ${t.agent}, Öncelik: ${t.priority}]`);
    });
  }

  else if (msg.action === 'DELETE_TASK') {
    mutate((state) => {
      const idx = state.tasks.findIndex(t => t.id === msg.taskId);
      if (idx === -1) return;
      const removed = state.tasks.splice(idx, 1)[0];
      renumber(state);
      addLog(state, 'Kullanıcı', `🗑️ Görev silindi: "${removed.title}"`);
    });
  }

  else if (msg.action === 'APPROVE_TASKS') {
    mutate((state) => {
      state.status = 'IN_PROGRESS';
      state.approvalNeeded = false;
      const todo = sortedTasks(state).filter(t => t.status === 'TODO');
      addLog(state, 'Kullanıcı', `Görev planı onaylandı (${todo.length} görev sırada).`);
      for (const t of todo) {
        addLog(state, 'NVIDIA', `"${t.title}" → ${t.agent && t.agent !== 'unassigned' ? t.agent : 'ATANMAMIŞ'}`);
      }
    });
  }

  else if (msg.action === 'TOGGLE_CLAUDE') {
    mutate((state) => {
      const c = state.agents.claude;
      if (!c) return;
      const wake = c.status === 'sleeping';
      c.status = wake ? 'active' : 'sleeping';
      c.enabled = wake;
      c.targetX = 960;
      c.targetY = wake ? 395 : 480;
      c.speech = wake ? 'Masamdayım, görev bekliyorum.' : 'Zzz... (şalter kapalı)';
      addLog(state, 'Claude', wake ? 'Şalter açıldı: Claude görev alabilir.' : 'Şalter kapatıldı: Claude görev almıyor.');
    });
  }

  else if (msg.action === 'TEST_CODE') {
    runTests();
  }

  else if (msg.action === 'STOP_ALL') {
    if (testProc) testProc.kill();
    mutate((state) => {
      state.status = 'PAUSED';
      addLog(state, 'Sistem', '⚠️ Kullanıcı stüdyoyu durdurdu. Devam etmek için onaylayın.');
    });
  }
}

// =========================================================================
// GERÇEK TEST ÇALIŞTIRMA
// =========================================================================
let testProc = null;

function runTests() {
  if (testProc) return;
  mutate((state) => {
    const ds = state.agents.deepseek;
    if (ds) {
      ds.targetX = 140;
      ds.targetY = 220; // Sunucu kabinine yürür
      ds.status = 'testing';
      ds.testStatus = 'running';
      ds.speech = `Testler çalışıyor: ${TEST_CMD}`;
    }
    addLog(state, 'Sistem', `🧪 Test başlatıldı: ${TEST_CMD}`);
  });

  let output = '';
  const started = Date.now();
  testProc = spawn(TEST_CMD, { cwd: ROOT, shell: true, windowsHide: true });
  const timer = setTimeout(() => { if (testProc) testProc.kill(); }, TEST_TIMEOUT_MS);
  testProc.stdout.on('data', d => { output += d; });
  testProc.stderr.on('data', d => { output += d; });
  testProc.on('close', (code) => {
    clearTimeout(timer);
    testProc = null;
    // ANSI renk kodlarını temizle, vitest özet satırını bul
    const clean = output.replace(/\x1b\[[0-9;]*m/g, '');
    const summary = (clean.match(/^\s*Tests\s+.+$/m) || [''])[0].trim() || `çıkış kodu ${code}`;
    const pass = code === 0;
    const secs = Math.round((Date.now() - started) / 1000);
    mutate((state) => {
      const ds = state.agents.deepseek;
      if (ds) {
        ds.testStatus = pass ? 'pass' : 'fail';
        ds.speech = pass ? `✅ Testler geçti: ${summary}` : `❌ Testler başarısız: ${summary}`;
        ds.targetX = 220;
        ds.targetY = 220;
      }
      addLog(state, 'Sistem', `${pass ? '✅' : '❌'} Test sonucu (${secs} sn): ${summary}`);
    });
  });
}

// =========================================================================
// SAĞLIK KONTROLÜ: servis portları gerçekten açık mı?
// =========================================================================
function probePort(port, host) {
  return new Promise((resolve) => {
    const sock = net.createConnection({ port, host });
    const done = (up) => { sock.destroy(); resolve(up); };
    sock.setTimeout(800, () => done(false));
    sock.once('connect', () => done(true));
    sock.once('error', () => done(false));
  });
}

async function checkHealth() {
  const next = {};
  for (const s of SERVICES) {
    const up = (await probePort(s.port, '127.0.0.1')) || (await probePort(s.port, '::1'));
    next[s.key] = { name: s.name, port: s.port, up, checkedAt: new Date().toISOString() };
  }
  const changed = SERVICES.filter(s => !health[s.key] || health[s.key].up !== next[s.key].up);
  const first = Object.keys(health).length === 0;
  health = next;
  if (changed.length > 0) {
    mutate((state) => {
      if (first) return;
      for (const s of changed) {
        addLog(state, 'Sistem', `${next[s.key].up ? '🟢' : '🔴'} ${s.name} (port ${s.port}) ${next[s.key].up ? 'açıldı' : 'kapandı'}`);
      }
    });
  }
}

// =========================================================================
// MÜDÜR (NVIDIA): Ajan durumlarını görevlerden TÜRETİR. İlerleme uydurmaz,
// görev atamaz/çalmaz. İlerlemeyi yalnızca ajanlar (API) veya kullanıcı değiştirir.
// =========================================================================
let patrolStep = 0;
const PATROL_POINTS = [
  { x: 960, y: 250 },
  { x: 340, y: 220 },
  { x: 680, y: 220 },
  { x: 1250, y: 220 },
  { x: 960, y: 250 }
];

function deriveAgents(state) {
  const tasks = sortedTasks(state);
  const paused = state.status === 'PAUSED';

  for (const [key, ag] of Object.entries(state.agents)) {
    if (key === MANAGER_KEY) continue;
    if (key === 'claude' && ag.status === 'sleeping') continue;

    const mine = tasks.filter(t => t.agent === key);
    const active = mine.find(t => t.status === 'IN_PROGRESS');
    const queued = mine.filter(t => t.status === 'TODO');
    const svc = AGENT_SERVICE[key] && health[AGENT_SERVICE[key]];
    const testing = key === 'deepseek' && ag.testStatus === 'running';
    if (testing) continue;

    if (paused) {
      ag.status = 'idle';
      ag.statusText = 'Durduruldu';
      ag.activity = active ? `Duraklatıldı: ${active.title}` : 'Durduruldu';
    } else if (active) {
      ag.status = WORKING_STATUS[key] || 'building';
      ag.activity = active.title;
      ag.statusText = svc && !svc.up ? `⚠️ ${svc.name} kapalı (port ${svc.port})` : `Çalışıyor (%${active.progress || 0})`;
      ag.speech = `"${active.title}" (%${active.progress || 0})`;
    } else if (queued.length > 0) {
      ag.status = 'idle';
      ag.activity = `Sırada: ${queued[0].title}`;
      ag.statusText = `${queued.length} görev başlatılmayı bekliyor`;
      ag.speech = `Sıradaki işim: "${queued[0].title}"`;
    } else {
      ag.status = 'idle';
      ag.activity = 'Boşta';
      ag.statusText = 'Boşta / Görev yok';
      ag.speech = 'Atanmış görevim yok.';
    }
  }

  const mgr = state.agents[MANAGER_KEY];
  if (!mgr) return;
  const inProgress = tasks.filter(t => t.status === 'IN_PROGRESS').length;
  const todo = tasks.filter(t => t.status === 'TODO').length;
  const unassigned = tasks.filter(t => (t.status === 'TODO' || t.status === 'IN_PROGRESS') && (!t.agent || t.agent === 'unassigned' || !state.agents[t.agent])).length;
  const down = Object.values(health).filter(h => !h.up).map(h => h.name);

  if (paused) {
    mgr.status = 'idle';
    mgr.statusText = 'Stüdyo durduruldu';
    mgr.speech = 'Stüdyo durduruldu. Devam için onay bekliyorum.';
  } else if (inProgress + todo === 0) {
    mgr.status = 'idle';
    mgr.statusText = 'Bekleyen görev yok';
    mgr.speech = 'Bekleyen iş yok. Yeni görev bekleniyor.';
    mgr.targetX = 960;
    mgr.targetY = 250;
  } else {
    mgr.status = 'supervising';
    mgr.statusText = `${inProgress} sürüyor / ${todo} sırada${unassigned ? ` / ${unassigned} atanmamış` : ''}`;
    mgr.speech = unassigned
      ? `⚠️ ${unassigned} görevin ajanı yok, lütfen atayın.`
      : `${inProgress} görev sürüyor, ${todo} görev sırada.`;
    patrolStep = (patrolStep + 1) % (PATROL_POINTS.length * 4);
    const p = PATROL_POINTS[Math.floor(patrolStep / 4)];
    mgr.targetX = p.x;
    mgr.targetY = p.y;
  }
  mgr.activity = down.length ? `Kapalı servisler: ${down.join(', ')}` : 'Tüm servisler açık';
}

function supervisorTick() {
  try {
    const state = loadState();
    const before = JSON.stringify(state.agents);
    deriveAgents(state);
    if (JSON.stringify(state.agents) !== before) {
      state.health = health;
      saveState(state);
      currentState = state;
      broadcast({ type: 'STATE_UPDATE', state });
    }
  } catch (err) {
    console.error('[MÜDÜR DENETİM HATASI]:', err.message);
  }
}

server.listen(PORT, HOST, () => {
  console.log(`[AGENT OFFICE] http://localhost:${PORT} (${HOST}) üzerinde çalışıyor.`);
  // Önceki oturumdan yarım kalmış test durumunu temizle
  const s = loadState();
  if (s.agents.deepseek && s.agents.deepseek.testStatus === 'running') {
    s.agents.deepseek.testStatus = 'unknown';
    saveState(s);
  }
  checkHealth().then(supervisorTick);
  setInterval(() => checkHealth().catch(() => {}), 15000);
  setInterval(supervisorTick, 3000);
});
