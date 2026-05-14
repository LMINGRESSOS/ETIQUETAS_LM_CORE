const fs = require('fs');

let d = fs.readFileSync('js/components/desmontagem.js', 'utf8');

// Fix editDisassembly
d = d.replace(/desmontagem\.editDisassembly\(\$\{d\.id\}\)/g, "desmontagem.editDisassembly('${d.id}')");
// Fix deleteDisassembly
d = d.replace(/desmontagem\.deleteDisassembly\(\$\{d\.id\}\)/g, "desmontagem.deleteDisassembly('${d.id}')");
// Fix reprintLabel
d = d.replace(/desmontagem\.reprintLabel\(\$\{label\.id\}\)/g, "desmontagem.reprintLabel('${label.id}')");
// Fix deleteLabelFromSystem
d = d.replace(/desmontagem\.deleteLabelFromSystem\(\$\{label\.id\}\)/g, "desmontagem.deleteLabelFromSystem('${label.id}')");
// Fix removeLabel
d = d.replace(/desmontagem\.removeLabel\(\$\{label\.id\}\)/g, "desmontagem.removeLabel('${label.id}')");
// Fix removeLooseChange
d = d.replace(/desmontagem\.removeLooseChange\(\$\{entry\.id\}\)/g, "desmontagem.removeLooseChange('${entry.id}')");

fs.writeFileSync('js/components/desmontagem.js', d);
console.log('Quotes fixed in desmontagem.js');
