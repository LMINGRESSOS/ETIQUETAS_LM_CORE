const fs = require('fs');

// 1. Backend patch
const backendPath = 'functions/routes/assemblies.routes.js';
let bCode = fs.readFileSync(backendPath, 'utf8');
if (!bCode.includes('delete a.box_data;')) {
    bCode = bCode.replace(
        'const assemblies = await db.all(sql, params);',
        `const assemblies = await db.all(sql, params);
        
        // OPTIMIZATION: Do not send huge JSON blobs when listing assemblies
        if (!req.query.id) {
            for (let a of assemblies) {
                if (a.scanned_labels) {
                    try {
                        a.label_count = JSON.parse(a.scanned_labels).length;
                    } catch (e) {
                        a.label_count = 0;
                    }
                    delete a.scanned_labels;
                }
                if (a.box_data) delete a.box_data;
            }
        }`
    );
    fs.writeFileSync(backendPath, bCode);
    console.log('Backend patched!');
}

// 2. Frontend patches
const patchFrontend = (path) => {
    let fCode = fs.readFileSync(path, 'utf8');
    
    // Replace scanned_labels length checks
    fCode = fCode.replace(/const labelIds = a\.scanned_labels \? JSON\.parse\(a\.scanned_labels\) : \[\];/g, 
        'const labelIds = a.scanned_labels ? JSON.parse(a.scanned_labels) : [];\n            const computedLabelCount = a.label_count !== undefined ? a.label_count : labelIds.length;');
    
    // In some places it uses labelIds.length. We should replace that logic safely.
    if (path.includes('montagem.js')) {
        fCode = fCode.replace(/const labelCount = labelIds\.length;/g, 'const labelCount = computedLabelCount;');
        fCode = fCode.replace(/const labelCount = aLabels\.length;/g, 'const labelCount = a.label_count !== undefined ? a.label_count : aLabels.length;');
        fCode = fCode.replace(/const labelCount = bLabels\.length;/g, 'const labelCount = b.label_count !== undefined ? b.label_count : bLabels.length;');
        
        // Change playWarningBeep (Higher pitched)
        fCode = fCode.replace(/playTone\(now, 400, 0\.1\);\s*playTone\(now \+ 0\.15, 300, 0\.2\);/g, 
            'playTone(now, 1200, 0.1);\n            playTone(now + 0.15, 1500, 0.15);');
    }
    
    if (path.includes('desmontagem.js')) {
        fCode = fCode.replace(/labelIds\.length \/ 2/g, 'computedLabelCount / 2');
        fCode = fCode.replace(/`\$\{labelIds\.length\} etiquetas`/g, '`${computedLabelCount} etiquetas`');
        
        // Change playWarningBeep (Higher pitched)
        fCode = fCode.replace(/playTone\(now, 400, 0\.1\);\s*playTone\(now \+ 0\.15, 300, 0\.2\);/g, 
            'playTone(now, 1200, 0.1);\n            playTone(now + 0.15, 1500, 0.15);');
    }
    
    fs.writeFileSync(path, fCode);
    console.log(path + ' patched!');
};

patchFrontend('public/js/components/montagem.js');
patchFrontend('public/js/components/desmontagem.js');
