// TRWEBKO 2D Oyun Stüdyosu (Agent Office) - Canvas & WebSocket Motoru

const canvas = document.getElementById('officeCanvas');
const ctx = canvas.getContext('2d');

// Ses Efektleri Motoru (Web Audio)
const AudioContext = window.AudioContext || window.webkitAudioContext;
let audioCtx = null;
function playBeep(freq = 440, type = 'sine', duration = 0.1) {
  try {
    if (!audioCtx) audioCtx = new AudioContext();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.05, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + duration);
  } catch (e) {}
}

function playApprovalChime() {
  playBeep(523.25, 'triangle', 0.12);
  setTimeout(() => playBeep(659.25, 'triangle', 0.15), 100);
  setTimeout(() => playBeep(783.99, 'triangle', 0.25), 200);
  setTimeout(() => playBeep(1046.50, 'square', 0.4), 300);
}

// Global Durum
let state = {
  status: 'IN_PROGRESS',
  approvalNeeded: false,
  agents: {
    nvidia: { x: 960, y: 250, targetX: 960, targetY: 250, speech: 'Bağlanıyor...', status: 'idle', color: '#76b900' },
    antigravity: { x: 600, y: 220, targetX: 600, targetY: 220, speech: 'Bağlanıyor...', status: 'idle', color: '#06b6d4' },
    deepseek: { x: 240, y: 220, targetX: 240, targetY: 220, speech: 'Bağlanıyor...', status: 'idle', color: '#0078d4' },
    comfyui: { x: 1350, y: 220, targetX: 1350, targetY: 220, speech: 'Bağlanıyor...', status: 'idle', color: '#a855f7' },
    claude: { x: 960, y: 460, targetX: 960, targetY: 460, speech: 'Bağlanıyor...', status: 'sleeping', color: '#f59e0b' }
  },
  logs: []
};

let selectedAgentKey = 'nvidia';
let tick = 0;

// WebSocket Bağlantısı (kopunca artan beklemeyle yeniden bağlanır)
const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
let ws = null;
let wsRetryMs = 1000;

function connectWs() {
  ws = new WebSocket(`${protocol}//${window.location.host}`);

  ws.onopen = () => {
    console.log('WS Bağlandı');
    wsRetryMs = 1000;
  };

  ws.onclose = () => {
    const statusEl = document.getElementById('studio-status');
    if (statusEl) {
      statusEl.textContent = '🔌 BAĞLANTI KOPTU (yeniden deneniyor)';
      statusEl.className = 'val highlight';
    }
    setTimeout(connectWs, wsRetryMs);
    wsRetryMs = Math.min(wsRetryMs * 2, 15000);
  };

  ws.onmessage = (event) => {
    try {
      const data = JSON.parse(event.data);
      if (data.type === 'INIT' || data.type === 'STATE_UPDATE') {
        applyState(data.state);
      } else if (data.type === 'LOG') {
        if (!state.logs) state.logs = [];
        state.logs.unshift(data.log);
        if (state.logs.length > 100) state.logs.pop();
        renderLogsUI();
      }
    } catch (err) {
      console.error('WS mesaj hatası:', err);
    }
  };
}
connectWs();

// Servis sağlık rozetini çiz (sunucunun port yoklamasından)
function renderHealth(health) {
  const el = document.getElementById('services-status');
  if (!el) return;
  el.textContent = '';
  const entries = Object.values(health || {});
  if (entries.length === 0) {
    el.textContent = 'kontrol ediliyor...';
    return;
  }
  entries.forEach((h) => {
    const span = document.createElement('span');
    span.className = `svc-dot ${h.up ? 'up' : 'down'}`;
    span.title = `${h.name} (port ${h.port}): ${h.up ? 'açık' : 'kapalı'}`;
    span.textContent = `${h.up ? '●' : '○'} ${h.name}`;
    el.appendChild(span);
  });
}

function applyState(newState) {
  state = newState;
  if (!state.tasks) state.tasks = [];
  
  // UI Rozetleri & Buton Durumu
  const statusEl = document.getElementById('studio-status');
  const btnApprove = document.getElementById('btn-approve');
  const dialogMsg = document.getElementById('dialog-message');
  const tasksBadge = document.getElementById('tasks-badge');

  const activeTasks = (state.tasks || []).filter(t => t.status === 'IN_PROGRESS');
  if (tasksBadge) {
    tasksBadge.textContent = `${activeTasks.length}/${state.tasks.length}`;
  }

  renderHealth(state.health);

  if (state.approvalNeeded || state.status === 'PAUSED') {
    statusEl.textContent = state.status === 'PAUSED' ? '⏸ DURDURULDU' : '❓ ONAY BEKLENİYOR';
    statusEl.className = 'val highlight';
    if (btnApprove) btnApprove.style.display = 'flex';
  } else {
    statusEl.textContent = activeTasks.length > 0 ? `⚡ ${activeTasks.length} GÖREV SÜRÜYOR` : '● BOŞTA';
    statusEl.className = 'val live';
    if (btnApprove) btnApprove.style.display = 'none';
    if (dialogMsg) {
      if (activeTasks.length > 0) {
        let taskHtml = '<strong style="color:#76b900;">⚡ AKTİF ÖNCELİKLİ GÖREVLER:</strong><br>';
        activeTasks.slice(0, 3).forEach((t, i) => {
          const agIcon = t.agent === 'deepseek' ? '🔵 DeepSeek' : t.agent === 'antigravity' ? '🚀 Gemini (Antigravity)' : t.agent === 'comfyui' ? '🎨 ComfyUI' : t.agent === 'nvidia' ? '🟢 NVIDIA' : '💤 Claude';
          taskHtml += `<strong>${i + 1}. [${agIcon}]:</strong> ${escapeHtml(t.title)} <em>(%${t.progress || 0})</em><br>`;
        });
        taskHtml += '<span style="color:#38bdf8; font-weight:bold;">👉 Öncelikleri yukarı/aşağı taşımak veya görev atamak için üstteki [📋 GÖREV LİSTESİ] butonuna tıklayın.</span>';
        dialogMsg.innerHTML = taskHtml;
      } else {
        dialogMsg.textContent = (state.agents.nvidia && state.agents.nvidia.speech) || 'Şu anda süren görev yok.';
      }
    }
  }

  // Claude Şalteri
  const claudeToggle = document.getElementById('claude-toggle');
  claudeToggle.checked = state.agents.claude && state.agents.claude.status !== 'sleeping';

  // Legend Bar Güncellemeleri
  // Lejant: ajanın sunucudan türetilen gerçek durum metni
  ['nvidia', 'antigravity', 'deepseek', 'comfyui'].forEach((key) => {
    const el = document.getElementById(`legend-status-${key}`);
    const ag = state.agents[key];
    if (el && ag) el.textContent = `● ${ag.statusText || ag.status}`;
  });
  if (state.agents.claude) {
    const isSleeping = state.agents.claude.status === 'sleeping';
    document.getElementById('legend-status-claude').textContent = isSleeping ? '💤 Şalter kapalı' : `● ${state.agents.claude.statusText || 'Aktif'}`;
  }

  // Logları bas
  renderLogsUI();

  // Görev panosu açıksa yeniden çiz
  renderTaskBoard();

  updateInspector(selectedAgentKey);
}

// ==========================================
// 📜 CANLI İŞ AKIŞ LOGLARI VE YAN PANEL YÖNETİMİ
// ==========================================

let currentLogFilter = 'ALL';
let currentLogSearch = '';
let currentSideTab = 'logs'; // 'logs' (varsayılan), 'inspector', 'split'

function switchSideTab(tab) {
  currentSideTab = tab;
  const btnLogs = document.getElementById('tab-btn-logs');
  const btnInsp = document.getElementById('tab-btn-inspector');
  const btnSplit = document.getElementById('tab-btn-split');
  const logsCard = document.getElementById('logs-card');
  const inspCard = document.getElementById('agent-inspector');

  if (btnLogs) btnLogs.classList.toggle('active', tab === 'logs');
  if (btnInsp) btnInsp.classList.toggle('active', tab === 'inspector');
  if (btnSplit) btnSplit.classList.toggle('active', tab === 'split');

  if (tab === 'logs') {
    if (logsCard) logsCard.style.display = 'flex';
    if (inspCard) inspCard.style.display = 'none';
  } else if (tab === 'inspector') {
    if (logsCard) logsCard.style.display = 'none';
    if (inspCard) inspCard.style.display = 'block';
  } else if (tab === 'split') {
    if (logsCard) logsCard.style.display = 'flex';
    if (inspCard) inspCard.style.display = 'block';
  }
  playBeep(520, 'sine', 0.05);
}
window.switchSideTab = switchSideTab;

function toggleSidePanelWidth() {
  const panel = document.getElementById('side-panel');
  const isExpanded = panel.classList.toggle('expanded');
  const icon = document.getElementById('expand-icon');
  const text = document.getElementById('expand-text');
  if (icon) icon.textContent = isExpanded ? '🗗' : '⛶';
  if (text) text.textContent = isExpanded ? 'STANDART' : 'GENİŞLET';
  playBeep(isExpanded ? 640 : 480, 'sine', 0.06);
}
window.toggleSidePanelWidth = toggleSidePanelWidth;

function setLogFilter(filter) {
  currentLogFilter = filter;
  document.querySelectorAll('.log-filter-btn').forEach(btn => {
    btn.classList.toggle('active', btn.getAttribute('data-agent') === filter);
  });
  renderLogsUI();
  playBeep(500, 'sine', 0.05);
}
window.setLogFilter = setLogFilter;

function onLogSearchInput(val) {
  currentLogSearch = (val || '').toLowerCase().trim();
  renderLogsUI();
}
window.onLogSearchInput = onLogSearchInput;

function clearLogsUI() {
  state.logs = [];
  renderLogsUI();
  playBeep(300, 'sawtooth', 0.1);
}
window.clearLogsUI = clearLogsUI;

function renderLogsUI() {
  const logBox = document.getElementById('log-stream');
  if (!logBox) return;

  const logs = state.logs || [];
  const badge = document.getElementById('log-count-badge');
  if (badge) badge.textContent = logs.length;

  let filtered = logs;
  if (currentLogFilter !== 'ALL') {
    const f = currentLogFilter.toLowerCase();
    filtered = filtered.filter(l => {
      const ag = (l.agent || '').toLowerCase().replace(/[^a-z]/g, '');
      return ag.includes(f) || (f === 'kullanici' && (ag.includes('kullan') || ag.includes('user')));
    });
  }

  if (currentLogSearch) {
    filtered = filtered.filter(l => 
      (l.text && l.text.toLowerCase().includes(currentLogSearch)) ||
      (l.agent && l.agent.toLowerCase().includes(currentLogSearch)) ||
      (l.time && l.time.includes(currentLogSearch))
    );
  }

  logBox.innerHTML = '';

  if (filtered.length === 0) {
    logBox.innerHTML = `
      <div style="text-align: center; padding: 48px 16px; color: #64748b; font-size: 13px;">
        <span style="font-size: 28px; display: block; margin-bottom: 8px;">📜</span>
        Filtreye uygun log kaydı bulunamadı.
      </div>
    `;
    return;
  }

  // En yeni loglar en üstte listelenir
  filtered.forEach(log => {
    const entry = document.createElement('div');
    const rawAgent = (log.agent || 'Sistem');
    const agentClean = rawAgent.toLowerCase().replace(/[^a-z0-9]/g, '');
    let agentKey = 'sistem';
    let icon = '⚙️';

    if (agentClean.includes('deepseek')) {
      agentKey = 'deepseek';
      icon = '🔵';
    } else if (agentClean.includes('antigravity') || agentClean.includes('gemini')) {
      agentKey = 'antigravity';
      icon = '🚀';
    } else if (agentClean.includes('nvidia')) {
      agentKey = 'nvidia';
      icon = '🟢';
    } else if (agentClean.includes('comfy')) {
      agentKey = 'comfyui';
      icon = '🎨';
    } else if (agentClean.includes('claude')) {
      agentKey = 'claude';
      icon = '💤';
    } else if (agentClean.includes('kullan') || agentClean.includes('user')) {
      agentKey = 'kullanici';
      icon = '👤';
    }

    entry.className = `log-card-item ${agentKey}`;
    entry.innerHTML = `
      <div class="log-item-header">
        <span class="log-agent-pill ${agentKey}">
          <span>${icon}</span>
          <span>${escapeHtml(rawAgent)}</span>
        </span>
        <span class="log-item-time">${escapeHtml(log.time || '')}</span>
      </div>
      <div class="log-item-text">${escapeHtml(log.text || '')}</div>
    `;

    logBox.appendChild(entry);
  });

  const autoScroll = document.getElementById('auto-scroll-check');
  if (autoScroll && autoScroll.checked) {
    logBox.scrollTop = 0;
  }
}
window.renderLogsUI = renderLogsUI;

// Inspector Güncelleme
function updateInspector(key) {
  const agent = state.agents[key];
  if (!agent) return;
  selectedAgentKey = key;

  document.getElementById('inspector-name').textContent = agent.name || key.toUpperCase();
  document.getElementById('inspector-role').textContent = agent.role || 'Ajan';
  document.getElementById('inspector-model').textContent = agent.model || '-';
  document.getElementById('inspector-status').textContent = agent.statusText || agent.status;
  document.getElementById('inspector-tokens').textContent = (agent.tokens || 0).toLocaleString();
  document.getElementById('inspector-cost').textContent = `$${(agent.cost || 0).toFixed(4)}`;
  document.getElementById('inspector-activity').textContent = agent.activity || agent.speech || '-';

  const avatarBox = document.getElementById('inspector-avatar');
  avatarBox.style.borderColor = agent.color || '#fff';
  avatarBox.textContent = key === 'nvidia' ? '🟢' : key === 'antigravity' ? '🚀' : key === 'deepseek' ? '🔵' : key === 'comfyui' ? '🎨' : '💤';
}

function selectAgent(key) {
  updateInspector(key);
  if (currentSideTab === 'logs') {
    switchSideTab('split');
  }
  playBeep(650, 'sine', 0.08);
}
window.selectAgent = selectAgent;

// Buton Etkileşimleri
document.getElementById('btn-approve').addEventListener('click', () => {
  playApprovalChime();
  ws.send(JSON.stringify({ action: 'APPROVE_TASKS' }));
  document.getElementById('btn-approve').style.display = 'none';
  document.getElementById('dialog-message').textContent = 'Onay gönderildi.';
});

document.getElementById('btn-test').addEventListener('click', () => {
  playBeep(600, 'square', 0.15);
  ws.send(JSON.stringify({ action: 'TEST_CODE' }));
});

document.getElementById('btn-stop').addEventListener('click', () => {
  playBeep(200, 'sawtooth', 0.3);
  ws.send(JSON.stringify({ action: 'STOP_ALL' }));
});

document.getElementById('claude-toggle').addEventListener('change', (e) => {
  playBeep(e.target.checked ? 880 : 330, 'triangle', 0.2);
  ws.send(JSON.stringify({ action: 'TOGGLE_CLAUDE' }));
});

// Canvas Tıklama ile Ajan Seçimi
canvas.addEventListener('click', (e) => {
  const rect = canvas.getBoundingClientRect();
  const scaleX = canvas.width / rect.width;
  const scaleY = canvas.height / rect.height;
  const mouseX = (e.clientX - rect.left) * scaleX;
  const mouseY = (e.clientY - rect.top) * scaleY;

  for (const [key, agent] of Object.entries(state.agents)) {
    const dist = Math.hypot(mouseX - agent.x, mouseY - agent.y);
    if (dist < 50) {
      updateInspector(key);
      playBeep(700, 'sine', 0.08);
      break;
    }
  }
});

function toggleHud() {
  const panel = document.getElementById('side-panel');
  const icon = document.getElementById('hud-toggle-icon');
  const text = document.getElementById('hud-toggle-text');
  const isCollapsed = panel.classList.toggle('collapsed');
  if (icon) icon.textContent = isCollapsed ? '◀' : '▶';
  if (text) text.textContent = isCollapsed ? 'LOG PANELİNİ AÇ' : 'LOG PANELİ';
  playBeep(isCollapsed ? 440 : 580, 'sine', 0.08);
}
window.toggleHud = toggleHud;

// ==========================================
// 🎨 2D BÜYÜK VE OKUNABİLİR ÇİZİM MOTORU (1860 GENİŞLİK)
// ==========================================

function drawStudio() {
  tick++;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // 1. Zemin
  drawParquetFloor();

  // 2. Büyük Bölge Başlıkları ve Levhalar (Geniş Yerleşim)
  drawStationPlacard(240, 50, '🔵 DEEPSEEK (KODLAMA & TEST)', '#0098ff', 'Model: deepseek-chat (V3 / R1)');
  drawStationPlacard(600, 50, '🚀 ANTIGRAVITY (3D MOTOR & SHADER)', '#06b6d4', 'Model: Gemini 3.8 Flash (DeepMind)');
  drawStationPlacard(960, 130, '🟢 NVIDIA (MÜDÜR & ORKESTRATÖR)', '#76b900', 'Model: Nemotron-3 550B / R1');
  drawStationPlacard(1350, 50, '🎨 COMFYUI (2D & 3D FABRİKASI)', '#a855f7', 'Model: RTX 5060 Ti (Port 8000)');
  drawStationPlacard(960, 360, '💤 CLAUDE (MİMAR & KOD DENETÇİSİ)', '#f59e0b', 'Model: Claude');

  // 3. İstasyonlar ve Mobilyalar
  drawServerRacks(80, 200);            // Sunucu Kabini
  drawCoderDesk(240, 220);             // DeepSeek Masası
  draw3dEngineDesk(600, 220);          // Antigravity 3D Shader Masası
  drawExecutiveDesk(960, 260);         // NVIDIA Yönetici Masası
  drawArtDesk(1350, 220);              // ComfyUI Masası
  drawArtGalleryBoard(1580, 140);      // Sanat Panosu
  drawBreakLounge(960, 480);           // Claude Kanepesi
  drawVipAuditDesk(960, 395);          // Claude VIP Masası

  // 4. Dekoratif Eşyalar
  drawPlant(40, 510);
  drawPlant(1820, 510);
  drawPlant(40, 60);
  drawPlant(1820, 60);
  drawCoffeeMachine(760, 480);
  drawWaterCooler(1160, 480);

  // 5. Ajan Karakterlerini Çiz
  updateAndDrawAgents();

  requestAnimationFrame(drawStudio);
}

// Ahşap Parke Zemin
function drawParquetFloor() {
  const tileSize = 40;
  for (let x = 0; x < canvas.width; x += tileSize) {
    for (let y = 0; y < canvas.height; y += tileSize) {
      const isAlt = ((x / tileSize) + (y / tileSize)) % 2 === 0;
      ctx.fillStyle = isAlt ? '#202a3a' : '#1b2332';
      ctx.fillRect(x, y, tileSize, tileSize);
      
      ctx.strokeStyle = '#151c27';
      ctx.lineWidth = 1;
      ctx.strokeRect(x, y, tileSize, tileSize);
    }
  }

  ctx.strokeStyle = '#2d3b52';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, canvas.width - 6, canvas.height - 6);
}

// Büyük ve Parlak İstasyon Levhası
function drawStationPlacard(x, y, title, color, subtitle) {
  const w = 260;
  const h = 42;
  const bx = x - w / 2;
  const by = y - h / 2;

  // Arka plan
  ctx.fillStyle = 'rgba(10, 15, 26, 0.88)';
  ctx.fillRect(bx, by, w, h);
  
  // Çerçeve
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.strokeRect(bx, by, w, h);

  // Sol şerit
  ctx.fillStyle = color;
  ctx.fillRect(bx, by, 5, h);

  // Başlık
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 13px "Chakra Petch", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, x, y - 4);

  // Alt Başlık (Model)
  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 11px "Chakra Petch", sans-serif';
  ctx.fillText(subtitle, x, y + 13);
  ctx.textAlign = 'left';
}

// 🟢 NVIDIA Yönetici Masası
function drawExecutiveDesk(x, y) {
  ctx.fillStyle = '#4a2e18';
  ctx.fillRect(x - 55, y - 25, 110, 50);
  ctx.strokeStyle = '#76b900';
  ctx.lineWidth = 2;
  ctx.strokeRect(x - 55, y - 25, 110, 50);

  ctx.fillStyle = '#1c2415';
  ctx.fillRect(x - 35, y - 18, 70, 36);

  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(x - 16, y - 12, 32, 18);
  ctx.fillStyle = '#76b900';
  ctx.fillRect(x - 14, y - 10, 28, 14);

  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.arc(x, y + 32, 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#76b900';
  ctx.stroke();
}

// 🔵 DeepSeek Kodlama Masası & Monitörleri
function drawCoderDesk(x, y) {
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(x - 50, y - 25, 100, 48);
  ctx.strokeStyle = '#0078d4';
  ctx.lineWidth = 2;
  ctx.strokeRect(x - 50, y - 25, 100, 48);

  // Sol Monitör
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(x - 45, y - 20, 24, 16);
  ctx.fillStyle = '#0284c7';
  ctx.fillRect(x - 43, y - 18, 20, 12);

  // Orta Büyük Monitör (Kod akışı)
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(x - 16, y - 24, 34, 18);
  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(x - 14, y - 22, 30, 14);
  ctx.fillStyle = '#ffffff';
  const offset = (tick % 10);
  ctx.fillRect(x - 10, y - 20 + offset * 0.8, 14, 1.5);
  ctx.fillRect(x - 10, y - 15 + (offset * 0.8) % 6, 10, 1.5);

  // Sağ Monitör
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(x + 22, y - 20, 24, 16);
  ctx.fillStyle = '#0369a1';
  ctx.fillRect(x + 24, y - 18, 20, 12);

  // Klavye ve Kahve
  ctx.fillStyle = '#475569';
  ctx.fillRect(x - 18, y + 2, 32, 8);
  ctx.fillStyle = '#ef4444';
  ctx.fillRect(x + 24, y + 2, 7, 7);

  // Koltuk
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.arc(x, y + 30, 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#0284c7';
  ctx.stroke();
}

// 🚀 Antigravity 3D Oyun Motoru & Shader Masası
function draw3dEngineDesk(x, y) {
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(x - 45, y - 25, 90, 48);
  ctx.strokeStyle = '#06b6d4';
  ctx.lineWidth = 2;
  ctx.strokeRect(x - 45, y - 25, 90, 48);

  // Hologram Projektör Yuvası
  ctx.fillStyle = '#164e63';
  ctx.beginPath();
  ctx.ellipse(x, y - 10, 24, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#22d3ee';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Dönen 3D Tel Kafes (Wireframe) Küre Hologramı
  const angle = tick * 0.04;
  const hSize = 12;
  const hx = x;
  const hy = y - 24;

  ctx.strokeStyle = '#67e8f9';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(hx, hy, hSize, 0, Math.PI * 2);
  ctx.stroke();

  ctx.beginPath();
  ctx.ellipse(hx, hy, hSize, hSize * Math.abs(Math.sin(angle)), angle, 0, Math.PI * 2);
  ctx.stroke();

  // Işık Alanı
  ctx.fillStyle = 'rgba(6, 182, 212, 0.25)';
  ctx.beginPath();
  ctx.arc(hx, hy, 16, 0, Math.PI * 2);
  ctx.fill();

  // Koltuk
  ctx.fillStyle = '#083344';
  ctx.beginPath();
  ctx.arc(x, y + 30, 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#06b6d4';
  ctx.stroke();
}

// 🖲️ Sunucu Kabini (Terminal & Test)
function drawServerRacks(x, y) {
  ctx.fillStyle = '#090d16';
  ctx.fillRect(x - 30, y - 45, 60, 85);
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 2;
  ctx.strokeRect(x - 30, y - 45, 60, 85);

  for (let i = 0; i < 5; i++) {
    const slotY = y - 40 + i * 15;
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(x - 25, slotY, 50, 11);
    
    const blink1 = (tick + i * 4) % 20 < 10;
    const blink2 = (tick + i * 7) % 30 < 15;
    ctx.fillStyle = blink1 ? '#22c55e' : '#14532d';
    ctx.fillRect(x - 20, slotY + 3, 4, 4);
    ctx.fillStyle = blink2 ? '#38bdf8' : '#0369a1';
    ctx.fillRect(x - 12, slotY + 3, 4, 4);
  }

  ctx.fillStyle = '#94a3b8';
  ctx.font = 'bold 9px "Chakra Petch"';
  ctx.fillText('TERMINAL RACK', x - 28, y + 50);
}

// 🎨 ComfyUI Çizim Masası
function drawArtDesk(x, y) {
  ctx.fillStyle = '#3b214c';
  ctx.fillRect(x - 50, y - 25, 100, 48);
  ctx.strokeStyle = '#a855f7';
  ctx.lineWidth = 2;
  ctx.strokeRect(x - 50, y - 25, 100, 48);

  ctx.fillStyle = '#181124';
  ctx.fillRect(x - 35, y - 18, 45, 28);
  ctx.fillStyle = '#c084fc';
  ctx.fillRect(x - 32, y - 15, 39, 22);

  ctx.fillStyle = '#1e1b4b';
  ctx.fillRect(x + 18, y - 18, 24, 24);
  ctx.strokeStyle = '#e879f9';
  ctx.strokeRect(x + 18, y - 18, 24, 24);
  
  ctx.fillStyle = 'rgba(232, 121, 249, 0.25)';
  ctx.beginPath();
  ctx.moveTo(x + 30, y - 18);
  ctx.lineTo(x + 18, y - 36);
  ctx.lineTo(x + 42, y - 36);
  ctx.fill();

  ctx.fillStyle = '#2e1065';
  ctx.beginPath();
  ctx.arc(x, y + 30, 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#a855f7';
  ctx.stroke();
}

// 🖼️ Sanat Panosu
function drawArtGalleryBoard(x, y) {
  ctx.fillStyle = '#334155';
  ctx.fillRect(x - 40, y - 35, 80, 70);
  ctx.strokeStyle = '#a855f7';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(x - 40, y - 35, 80, 70);

  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(x - 34, y - 28, 28, 24);
  ctx.fillStyle = '#ef4444';
  ctx.fillRect(x - 26, y - 20, 14, 10);

  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(x + 6, y - 28, 28, 24);
  ctx.fillStyle = '#3b82f6';
  ctx.fillRect(x + 14, y - 20, 14, 10);

  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(x - 18, y + 4, 36, 24);
  ctx.fillStyle = '#64748b';
  ctx.fillRect(x - 14, y + 8, 28, 16);

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 9px "Chakra Petch"';
  ctx.fillText('PORT 8000 PANOSU', x - 36, y + 44);
}

// 💤 Claude Kanepesi
function drawBreakLounge(x, y) {
  ctx.fillStyle = '#78350f';
  ctx.fillRect(x - 65, y - 25, 130, 50);
  ctx.strokeStyle = '#b45309';
  ctx.lineWidth = 2;
  ctx.strokeRect(x - 65, y - 25, 130, 50);

  ctx.fillStyle = '#92400e';
  ctx.fillRect(x - 60, y - 20, 38, 40);
  ctx.fillRect(x - 19, y - 20, 38, 40);
  ctx.fillRect(x + 22, y - 20, 38, 40);

  ctx.fillStyle = '#451a03';
  ctx.fillRect(x - 35, y + 28, 70, 22);
  ctx.strokeStyle = '#78350f';
  ctx.strokeRect(x - 35, y + 28, 70, 22);
}

// Claude VIP Denetim Masası
function drawVipAuditDesk(x, y) {
  ctx.fillStyle = '#451a03';
  ctx.fillRect(x - 50, y - 20, 100, 40);
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(x - 50, y - 20, 100, 40);

  ctx.fillStyle = '#fbbf24';
  ctx.fillRect(x - 35, y - 12, 18, 24);
  ctx.fillStyle = '#d97706';
  ctx.fillRect(x - 12, y - 12, 18, 24);

  ctx.fillStyle = '#78350f';
  ctx.beginPath();
  ctx.arc(x, y + 26, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#f59e0b';
  ctx.stroke();
}

function drawPlant(x, y) {
  ctx.fillStyle = '#78350f';
  ctx.fillRect(x - 10, y, 20, 16);
  ctx.fillStyle = '#16a34a';
  ctx.beginPath();
  ctx.arc(x, y - 6, 14, 0, Math.PI * 2);
  ctx.arc(x - 6, y - 12, 10, 0, Math.PI * 2);
  ctx.arc(x + 6, y - 12, 10, 0, Math.PI * 2);
  ctx.fill();
}

function drawCoffeeMachine(x, y) {
  ctx.fillStyle = '#334155';
  ctx.fillRect(x - 14, y - 22, 28, 34);
  ctx.fillStyle = '#ef4444';
  ctx.fillRect(x - 10, y - 17, 7, 7);
  ctx.fillStyle = '#22c55e';
  ctx.fillRect(x + 3, y - 17, 7, 7);
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(x - 9, y - 6, 18, 14);
}

function drawWaterCooler(x, y) {
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(x - 12, y - 12, 24, 30);
  ctx.fillStyle = '#38bdf8';
  ctx.beginPath();
  ctx.arc(x, y - 22, 12, 0, Math.PI * 2);
  ctx.fill();
}

// ==========================================
// 🚶 AJAN HAREKETİ VE BÜYÜK KARAKTER ÇİZİMİ
// ==========================================

function updateAndDrawAgents() {
  for (const [key, agent] of Object.entries(state.agents)) {
    const dx = agent.targetX - agent.x;
    const dy = agent.targetY - agent.y;
    const isWalking = Math.hypot(dx, dy) > 2;

    if (isWalking) {
      agent.x += dx * 0.08;
      agent.y += dy * 0.08;
    }

    const bob = isWalking ? Math.sin(tick * 0.3) * 3 : Math.sin(tick * 0.05 + (key.length)) * 1.5;

    // Karakter
    drawCharacterSprite(key, agent, agent.x, agent.y + bob, isWalking);

    // Büyük ve Okunabilir Konuşma Balonu
    drawSpeechBubble(agent, agent.x, agent.y + bob - 45);
  }
}

function drawCharacterSprite(key, agent, x, y, isWalking) {
  ctx.save();
  ctx.translate(x, y);

  if (selectedAgentKey === key) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.arc(0, 4, 26, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Gölge
  ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
  ctx.beginPath();
  ctx.ellipse(0, 18, 16, 7, 0, 0, Math.PI * 2);
  ctx.fill();

  if (key === 'claude' && agent.status === 'sleeping') {
    // UYKU HALİNDE CLAUDE
    ctx.rotate(Math.PI / 2.2);
    ctx.fillStyle = '#d97706';
    ctx.fillRect(-10, -14, 20, 28);
    ctx.fillStyle = '#fed7aa';
    ctx.beginPath();
    ctx.arc(0, -20, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Zzz... Balonu
    const zOffset = (tick * 0.04) % 1;
    ctx.fillStyle = '#fbbf24';
    ctx.font = 'bold 15px "Chakra Petch"';
    ctx.fillText('Zzz...',x + 20, y - 25 - zOffset * 22);
    return;
  }

  // AYAKTAKİ AJANLAR (Büyük 1.2x ölçek)
  let bodyColor = agent.color || '#76b900';

  // Bacaklar
  ctx.fillStyle = '#1e293b';
  const legOffset = isWalking ? Math.sin(tick * 0.4) * 5 : 0;
  ctx.fillRect(-8, 10, 5, 12 + legOffset);
  ctx.fillRect(3, 10, 5, 12 - legOffset);

  // Gövde
  ctx.fillStyle = bodyColor;
  ctx.fillRect(-12, -10, 24, 22);
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(-12, -10, 24, 22);

  // Kafa
  ctx.fillStyle = '#fed7aa';
  ctx.beginPath();
  ctx.arc(0, -18, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#0f172a';
  ctx.stroke();

  // Saç / Şapka
  ctx.fillStyle = bodyColor;
  ctx.fillRect(-10, -29, 20, 6);

  // Gözler
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(-5, -20, 3, 4);
  ctx.fillRect(2, -20, 3, 4);

  // Kıvılcımlar
  if (key === 'antigravity' && agent.status === 'building') {
    ctx.fillStyle = '#22d3ee';
    const spark = (tick % 7);
    ctx.fillRect(14, -14 + (tick % 9), 3, 3);
    ctx.fillRect(-16 + spark * 4, -4, 2, 2);
  } else if (key === 'deepseek' && agent.status === 'coding') {
    ctx.fillStyle = '#38bdf8';
    const spark = (tick % 6);
    ctx.fillRect(-16 + spark * 5, -5, 3, 3);
  } else if (key === 'comfyui' && agent.status === 'generating') {
    ctx.fillStyle = '#f43f5e';
    ctx.fillRect(12, -12 + (tick % 8), 3, 3);
  }

  ctx.restore();
}

// Çok Satırlı ve Asla Çakışmayan Okunabilir Konuşma Balonu
function wrapSpeechText(ctx, text, maxW) {
  const words = (text || '').split(' ');
  const lines = [];
  let current = '';

  for (let i = 0; i < words.length; i++) {
    const test = current ? current + ' ' + words[i] : words[i];
    if (ctx.measureText(test).width > maxW && current) {
      lines.push(current);
      current = words[i];
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);
  return lines.slice(0, 3); // En fazla 3 satır (kibar ve düzenli)
}

function drawSpeechBubble(agent, x, y) {
  if (!agent.speech) return;

  ctx.font = 'bold 12px "Chakra Petch", sans-serif';
  const maxW = 220;
  const lines = wrapSpeechText(ctx, agent.speech, maxW);
  const lineHeight = 16;
  const paddingX = 10;
  const paddingY = 7;

  let longestLine = 0;
  lines.forEach(l => {
    const lw = ctx.measureText(l).width;
    if (lw > longestLine) longestLine = lw;
  });

  const w = Math.max(80, Math.min(maxW + paddingX * 2, longestLine + paddingX * 2));
  const h = lines.length * lineHeight + paddingY * 2;

  let bx = x - w / 2;
  let by = y - h - 5;

  // Ekran dışına taşmayı önle
  if (bx < 10) bx = 10;
  if (bx + w > canvas.width - 10) bx = canvas.width - w - 10;
  if (by < 10) by = 10;

  // Balon Kutusu
  ctx.fillStyle = 'rgba(10, 16, 30, 0.96)';
  ctx.strokeStyle = agent.color || '#64748b';
  ctx.lineWidth = 2;

  ctx.beginPath();
  ctx.roundRect(bx, by, w, h, 8);
  ctx.fill();
  ctx.stroke();

  // Ok
  ctx.fillStyle = 'rgba(10, 16, 30, 0.96)';
  ctx.beginPath();
  ctx.moveTo(x - 5, by + h);
  ctx.lineTo(x + 5, by + h);
  ctx.lineTo(x, by + h + 6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Metin Satırları
  ctx.fillStyle = '#ffffff';
  lines.forEach((line, idx) => {
    ctx.fillText(line, bx + paddingX, by + paddingY + (idx + 1) * lineHeight - 3);
  });
}

// ==========================================
// 📋 GÖREV LİSTESİ VE ÖNCELİK YÖNETİMİ MOTORU
// ==========================================

let currentTaskFilter = 'ALL';
let currentTaskSearch = '';

function openTaskBoard() {
  const modal = document.getElementById('task-board-modal');
  if (modal) {
    modal.classList.remove('hidden');
    renderTaskBoard();
    playBeep(580, 'sine', 0.08);
  }
}
window.openTaskBoard = openTaskBoard;

function closeTaskBoard() {
  const modal = document.getElementById('task-board-modal');
  if (modal) {
    modal.classList.add('hidden');
    playBeep(380, 'sine', 0.06);
  }
}
window.closeTaskBoard = closeTaskBoard;

function openAddTaskModal() {
  const modal = document.getElementById('add-task-modal');
  if (modal) {
    modal.classList.remove('hidden');
    const titleInput = document.getElementById('new-task-title');
    if (titleInput) {
      titleInput.value = '';
      setTimeout(() => titleInput.focus(), 60);
    }
    playBeep(620, 'sine', 0.08);
  }
}
window.openAddTaskModal = openAddTaskModal;

function closeAddTaskModal() {
  const modal = document.getElementById('add-task-modal');
  if (modal) {
    modal.classList.add('hidden');
  }
}
window.closeAddTaskModal = closeAddTaskModal;

function setTaskFilter(filter) {
  currentTaskFilter = filter;
  document.querySelectorAll('.filter-tab').forEach(tab => {
    tab.classList.toggle('active', tab.getAttribute('data-filter') === filter);
  });
  renderTaskBoard();
  playBeep(520, 'sine', 0.05);
}
window.setTaskFilter = setTaskFilter;

function onTaskSearch(query) {
  currentTaskSearch = (query || '').toLowerCase().trim();
  renderTaskBoard();
}
window.onTaskSearch = onTaskSearch;

function onModalOverlayClick(e) {
  if (e.target.id === 'task-board-modal') closeTaskBoard();
}
window.onModalOverlayClick = onModalOverlayClick;

function onSubModalOverlayClick(e) {
  if (e.target.id === 'add-task-modal') closeAddTaskModal();
}
window.onSubModalOverlayClick = onSubModalOverlayClick;

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    const reviseModal = document.getElementById('revise-task-modal');
    if (reviseModal && !reviseModal.classList.contains('hidden')) {
      closeReviseModal();
      return;
    }
    const addModal = document.getElementById('add-task-modal');
    if (addModal && !addModal.classList.contains('hidden')) {
      closeAddTaskModal();
      return;
    }
    const boardModal = document.getElementById('task-board-modal');
    if (boardModal && !boardModal.classList.contains('hidden')) {
      closeTaskBoard();
    }
  }
});

function renderTaskBoard() {
  const container = document.getElementById('task-list-cards');
  if (!container) return;

  const tasks = (state.tasks || []).slice().sort((a, b) => (a.order || 0) - (b.order || 0));

  // Sayaçları güncelle
  const totalCount = tasks.length;
  const activeCount = tasks.filter(t => t.status === 'IN_PROGRESS').length;
  const todoCount = tasks.filter(t => t.status === 'TODO').length;
  const doneCount = tasks.filter(t => t.status === 'COMPLETED').length;
  const urgentCount = tasks.filter(t => t.priority === 'URGENT' || t.priority === 'HIGH').length;

  const totalEl = document.getElementById('stat-total-tasks');
  const activeEl = document.getElementById('stat-active-tasks');
  const todoEl = document.getElementById('stat-todo-tasks');
  const doneEl = document.getElementById('stat-done-tasks');
  const urgentEl = document.getElementById('stat-urgent-tasks');
  const badgeEl = document.getElementById('tasks-badge');

  if (totalEl) totalEl.textContent = totalCount;
  if (activeEl) activeEl.textContent = activeCount;
  if (todoEl) todoEl.textContent = todoCount;
  if (doneEl) doneEl.textContent = doneCount;
  if (urgentEl) urgentEl.textContent = urgentCount;
  if (badgeEl) badgeEl.textContent = `${activeCount}/${totalCount}`;

  // Filtreleme
  let filtered = tasks;
  if (currentTaskFilter === 'ACTIVE') {
    filtered = filtered.filter(t => t.status === 'IN_PROGRESS');
  } else if (currentTaskFilter === 'URGENT') {
    filtered = filtered.filter(t => t.priority === 'URGENT' || t.priority === 'HIGH');
  } else if (currentTaskFilter === 'COMPLETED') {
    filtered = filtered.filter(t => t.status === 'COMPLETED');
  } else if (['deepseek', 'antigravity', 'nvidia', 'comfyui', 'claude'].includes(currentTaskFilter)) {
    filtered = filtered.filter(t => t.agent === currentTaskFilter);
  }

  // Arama filtreleme
  if (currentTaskSearch) {
    filtered = filtered.filter(t => 
      (t.title && t.title.toLowerCase().includes(currentTaskSearch)) ||
      (t.description && t.description.toLowerCase().includes(currentTaskSearch)) ||
      (t.files && t.files.some(f => f.toLowerCase().includes(currentTaskSearch)))
    );
  }

  if (filtered.length === 0) {
    container.innerHTML = `
      <div style="text-align: center; padding: 48px; color: #64748b; font-size: 15px;">
        <span style="font-size: 32px; display: block; margin-bottom: 12px;">🔍</span>
        Filtreye uygun görev bulunamadı.
      </div>
    `;
    return;
  }

  container.innerHTML = '';
  filtered.forEach((task, index) => {
    const isFirst = index === 0;
    const isLast = index === filtered.length - 1;

    const card = document.createElement('div');
    card.className = `task-card priority-${task.priority || 'MEDIUM'} status-${task.status || 'TODO'}`;
    card.id = `card_${task.id}`;

    // Dosya rozetleri
    const filesHtml = (task.files || []).map(f => `<span class="file-badge">${escapeHtml(f)}</span>`).join('');

    // Revizyon notlarını vurgula
    let descHtml = escapeHtml(task.description || '');
    if (descHtml.includes('[⚠️ REVİZYON NOTU')) {
      descHtml = descHtml.replace(/\[⚠️ REVİZYON NOTU - ([^\]]+)\]:\s*([^\n<]+)/g, '<div class="revision-note-badge">⚠️ <strong>REVİZYON ($1):</strong> $2</div>');
    }

    card.innerHTML = `
      <div class="task-order-col">
        <span class="task-order-num">#${task.order || (index + 1)}</span>
        <button class="btn-order btn-order-up" onclick="reorderTaskItem('${task.id}', 'UP')" ${isFirst ? 'disabled' : ''} title="Önceliği Yukarı Taşı (Daha Acil Yap)">▲</button>
        <button class="btn-order btn-order-down" onclick="reorderTaskItem('${task.id}', 'DOWN')" ${isLast ? 'disabled' : ''} title="Önceliği Aşağı Taşı">▼</button>
      </div>

      <div class="task-main-col">
        <div class="task-title-row">
          <span class="task-title-text">${escapeHtml(task.title)}</span>
          
          <!-- Öncelik Seçici -->
          <select class="task-select priority-select ${task.priority || 'MEDIUM'}" onchange="changeTaskPriority('${task.id}', this.value)" title="Öncelik Seviyesi">
            <option value="URGENT" ${task.priority === 'URGENT' ? 'selected' : ''}>🔥 ACİL</option>
            <option value="HIGH" ${task.priority === 'HIGH' ? 'selected' : ''}>⚡ YÜKSEK</option>
            <option value="MEDIUM" ${task.priority === 'MEDIUM' ? 'selected' : ''}>🔹 NORMAL</option>
            <option value="LOW" ${task.priority === 'LOW' ? 'selected' : ''}>☕ DÜŞÜK</option>
          </select>

          <!-- Durum Seçici -->
          <select class="task-select status-select ${task.status || 'TODO'}" onchange="changeTaskStatus('${task.id}', this.value)" title="İşlem Durumu">
            <option value="TODO" ${task.status === 'TODO' ? 'selected' : ''}>⏳ Yapılacak</option>
            <option value="IN_PROGRESS" ${task.status === 'IN_PROGRESS' ? 'selected' : ''}>⚡ Çalışılıyor</option>
            <option value="COMPLETED" ${task.status === 'COMPLETED' ? 'selected' : ''}>✅ Tamamlandı</option>
            <option value="PAUSED" ${task.status === 'PAUSED' ? 'selected' : ''}>⏸️ Duraklatıldı</option>
          </select>

          <!-- Sorumlu Ajan Seçici -->
          <select class="task-select agent-select" onchange="changeTaskAgent('${task.id}', this.value)" title="Sorumlu Ajan">
            <option value="deepseek" ${task.agent === 'deepseek' ? 'selected' : ''}>🔵 DeepSeek (Kod)</option>
            <option value="antigravity" ${task.agent === 'antigravity' ? 'selected' : ''}>🚀 Antigravity (Gemini 3D)</option>
            <option value="nvidia" ${task.agent === 'nvidia' ? 'selected' : ''}>🟢 NVIDIA (Planlama)</option>
            <option value="comfyui" ${task.agent === 'comfyui' ? 'selected' : ''}>🎨 ComfyUI (Varlık)</option>
            <option value="claude" ${task.agent === 'claude' ? 'selected' : ''}>💤 Claude (Denetçi)</option>
          </select>
        </div>

        <p class="task-desc">${descHtml}</p>

        <div class="task-meta-row">
          <div class="task-progress-box">
            <div class="task-progress-track">
              <div class="task-progress-bar" style="width: ${task.progress || 0}%;"></div>
            </div>
            <span class="task-progress-text">${task.progress || 0}%</span>
          </div>

          <div class="task-files-list">
            ${filesHtml}
          </div>
        </div>
      </div>

      <div class="task-actions-col">
        <!-- 🔁 Eksik Varsa Not Yazıp Geri Gönder Butonu -->
        <button class="btn-task-action revise" onclick="openReviseModal('${task.id}')" title="Eksik Varsa Not Yazıp Modeli Değiştir ve Görevi Tekrar Çalışmaya Gönder">
          <span>🔁</span>
          <span>REVİZYON</span>
        </button>

        ${task.status !== 'IN_PROGRESS' ? `
          <button class="btn-task-action start" onclick="quickStartTask('${task.id}')" title="Bu Görevi Hemen Başlat">
            <span>▶</span>
            <span>BAŞLAT</span>
          </button>
        ` : `
          <button class="btn-task-action complete" onclick="quickCompleteTask('${task.id}')" title="Görevi Tamamla">
            <span>✅</span>
            <span>TAMAMLA</span>
          </button>
        `}
        <button class="btn-task-delete" onclick="deleteTaskItem('${task.id}')" title="Görevi Sil">
          <span>🗑️ Sil</span>
        </button>
      </div>
    `;

    container.appendChild(card);
  });
}
window.renderTaskBoard = renderTaskBoard;

function escapeHtml(text) {
  if (!text) return '';
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function reorderTaskItem(taskId, direction) {
  playBeep(700, 'sine', 0.08);
  ws.send(JSON.stringify({
    action: 'REORDER_TASKS',
    taskId,
    direction
  }));
}
window.reorderTaskItem = reorderTaskItem;

function changeTaskPriority(taskId, newPriority) {
  playBeep(650, 'sine', 0.08);
  ws.send(JSON.stringify({
    action: 'UPDATE_TASK',
    task: { id: taskId, priority: newPriority }
  }));
}
window.changeTaskPriority = changeTaskPriority;

function changeTaskStatus(taskId, newStatus) {
  if (newStatus === 'COMPLETED') {
    playApprovalChime();
  } else {
    playBeep(600, 'sine', 0.08);
  }
  const updateObj = { id: taskId, status: newStatus };
  if (newStatus === 'COMPLETED') updateObj.progress = 100;
  ws.send(JSON.stringify({
    action: 'UPDATE_TASK',
    task: updateObj
  }));
}
window.changeTaskStatus = changeTaskStatus;

function changeTaskAgent(taskId, newAgent) {
  playBeep(550, 'sine', 0.08);
  ws.send(JSON.stringify({
    action: 'UPDATE_TASK',
    task: { id: taskId, agent: newAgent }
  }));
}
window.changeTaskAgent = changeTaskAgent;

function quickStartTask(taskId) {
  playBeep(800, 'triangle', 0.12);
  ws.send(JSON.stringify({
    action: 'UPDATE_TASK',
    task: { id: taskId, status: 'IN_PROGRESS' }
  }));
}
window.quickStartTask = quickStartTask;

function quickCompleteTask(taskId) {
  playApprovalChime();
  ws.send(JSON.stringify({
    action: 'UPDATE_TASK',
    task: { id: taskId, status: 'COMPLETED', progress: 100 }
  }));
}
window.quickCompleteTask = quickCompleteTask;

function deleteTaskItem(taskId) {
  const task = (state.tasks || []).find(t => t.id === taskId);
  const name = task ? task.title : 'Bu görev';
  if (confirm(`"${name}" görevini silmek istediğinize emin misiniz?`)) {
    playBeep(250, 'sawtooth', 0.15);
    ws.send(JSON.stringify({
      action: 'DELETE_TASK',
      taskId
    }));
  }
}
window.deleteTaskItem = deleteTaskItem;

function handleAddTaskSubmit(e) {
  e.preventDefault();
  const title = document.getElementById('new-task-title').value.trim();
  const agent = document.getElementById('new-task-agent').value;
  const priority = document.getElementById('new-task-priority').value;
  const description = document.getElementById('new-task-desc').value.trim();
  const filesRaw = document.getElementById('new-task-files').value.trim();
  const files = filesRaw ? filesRaw.split(',').map(s => s.trim()).filter(Boolean) : [];

  if (!title) return;

  playApprovalChime();
  ws.send(JSON.stringify({
    action: 'ADD_TASK',
    task: {
      title,
      agent,
      priority,
      status: 'TODO',
      progress: 0,
      description,
      files
    }
  }));

  closeAddTaskModal();
}
window.handleAddTaskSubmit = handleAddTaskSubmit;

// ==========================================
// 🔁 GÖREV REVİZYON YÖNETİMİ
// ==========================================

function openReviseModal(taskId) {
  const task = (state.tasks || []).find(t => t.id === taskId);
  if (!task) return;

  const modal = document.getElementById('revise-task-modal');
  if (modal) {
    document.getElementById('revise-task-id').value = task.id;
    document.getElementById('revise-task-title-display').textContent = `#${task.order || '?'} - ${task.title}`;
    document.getElementById('revise-task-note').value = '';
    document.getElementById('revise-task-agent').value = task.agent || 'deepseek';
    document.getElementById('revise-task-priority').value = 'URGENT';
    document.getElementById('revise-task-progress').value = 0;

    modal.classList.remove('hidden');
    playBeep(650, 'triangle', 0.1);
    setTimeout(() => document.getElementById('revise-task-note').focus(), 80);
  }
}
window.openReviseModal = openReviseModal;

function closeReviseModal() {
  const modal = document.getElementById('revise-task-modal');
  if (modal) {
    modal.classList.add('hidden');
    playBeep(350, 'sine', 0.05);
  }
}
window.closeReviseModal = closeReviseModal;

function onReviseModalOverlayClick(e) {
  if (e.target.id === 'revise-task-modal') closeReviseModal();
}
window.onReviseModalOverlayClick = onReviseModalOverlayClick;

function handleReviseTaskSubmit(e) {
  e.preventDefault();
  const taskId = document.getElementById('revise-task-id').value;
  const revisionNote = document.getElementById('revise-task-note').value.trim();
  const newAgent = document.getElementById('revise-task-agent').value;
  const newPriority = document.getElementById('revise-task-priority').value;
  const newProgress = parseInt(document.getElementById('revise-task-progress').value, 10) || 0;

  if (!revisionNote) return;

  playApprovalChime();
  ws.send(JSON.stringify({
    action: 'REVISE_TASK',
    taskId,
    revisionNote,
    newAgent,
    newPriority,
    newProgress
  }));

  closeReviseModal();
}
window.handleReviseTaskSubmit = handleReviseTaskSubmit;

// Başlat
drawStudio();
