const fs = require('fs');
let content = fs.readFileSync('firebase/public/js/components/desmontagem.js', 'utf8');

// Fix 1: Exclude editingId from loadAssembliesAndInitScanner
content = content.replace(
    /disassemblies\.forEach\(d => \{\s*this\.totalPreviousLooseChange \+= parseFloat\(d\.loose_change \|\| 0\);/g,
    `disassemblies.forEach(d => {
                    if (this.editingId && String(d.id) === String(this.editingId)) return;

                    this.totalPreviousLooseChange += parseFloat(d.loose_change || 0);`
);

// Fix 2: Call loadAssembliesAndInitScanner in editDisassembly
content = content.replace(
    /const btn = document\.querySelector\('button\[onclick="desmontagem\.save\(\)"\]'\);\s*if \(btn\) btn\.innerHTML = '💾 Atualizar Desmontagem';\s*this\.updateTable\(\);/g,
    `const btn = document.querySelector('button[onclick="desmontagem.save()"]');
                if (btn) btn.innerHTML = '💾 Atualizar Desmontagem';

                this.loadAssembliesAndInitScanner();`
);

fs.writeFileSync('firebase/public/js/components/desmontagem.js', content);
console.log("Patched desmontagem.js successfully.");
