const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

function checkDir(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) checkDir(fullPath);
    else if (entry.isFile() && entry.name.endsWith('.js')) {
      execFileSync(process.execPath, ['--check', fullPath], { stdio: 'inherit' });
    }
  }
}

checkDir(path.join(__dirname, '..', 'src'));
