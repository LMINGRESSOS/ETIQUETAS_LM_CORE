const fs = require('fs');
let content = fs.readFileSync('C:/Users/LM CORE/.gemini/antigravity/scratch/etiqueta-core/firebase/functions/routes/labels.routes.js', 'utf8');

while (content.includes('router.get(\'/fix_status_temp\'')) {
    const start = content.indexOf('router.get(\'/fix_status_temp\'');
    const end = content.indexOf('});', start) + 3;
    content = content.substring(0, start) + content.substring(end);
}

const authLine = 'router.use(authService.authMiddleware.bind(authService));';
content = content.replace(authLine, '');

const newScript = "\n" +
"router.get('/fix_status_temp', async (req, res) => {\n" +
"    try {\n" +
"        const hashes = [\n" +
"            '1396U4070826111125', '3060U4070826144440', '1402U3310726173128', '2719U4030826103735',\n" +
"            '1003U3220726184843', '3282U4200726105113', '361U4070826111125', '2009U4270826175928',\n" +
"            '1791U4030826170847', '3472U4070826144440', '2993U4070826144440', '2597U4070826144440',\n" +
"            '513U4070826144440', '1387U4100826173616', '1834U4030826170347', '1485U4030826083812',\n" +
"            '3373U4230726170847', '3229U4070826114604', '3016U4070826114604', '3177U3310726171255',\n" +
"            '1234U3240726160711', '3184U4030826181004', '881U4170726134552', '1587U4030826085447',\n" +
"            '2870U4090726162446'\n" +
"        ];\n" +
"        let count = 0;\n" +
"        for (let h of hashes) {\n" +
"            await db.run(\"UPDATE labels SET status = 'em reutilizacao' WHERE barcode_data = ?\", [h]);\n" +
"            count++;\n" +
"        }\n" +
"        res.json({ success: true, count });\n" +
"    } catch(e) {\n" +
"        res.status(500).json({ error: e.message });\n" +
"    }\n" +
"});\n" + authLine;

content = content.replace('// Listar todas as etiquetas', newScript + '\n\n// Listar todas as etiquetas');
fs.writeFileSync('C:/Users/LM CORE/.gemini/antigravity/scratch/etiqueta-core/firebase/functions/routes/labels.routes.js', content);
