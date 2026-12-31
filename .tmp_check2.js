const fs = require('fs');
const s = fs.readFileSync('docs/ui-mockup.html', 'utf8');
const sc = s.match(/<script>([\s\S]*)<\/script>/);
try { new Function(sc[1]); console.log('SYNTAX OK'); } catch (e) { console.log('SYNTAX ERR', e.message); }
console.log('u-chart height:', (s.match(/\.u-chart \{ position: relative; height: (\d+)px/) || [])[1]);
console.log('U geom:', (s.match(/const U = (\{[^}]*\})/) || [])[1]);
console.log('tl-body padding lines:', s.split('\n').slice(641, 650).join(' | '));