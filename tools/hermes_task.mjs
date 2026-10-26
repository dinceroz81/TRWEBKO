// Ofis "shell" runner köprüsü: görevi Hermes Agent'a (araç kullanan gerçek ajan döngüsü) yaptırır.
// Kullanım: node tools/hermes_task.mjs --base-url URL --model M [--key-env ENV] [--max-turns 25] [--budget 600]
// Sözleşme (shell runner): çıkış 0 = bitti, 2 = engellendi, diğer = başarısız. Anahtarlar ortamdan okunur, çıktıya yazılmaz.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const arg = (name, def) => {
  const i = process.argv.indexOf('--' + name);
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : def;
};
const env = process.env;
const baseUrl = arg('base-url');
const model = arg('model');
const keyEnv = arg('key-env', '');
const maxTurns = arg('max-turns', '25');
const budget = arg('budget', '600');
if (!baseUrl || !model) {
  console.log('--base-url ve --model zorunlu');
  process.exit(2);
}
const workdir = env.OFFICE_WORKDIR || process.cwd();
const hermes = env.HERMES_BIN || path.join(env.LOCALAPPDATA || '', 'hermes', 'bin', 'hermes.exe');
if (!fs.existsSync(hermes)) {
  console.log('Hermes bulunamadı: ' + hermes);
  process.exit(2);
}
const apiKey = keyEnv ? env[keyEnv] : 'ollama';
if (!apiKey) {
  console.log(`${keyEnv} ortam değişkeni tanımlı değil`);
  process.exit(2);
}

let files = [];
try { files = JSON.parse(env.OFFICE_TASK_FILES || '[]'); } catch { /* boş */ }
const prompt = [
  `Görev: ${env.OFFICE_TASK_TITLE}`,
  '',
  env.OFFICE_TASK_DESCRIPTION || '',
  '',
  files.length ? `Dokunacağın dosyalar: ${files.join(', ')}` : '',
  '',
  'Kurallar:',
  `- Yalnızca bu klasörde çalış (${workdir}). Yapıya uy; mevcut dosyaları bozma, küçük ve hedefli değişiklik yap.`,
  '- Bitirince `npm run build` ve ilgili testleri çalıştır; hata varsa düzelt.',
  '- git commit/push YAPMA; ofis değişiklikleri kendisi toplar.',
  '- Son mesajına yaptığın değişikliklerin kısa özetini yaz. Görev yapılamıyorsa son satıra "ENGEL: <neden>" yaz.'
].join('\n');

const promptFile = path.join(os.tmpdir(), `hermes_${env.OFFICE_TASK_ID || 'task'}_${Date.now()}.md`);
fs.writeFileSync(promptFile, prompt, 'utf-8');

console.log('::progress 1/3 Hermes başlatılıyor');
const args = [
  'chat', '--query-file', promptFile, '--oneshot', '-Q', '--yolo', '--in', workdir,
  '--provider', 'custom', '--base-url', baseUrl, '--api-key', apiKey, '-m', model,
  '--max-turns', maxTurns, '--run-budget', budget
];
const child = spawn(hermes, args, { cwd: workdir, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
let out = '';
const take = (d) => { out += d.toString(); if (out.length > 60000) out = out.slice(-30000); };
child.stdout.on('data', take);
child.stderr.on('data', take);
console.log('::progress 2/3 Hermes çalışıyor');
child.on('error', (e) => { console.log('Hermes başlatılamadı: ' + e.message); process.exit(1); });
child.on('close', (code) => {
  try { fs.unlinkSync(promptFile); } catch { /* yoksay */ }
  const clean = out.replace(/\x1b\[[0-9;]*m/g, '').split(/\r?\n/).map((l) => l.trimEnd()).filter(Boolean);
  const tail = clean.slice(-25).join('\n').replaceAll(apiKey, '***');
  console.log(tail);
  const block = /ENGEL:\s*(.+)$/m.exec(tail);
  if (code === 0 && block) { console.log(block[0]); process.exit(2); }
  if (code === 0) { console.log('::progress 3/3 bitti'); process.exit(0); }
  process.exit(code || 1);
});
