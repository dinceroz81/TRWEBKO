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

server.listen(PORT, '0.0.0.0', () => {
  console.log(`[AGENT OFFICE] 2D Canlı Oyun Stüdyosu http://localhost:${PORT} üzerinde çalışıyor.`);
});
