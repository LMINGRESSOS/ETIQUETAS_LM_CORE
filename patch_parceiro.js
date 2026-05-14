const fs = require('fs');

function replaceParceiro(filePath) {
    let content = fs.readFileSync(filePath, 'utf8');
    content = content.replace(/Parceiro: \$\{/g, '${');
    fs.writeFileSync(filePath, content);
    console.log(`Patched ${filePath} successfully.`);
}

replaceParceiro('firebase/public/js/components/montagem.js');
replaceParceiro('firebase/public/js/components/desmontagem.js');
