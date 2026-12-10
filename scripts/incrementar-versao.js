const fs = require('fs');
const path = require('path');

const raiz = path.resolve(__dirname, '..');
const pkgPath = path.join(raiz, 'package.json');
const lockPath = path.join(raiz, 'package-lock.json');

const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
const partes = String(pkg.version || '0.0.0').split('.').map((n) => parseInt(n, 10) || 0);
while (partes.length < 3) partes.push(0);
partes[2] += 1;
const novaVersao = `${partes[0]}.${partes[1]}.${partes[2]}`;

pkg.version = novaVersao;
fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n', 'utf8');

if (fs.existsSync(lockPath)) {
  try {
    const lock = JSON.parse(fs.readFileSync(lockPath, 'utf8'));
    lock.version = novaVersao;
    if (lock.packages && lock.packages['']) {
      lock.packages[''].version = novaVersao;
    }
    fs.writeFileSync(lockPath, JSON.stringify(lock, null, 2) + '\n', 'utf8');
  } catch {
    // Ignora se package-lock estiver em formato inesperado
  }
}

process.stdout.write(novaVersao);
