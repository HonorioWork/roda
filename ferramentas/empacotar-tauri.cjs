const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const target = path.join(root, 'bin', 'discordia-tauri', 'web');
const requested = Boolean(process.env.RODA_TEST_SUPABASE_URL || process.env.RODA_TEST_SUPABASE_KEY);
if (!requested) {
  execFileSync(process.execPath, [path.join(__dirname, 'empacotar-roda-visual.cjs'), '--discordia', '--tauri'], { stdio: 'inherit' });
} else {
  const project = new URL(process.env.RODA_TEST_SUPABASE_URL);
  if (!/^[a-z0-9-]+\.supabase\.co$/.test(project.hostname)) {
    throw new Error('O desktop experimental exige o HTTPS do projeto Supabase isolado.');
  }
  const staging = execFileSync(process.execPath, [path.join(__dirname, 'preparar-roda-teste.cjs')], { encoding: 'utf8' }).trim();
  fs.cpSync(path.join(staging, 'web'), target, { recursive: true });
  fs.rmSync(path.join(target, 'fixture.js'), { force: true });
  console.log('Frontend Tauri configurado para o Supabase isolado.');
}
// Um executável empacotado não deve atualizar o frontend em segundo plano via PWA.
const index = path.join(target, 'index.html');
fs.writeFileSync(index, fs.readFileSync(index, 'utf8').replace(/^if\('serviceWorker' in navigator.*$/m, ''));
