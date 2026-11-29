const fs = require('fs');
const path = require('path');
const cands = ['node_modules', 'backend/node_modules', 'frontend/node_modules', 'tools/node_modules'];
const found = [];
for (const c of cands) {
  for (const m of ['js-yaml', 'yaml']) {
    const pj = path.join(c, m, 'package.json');
    if (fs.existsSync(pj)) found.push(pj + ' v' + JSON.parse(fs.readFileSync(pj, 'utf8')).version);
  }
}
fs.writeFileSync('tools/_find-yaml.out.txt', found.join('\n') || 'NONE', 'utf8');
