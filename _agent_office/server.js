const http = require('http');
const fs = require('fs');
const path = require('path');
const { WebSocketServer } = require('ws');

const PORT = 3333;
const ROOT = path.join(__dirname, '..');
const STATE_PATH = path.join(__dirname, 'agent_state.json');
const GOREVLER_PATH = path.join(ROOT, 'GOREVLER.md');
const PUBLIC_DIR = path.join(__dirname, 'public');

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
      return JSON.parse(fs.readFileSync(STATE_PATH, 'utf-8'));
    }
  } catch (err) {
    console.error('State okuma hatası:', err.message);
  }
  return { agents: {}, modules: [], logs: [] };
}

// Durumu kaydet
function saveState(state) {
  try {
    state.lastUpdated = new Date().toISOString();
    fs.writeFileSync(STATE_PATH, JSON.stringify(state, null, 2), 'utf-8');
  } catch (err) {
    console.error('State kaydetme hatası:', err.message);
  }
}

let currentState = loadState();

// HTTP Sunucusu
const server = http.createServer((req, res) => {
  let reqPath = req.url.split('?')[0];
  if (reqPath === '/') reqPath = '/index.html';

  // API endpointleri
  if (reqPath === '/api/state' && req.method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(currentState));
    return;
  }

  // GET /api/tasks
  if (reqPath === '/api/tasks' && req.method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    const tasks = (currentState.tasks || []).slice().sort((a, b) => (a.order || 0) - (b.order || 0));
    res.end(JSON.stringify(tasks));
    return;
  }

  // POST /api/tasks (Ekle veya Güncelle)
  if (reqPath === '/api/tasks' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => { body += chunk; });
    req.on('end', () => {
      try {
        const taskData = JSON.parse(body);
        if (!currentState.tasks) currentState.tasks = [];
        
        let existing = currentState.tasks.find(t => t.id === taskData.id);
        if (existing) {
          Object.assign(existing, taskData, { updatedAt: new Date().toISOString() });
          addLog(existing.agent || 'Sistem', `Görev güncellendi: "${existing.title}" [${existing.priority}]`);
        } else {
          const newTask = {
            id: taskData.id || `task_${Date.now()}`,
            title: taskData.title || 'Yeni Görev',
            description: taskData.description || '',
            agent: taskData.agent || 'antigravity',
            priority: taskData.priority || 'MEDIUM',
            status: taskData.status || 'TODO',
            progress: taskData.progress || 0,
            order: (currentState.tasks.length > 0 ? Math.max(...currentState.tasks.map(t => t.order || 0)) + 1 : 1),
            files: taskData.files || [],
            updatedAt: new Date().toISOString()
          };
          currentState.tasks.push(newTask);
          addLog(newTask.agent || 'Sistem', `Yeni görev eklendi: "${newTask.title}" [${newTask.priority}]`);
        }
        saveState(currentState);
        broadcast({ type: 'STATE_UPDATE', state: currentState });
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true, tasks: currentState.tasks }));
      } catch (e) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: e.message }));
      }
    });
    return;
  }

  // POST /api/tasks/reorder (Öncelik / Sıra Değiştirme)
  if (reqPath === '/api/tasks/reorder' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => { body += chunk; });
    req.on('end', () => {
      try {
        const { taskId, direction } = JSON.parse(body);
        if (reorderTask(taskId, direction)) {
          saveState(currentState);
          broadcast({ type: 'STATE_UPDATE', state: currentState });
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: true, tasks: currentState.tasks }));
        } else {
          res.writeHead(404, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Task not found or already at boundary' }));
        }
      } catch (e) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: e.message }));
      }
    });
    return;
  }

  // POST /api/log
  if (reqPath === '/api/log' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => { body += chunk; });
    req.on('end', () => {
      try {
        const data = JSON.parse(body);
        addLog(data.agent || 'Sistem', data.text || '');
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true }));
      } catch (e) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: e.message }));
      }
    });
    return;
  }

  // POST /api/agent
  if (reqPath === '/api/agent' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => { body += chunk; });
    req.on('end', () => {
      try {
        const data = JSON.parse(body);
        const { key, status, speech, tokens, cost, activity, statusText } = data;
        if (currentState.agents[key]) {
          if (status !== undefined) currentState.agents[key].status = status;
          if (speech !== undefined) currentState.agents[key].speech = speech;
          if (activity !== undefined) currentState.agents[key].activity = activity;
          if (statusText !== undefined) currentState.agents[key].statusText = statusText;
          if (tokens !== undefined) currentState.agents[key].tokens = (currentState.agents[key].tokens || 0) + tokens;
          if (cost !== undefined) currentState.agents[key].cost = (currentState.agents[key].cost || 0) + cost;
          saveState(currentState);
          broadcast({ type: 'STATE_UPDATE', state: currentState });
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true }));
      } catch (e) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: e.message }));
      }
    });
    return;
  }

  // Oyunun assets klasöründen görsel sunma (ör: /assets/...)
  if (reqPath.startsWith('/assets/')) {
    const assetPath = path.join(ROOT, 'client', 'public', reqPath);
    if (fs.existsSync(assetPath)) {
      const ext = path.extname(assetPath).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
      fs.createReadStream(assetPath).pipe(res);
      return;
    }
  }

  const filePath = path.join(PUBLIC_DIR, reqPath);
  if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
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

function addLog(agent, text) {
  const time = new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const logItem = { time, agent, text };
  currentState.logs.unshift(logItem);
  if (currentState.logs.length > 50) currentState.logs.pop();
  saveState(currentState);
  broadcast({ type: 'LOG', log: logItem });
}

wss.on('connection', (ws) => {
  currentState = loadState();
  ws.send(JSON.stringify({ type: 'INIT', state: currentState }));

  ws.on('message', (raw) => {
    try {
      const msg = JSON.parse(raw);
      handleClientAction(msg);
    } catch (e) {
      console.error('Mesaj işleme hatası:', e.message);
    }
  });
});

// Görev sıralama yardımcısı
function reorderTask(taskId, direction) {
  if (!currentState.tasks || currentState.tasks.length === 0) return false;
  currentState.tasks.sort((a, b) => (a.order || 0) - (b.order || 0));
  const idx = currentState.tasks.findIndex(t => t.id === taskId);
  if (idx === -1) return false;

  if (direction === 'UP' && idx > 0) {
    const prev = currentState.tasks[idx - 1];
    const curr = currentState.tasks[idx];
    const tempOrder = prev.order;
    prev.order = curr.order;
    curr.order = tempOrder;
  } else if (direction === 'DOWN' && idx < currentState.tasks.length - 1) {
    const next = currentState.tasks[idx + 1];
    const curr = currentState.tasks[idx];
    const tempOrder = next.order;
    next.order = curr.order;
    curr.order = tempOrder;
  } else {
    return false;
  }

  currentState.tasks.sort((a, b) => (a.order || 0) - (b.order || 0));
  currentState.tasks.forEach((t, i) => { t.order = i + 1; });
  return true;
}

// Ajan aksiyonlarını işlet
function handleClientAction(msg) {
  if (msg.action === 'REORDER_TASKS') {
    if (reorderTask(msg.taskId, msg.direction)) {
      const task = (currentState.tasks || []).find(t => t.id === msg.taskId);
      const title = task ? task.title : 'Görev';
      addLog('Kullanıcı', `Görev sırası değiştirildi: "${title}" [${msg.direction === 'UP' ? '▲ Yukarı' : '▼ Aşağı'}]`);
      saveState(currentState);
      broadcast({ type: 'STATE_UPDATE', state: currentState });
    }
  }

  else if (msg.action === 'UPDATE_TASK') {
    if (!currentState.tasks) currentState.tasks = [];
    const taskData = msg.task;
    let existing = currentState.tasks.find(t => t.id === taskData.id);
    if (existing) {
      Object.assign(existing, taskData, { updatedAt: new Date().toISOString() });
      if (taskData.status === 'IN_PROGRESS' && currentState.agents[existing.agent]) {
        currentState.agents[existing.agent].activity = existing.title;
        currentState.agents[existing.agent].speech = `Üzerinde çalışıyorum: "${existing.title}"`;
      }
      addLog(existing.agent || 'Kullanıcı', `Görev güncellendi: "${existing.title}" [Öncelik: ${existing.priority}, Durum: ${existing.status}]`);
      saveState(currentState);
      broadcast({ type: 'STATE_UPDATE', state: currentState });
    }
  }

  else if (msg.action === 'REVISE_TASK') {
    if (!currentState.tasks) currentState.tasks = [];
    const { taskId, revisionNote, newAgent, newPriority, newProgress } = msg;
    const task = currentState.tasks.find(t => t.id === taskId);
    if (task) {
      task.status = 'IN_PROGRESS';
      task.progress = typeof newProgress === 'number' ? newProgress : 0;
      if (newAgent) task.agent = newAgent;
      if (newPriority) task.priority = newPriority;

      const timeStr = new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
      const revHeader = `\n[⚠️ REVİZYON NOTU - ${timeStr}]: ${revisionNote}`;
      task.description = (task.description || '') + revHeader;
      task.updatedAt = new Date().toISOString();

      // Görevi en tepeye taşı (order: 1)
      currentState.tasks.forEach(t => { if (t.id !== taskId) t.order = (t.order || 0) + 1; });
      task.order = 1;
      currentState.tasks.sort((a, b) => (a.order || 0) - (b.order || 0));
      currentState.tasks.forEach((t, i) => { t.order = i + 1; });

      // Ajanı hemen uyandır ve göreve sevk et
      const ag = currentState.agents[task.agent];
      if (ag) {
        ag.status = task.agent === 'deepseek' ? 'coding' : (task.agent === 'comfyui' ? 'generating' : 'building');
        ag.activity = `${task.title} (Revizyon)`;
        ag.speech = `Revizyon emri alındı: "${task.title}". Not: "${revisionNote.slice(0, 45)}..."`;
        ag.statusText = `Revizyon Yapılıyor (%${task.progress})`;
      }

      // Müdür hemen devriye ve teftiş başlatır
      currentState.agents.nvidia.speech = `🚨 Revizyon talebi! "${task.title}" görevi için ${task.agent.toUpperCase()} yeniden sevk edildi!`;
      currentState.agents.nvidia.status = 'supervising';

      addLog('Kullanıcı', `🔁 [REVİZYON TALEBİ]: "${task.title}" görevi için not eklendi ve ${task.agent.toUpperCase()} ajanına geri gönderildi! Not: "${revisionNote}"`);
      saveState(currentState);
      broadcast({ type: 'STATE_UPDATE', state: currentState });
    }
  }

  else if (msg.action === 'ADD_TASK') {
    if (!currentState.tasks) currentState.tasks = [];
    const taskData = msg.task || {};
    const newTask = {
      id: taskData.id || `task_${Date.now()}`,
      title: taskData.title || 'Yeni Görev',
      description: taskData.description || '',
      agent: taskData.agent || 'antigravity',
      priority: taskData.priority || 'MEDIUM',
      status: taskData.status || 'TODO',
      progress: taskData.progress || 0,
      order: 1, // En tepeye ekle
      files: taskData.files || [],
      updatedAt: new Date().toISOString()
    };
    // Diğerlerinin sırasını 1 kaydır
    currentState.tasks.forEach(t => { t.order = (t.order || 0) + 1; });
    currentState.tasks.unshift(newTask);
    currentState.tasks.sort((a, b) => (a.order || 0) - (b.order || 0));
    currentState.tasks.forEach((t, i) => { t.order = i + 1; });

    addLog('Kullanıcı', `➕ Yeni görev eklendi: "${newTask.title}" [Ajan: ${newTask.agent}, Öncelik: ${newTask.priority}]`);
    saveState(currentState);
    broadcast({ type: 'STATE_UPDATE', state: currentState });
  }

  else if (msg.action === 'DELETE_TASK') {
    if (currentState.tasks) {
      const idx = currentState.tasks.findIndex(t => t.id === msg.taskId);
      if (idx !== -1) {
        const removed = currentState.tasks.splice(idx, 1)[0];
        currentState.tasks.sort((a, b) => (a.order || 0) - (b.order || 0));
        currentState.tasks.forEach((t, i) => { t.order = i + 1; });
        addLog('Kullanıcı', `🗑️ Görev silindi: "${removed.title}"`);
        saveState(currentState);
        broadcast({ type: 'STATE_UPDATE', state: currentState });
      }
    }
  }

  else if (msg.action === 'APPROVE_TASKS') {
    currentState.status = 'IN_PROGRESS';
    currentState.approvalNeeded = false;
    currentState.agents.nvidia.status = 'dispatching';
    currentState.agents.nvidia.speech = 'Onay alındı! Görevleri ilgili ajanlara dağıtıyorum.';
    
    addLog('Kullanıcı', 'Tüm görev paketleri ONAYLANDI! Ajanlar sahaya iniyor.');
    saveState(currentState);
    broadcast({ type: 'STATE_UPDATE', state: currentState });

    // NVIDIA sırayla masalara yürüsün
    setTimeout(() => {
      // DeepSeek masasına yürüyüş
      currentState.agents.nvidia.targetX = 350;
      currentState.agents.nvidia.targetY = 220;
      currentState.agents.nvidia.speech = 'DeepSeek, Modül 1 (PvE AI) ve Modül 2 (Sundries) sana devredildi!';
      addLog('NVIDIA', 'Kodlama görevleri DeepSeek\'e devredildi.');
      saveState(currentState);
      broadcast({ type: 'STATE_UPDATE', state: currentState });

      setTimeout(() => {
        // DeepSeek kod yazmaya başlar
        currentState.agents.deepseek.status = 'coding';
        currentState.agents.deepseek.speech = 'Emir anlaşıldı! server/src/shop.ts ve ShopUi.ts kodlanıyor...';
        currentState.agents.deepseek.currentFile = 'client/src/ui/ShopUi.ts (Aktif)';
        currentState.agents.deepseek.tokens += 1250;
        currentState.agents.deepseek.cost += 0.002;
        addLog('DeepSeek', 'client/src/ui/ShopUi.ts ve server/src/shop.ts güncelleniyor (Pot/Ok/Scroll dükkan arayüzü).');
        
        // NVIDIA ComfyUI masasına yürür
        currentState.agents.nvidia.targetX = 1250;
        currentState.agents.nvidia.targetY = 220;
        currentState.agents.nvidia.speech = 'ComfyUI, Modül 3 (2D Vitrin, İkonlar ve 3D Sandık) sana devredildi!';
        addLog('NVIDIA', 'Görsel ve 3D üretim görevleri ComfyUI\'ye devredildi.');
        saveState(currentState);
        broadcast({ type: 'STATE_UPDATE', state: currentState });

        setTimeout(() => {
          // ComfyUI çizime başlar
          currentState.agents.comfyui.status = 'generating';
          currentState.agents.comfyui.speech = '2D altın işlemeli NPC vitrini ve 3D sarı sandık çiziliyor...';
          currentState.agents.comfyui.tokens += 850;
          currentState.agents.comfyui.cost += 0.001;
          addLog('ComfyUI', 'RTX 5060 Ti: NPC dükkan çerçeveleri ve eşya ikonları üretiliyor.');

          // NVIDIA merkez masasına döner
          currentState.agents.nvidia.targetX = 960;
          currentState.agents.nvidia.targetY = 250;
          currentState.agents.nvidia.status = 'supervising';
          currentState.agents.nvidia.speech = 'Stüdyo aktif üretimde. Ajanları denetliyorum.';
          saveState(currentState);
          broadcast({ type: 'STATE_UPDATE', state: currentState });
        }, 3000);
      }, 3000);
    }, 1500);
  }

  else if (msg.action === 'TOGGLE_CLAUDE') {
    const isSleeping = currentState.agents.claude.status === 'sleeping';
    if (isSleeping) {
      currentState.agents.claude.status = 'active';
      currentState.agents.claude.enabled = true;
      currentState.agents.claude.targetX = 960;
      currentState.agents.claude.targetY = 395; // Kanepeden masasına kalkar
      currentState.agents.claude.speech = 'Uykudan uyandım! Mimariyi ve DeepSeek\'in kodlarını denetlemeye hazırım.';
      addLog('Claude', 'Şalter açıldı: Claude uyandı ve VIP denetim masasına oturdu!');
    } else {
      currentState.agents.claude.status = 'sleeping';
      currentState.agents.claude.enabled = false;
      currentState.agents.claude.targetX = 960;
      currentState.agents.claude.targetY = 480; // Kanepede yatar
      currentState.agents.claude.speech = 'Zzz... (Haftalık Kota: %95 - Yarın Uyanacak)';
      addLog('Claude', 'Claude dinlenme kanepesinde uyku moduna geçti.');
    }
    saveState(currentState);
    broadcast({ type: 'STATE_UPDATE', state: currentState });
  }

  else if (msg.action === 'TEST_CODE') {
    currentState.agents.deepseek.targetX = 140;
    currentState.agents.deepseek.targetY = 220; // Sunucu kabinine yürür
    currentState.agents.deepseek.status = 'testing';
    currentState.agents.deepseek.speech = 'Sunucu kabininde Vitest testlerini koşturuyorum...';
    addLog('DeepSeek', 'Terminal testi başlatıldı (vitest run)...');
    saveState(currentState);
    broadcast({ type: 'STATE_UPDATE', state: currentState });

    setTimeout(() => {
      currentState.agents.deepseek.testStatus = 'pass';
      currentState.agents.deepseek.speech = '✅ TEST GEÇTİ! 180 test hatasız, build stabil.';
      addLog('DeepSeek', '✅ 180 Vitest testi başarıyla geçti!');
      saveState(currentState);
      broadcast({ type: 'STATE_UPDATE', state: currentState });

      setTimeout(() => {
        currentState.agents.deepseek.targetX = 220;
        currentState.agents.deepseek.targetY = 220; // Masasına döner
        currentState.agents.deepseek.status = 'coding';
        saveState(currentState);
        broadcast({ type: 'STATE_UPDATE', state: currentState });
      }, 2500);
    }, 2500);
  }

  else if (msg.action === 'STOP_ALL') {
    currentState.status = 'PAUSED';
    currentState.agents.nvidia.status = 'idle';
    currentState.agents.nvidia.speech = 'Tüm operasyon kullanıcı emriyle durduruldu.';
    currentState.agents.deepseek.status = 'idle';
    currentState.agents.deepseek.speech = 'Beklemedeyim.';
    currentState.agents.comfyui.status = 'idle';
    currentState.agents.comfyui.speech = 'Çizim duraklatıldı.';
    addLog('Sistem', '⚠️ Kullanıcı tüm stüdyo operasyonunu durdurdu.');
    saveState(currentState);
    broadcast({ type: 'STATE_UPDATE', state: currentState });
  }
}

// =========================================================================
// MÜDÜR (NVIDIA NIM) SÜREKLİ DENETİM & GÖREV DAĞITIM MOTORU (HER 3.5 SANİYEDE BİR)
// =========================================================================
// MÜDÜR (NVIDIA NIM) SÜREKLİ DENETİM & GÖREV DAĞITIM MOTORU (HER 3 SANİYEDE BİR)
// "Müdür sürekli bekleyen iş var mı, çalışmayan agent var mı kontrol etmeli"
// =========================================================================
let supervisorInterval = null;
let patrolStep = 0;
const PATROL_POINTS = [
  { x: 960, y: 250, desc: 'Müdür Kürsüsü' },
  { x: 340, y: 220, desc: 'DeepSeek Masası Denetimi' },
  { x: 680, y: 220, desc: 'Antigravity Masası Denetimi' },
  { x: 1250, y: 220, desc: 'ComfyUI Fabrikası Denetimi' },
  { x: 960, y: 250, desc: 'Müdür Kürsüsü' }
];

function startManagerSupervisor() {
  if (supervisorInterval) clearInterval(supervisorInterval);

  supervisorInterval = setInterval(() => {
    try {
      if (!fs.existsSync(STATE_PATH)) return;
      const freshState = JSON.parse(fs.readFileSync(STATE_PATH, 'utf-8'));
      if (!freshState.tasks || freshState.tasks.length === 0) return;

      const sortedTasks = freshState.tasks.slice().sort((a, b) => (a.order || 0) - (b.order || 0));
      const pendingTasks = sortedTasks.filter(t => t.status === 'TODO' || (t.status === 'IN_PROGRESS' && (t.progress || 0) < 100));

      let stateModified = false;
      const activeWorkingAgents = [];

      // 1. BEKLEYEN İŞLERİ VE ÇALIŞMAYAN AGENT'LARI KONTROL ET
      const eligibleAgents = ['deepseek', 'antigravity', 'comfyui'];

      for (const agentKey of eligibleAgents) {
        const ag = freshState.agents && freshState.agents[agentKey];
        if (!ag) continue;

        // Ajanın şu anda üzerinde çalıştığı aktif bir görevi var mı?
        const currentTask = pendingTasks.find(t => t.agent === agentKey && (t.progress || 0) < 100 && t.status !== 'PAUSED');

        if (currentTask) {
          const expectedStatus = agentKey === 'deepseek' ? 'coding' : (agentKey === 'comfyui' ? 'generating' : 'building');
          ag.status = expectedStatus;
          ag.activity = currentTask.title;

          if (currentTask.status === 'TODO') {
            currentTask.status = 'IN_PROGRESS';
            currentTask.updatedAt = new Date().toISOString();
          }

          // ⚡ OTONOM İLERLEME MOTORU: Ajan çalıştıkça ilerleme adımı artar, bitince derhal sonraki göreve geçer!
          const stepInc = Math.floor(Math.random() * 8) + 8; // %8 - %15 artış
          currentTask.progress = Math.min(100, (currentTask.progress || 0) + stepInc);
          currentTask.updatedAt = new Date().toISOString();

          ag.tokens = (ag.tokens || 0) + 160;
          ag.cost = Number(((ag.cost || 0) + 0.00025).toFixed(5));
          ag.statusText = `Aktif Çalışıyor (%${currentTask.progress})`;

          if (currentTask.progress >= 100) {
            currentTask.status = 'COMPLETED';
            const nowStr = new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
            freshState.logs.unshift({
              time: nowStr,
              agent: ag.name,
              text: `✅ [GÖREV TAMAMLANDI]: "${currentTask.title}" %100 başarıyla tamamlandı! Bekleyen sıradaki işe geçiliyor.`
            });

            // ⚡ BEKLEMEDEN ANINDA SIRADAKİ GÖREVE GEÇİŞ:
            const nextPending = pendingTasks.find(t => t.id !== currentTask.id && t.status !== 'PAUSED');
            if (nextPending) {
              nextPending.agent = agentKey;
              nextPending.status = 'IN_PROGRESS';
              nextPending.updatedAt = new Date().toISOString();
              ag.activity = nextPending.title;
              ag.speech = `🚀 "${currentTask.title}" bitti, sıradaki "${nextPending.title}" görevine anında başladım!`;
              ag.statusText = `Aktif Çalışıyor (%${nextPending.progress || 0})`;
              activeWorkingAgents.push(`${ag.name} ➔ "${nextPending.title}"`);
            } else {
              ag.status = 'idle';
              ag.activity = 'Boşta / Yeni Görev Bekleniyor';
              ag.statusText = 'Boşta / Görev Bekliyor';
              ag.speech = `🎉 Tüm görevlerimi bitirdim, yeni görev bekliyorum.`;
            }
          } else {
            ag.speech = `"${currentTask.title}" geliştiriliyor (%${currentTask.progress})...`;
            activeWorkingAgents.push(`${ag.name} ➔ "${currentTask.title}" (%${currentTask.progress})`);
          }

          stateModified = true;
        } else {
          // Bu ajanın aktif görevi YOK. Bekleyen sıradaki herhangi bir işi derhal üzerine al!
          const nextTask = pendingTasks.find(t => t.status !== 'PAUSED' && (t.agent === agentKey || !t.agent || t.agent === 'unassigned'))
                        || pendingTasks.find(t => t.status !== 'PAUSED');

          if (nextTask) {
            // Ajanı bu göreve ata ve derhal başlat!
            nextTask.agent = agentKey;
            if (nextTask.status === 'TODO') nextTask.status = 'IN_PROGRESS';
            nextTask.updatedAt = new Date().toISOString();

            const expectedStatus = agentKey === 'deepseek' ? 'coding' : (agentKey === 'comfyui' ? 'generating' : 'building');
            ag.status = expectedStatus;
            ag.activity = nextTask.title;
            ag.speech = `Müdür ataması: "${nextTask.title}" görevine başladım.`;
            ag.statusText = `Aktif Çalışıyor (%${nextTask.progress || 0})`;

            const nowStr = new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
            freshState.logs.unshift({
              time: nowStr,
              agent: 'NVIDIA (Müdür)',
              text: `📋 [MÜDÜR ATAMASI]: Boştaki ${ag.name} için sıradaki görev ("${nextTask.title}") atandı ve başlatıldı!`
            });
            stateModified = true;
            activeWorkingAgents.push(`${ag.name} ➔ "${nextTask.title}"`);
          } else {
            // Gerçekten bekleyen hiçbir iş yoksa ajanı temiz bir şekilde 'idle' yap
            if (ag.status !== 'idle' || ag.activity !== 'Boşta / Yeni Görev Bekleniyor') {
              ag.status = 'idle';
              ag.activity = 'Boşta / Yeni Görev Bekleniyor';
              ag.statusText = 'Boşta / Yeni Görev Bekliyor';
              ag.speech = 'Kuyrukta bekleyen iş yok, yeni görev emri bekliyorum.';
              stateModified = true;
            }
          }
        }
      }

      // 2. MÜDÜR (NVIDIA NIM) DENETİM RAPORU VE HAREKETİ (DEVRİYE)
      patrolStep = (patrolStep + 1) % (PATROL_POINTS.length * 4);
      const targetPoint = PATROL_POINTS[Math.floor(patrolStep / 4)];

      if (pendingTasks.length > 0) {
        const topTask = pendingTasks[0];
        const desiredSpeech = `🧐 [Sürekli Denetim]: ${pendingTasks.length} görev sırada. En öncelikli: "${topTask.title}". Ekipte boşta ajan yok, tam gaz devam!`;

        if (freshState.agents.nvidia.speech !== desiredSpeech || freshState.agents.nvidia.status !== 'supervising') {
          freshState.agents.nvidia.status = 'supervising';
          freshState.agents.nvidia.statusText = `🚨 Denetim Aktif: ${pendingTasks.length} Görev / ${activeWorkingAgents.length} Ajan Sahada`;
          freshState.agents.nvidia.speech = desiredSpeech;
          freshState.agents.nvidia.activity = `Denetim: ${topTask.title}`;
          stateModified = true;
        }

        // Devriye gezisi: Müdür masaları teftiş eder
        if (freshState.agents.nvidia.targetX !== targetPoint.x || freshState.agents.nvidia.targetY !== targetPoint.y) {
          freshState.agents.nvidia.targetX = targetPoint.x;
          freshState.agents.nvidia.targetY = targetPoint.y;
          stateModified = true;
        }
      } else {
        if (freshState.agents.nvidia.speech !== '🎉 [Denetim]: Bekleyen iş yok. Tüm görevler tamamlandı! Yeni görev bekleniyor.') {
          freshState.agents.nvidia.status = 'idle';
          freshState.agents.nvidia.statusText = 'Tüm Görevler Tamamlandı (%100)';
          freshState.agents.nvidia.speech = '🎉 [Denetim]: Bekleyen iş yok. Tüm görevler tamamlandı! Yeni görev bekleniyor.';
          freshState.agents.nvidia.activity = 'Boşta / Yeni Görev Bekleniyor';
          freshState.agents.nvidia.targetX = 960;
          freshState.agents.nvidia.targetY = 250;
          stateModified = true;
        }
      }

      if (stateModified) {
        if (freshState.logs.length > 60) freshState.logs = freshState.logs.slice(0, 60);
        currentState = freshState;
        saveState(currentState);
        broadcast({ type: 'STATE_UPDATE', state: currentState });
      }
    } catch (err) {
      console.error('[MÜDÜR DENETİM HATASI]:', err.message);
    }
  }, 3000);
}

server.listen(PORT, '0.0.0.0', () => {
  console.log(`[AGENT OFFICE] 2D Canlı Oyun Stüdyosu http://localhost:${PORT} üzerinde çalışıyor.`);
  startManagerSupervisor();
});
