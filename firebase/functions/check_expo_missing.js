const https = require('https');
async function run() {
    const login = await new Promise(r => {
        const req = https.request({hostname:'etiqueta-lm-core.web.app',path:'/api/auth/login',method:'POST',headers:{'Content-Type':'application/json'}}, res=>{let d='';res.on('data',c=>d+=c);res.on('end',()=>r(JSON.parse(d)))});
        req.write(JSON.stringify({username:'admin',password:'admin123'})); req.end();
    });
    
    const assemblies = await new Promise(r => {
        https.get({hostname:'etiqueta-lm-core.web.app',path:'/api/assemblies',headers:{'Authorization':'Bearer '+login.token}}, res=>{let d='';res.on('data',c=>d+=c);res.on('end',()=>r(JSON.parse(d)))});
    });
    const disassemblies = await new Promise(r => {
        https.get({hostname:'etiqueta-lm-core.web.app',path:'/api/disassemblies',headers:{'Authorization':'Bearer '+login.token}}, res=>{let d='';res.on('data',c=>d+=c);res.on('end',()=>r(JSON.parse(d)))});
    });
    
    const expoA1 = assemblies.find(a => a.event_name === 'EXPOPÂO - DIA 1');
    const expoD1 = disassemblies.find(d => d.event_name === 'EXPOPÂO - DIA 1');
    
    const montagemLabels = expoA1.scanned_labels_data;
    let desmontagemIds = [];
    try { desmontagemIds = JSON.parse(expoD1.scanned_labels); } catch(e){}
    
    const missing = montagemLabels.filter(lbl => !desmontagemIds.includes(Number(lbl.id)));
    
    console.log(`DIA 1 - Missing in Desmontagem (${missing.length} labels):`);
    for (let m of missing) {
        console.log(`- ID: ${m.id}, Type: ${m.note_type}, Status: ${m.status}`);
    }
}
run();
