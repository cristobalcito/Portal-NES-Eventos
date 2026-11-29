const fs = require('fs');
const p = require('path');
const root = 'postman/collections/NES Eventos API - Batería de Pruebas';
const out = [];
function w(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const f = p.join(d, e.name);
    if (e.isDirectory()) w(f);
    else out.push(f);
  }
}
w(root);
const reqs = out.filter((f) => f.endsWith('.request.yaml'));
let txt = `files=${out.length} requests=${reqs.length}\n`;
for (const key of ['Token Gerente V', 'Sin token (401)', 'Exceso 201', 'Cliente rechazado', 'Reserva v']) {
  const f = reqs.find((x) => x.includes(key));
  if (f) txt += `\n===== ${f}\n` + fs.readFileSync(f, 'utf8');
}
fs.writeFileSync('tools/_inspect-bateria.out.txt', txt, 'utf8');
