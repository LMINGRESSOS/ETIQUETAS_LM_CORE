const fs = require('fs');
let c = fs.readFileSync('js/components/desmontagem.js', 'utf8');

c = c.replace(/this\.printSubtotalLabel\(this\.eventName, projectedFinalTotal\);/g, '// this.printSubtotalLabel(this.eventName, projectedFinalTotal);');
c = c.replace(/this\.printSubtotalLabel\(this\.eventName, newTotalValue\);/g, '// this.printSubtotalLabel(this.eventName, newTotalValue);');

fs.writeFileSync('js/components/desmontagem.js', c);
console.log('Removed printing');
