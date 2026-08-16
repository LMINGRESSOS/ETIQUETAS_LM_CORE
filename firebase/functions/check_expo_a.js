const https = require('https');
async function run() {
    const login = await new Promise(r => {
        const req = https.request({hostname:'etiqueta-lm-core.web.app',path:'/api/auth/login',method:'POST',headers:{'Content-Type':'application/json'}}, res=>{let d='';res.on('data',c=>d+=c);res.on('end',()=>r(JSON.parse(d)))});
        req.write(JSON.stringify({username:'admin',password:'admin123'})); req.end();
    });
    
    const assemblies = await new Promise(r => {
        https.get({hostname:'etiqueta-lm-core.web.app',path:'/api/assemblies',headers:{'Authorization':'Bearer '+login.token}}, res=>{let d='';res.on('data',c=>d+=c);res.on('end',()=>r(JSON.parse(d)))});
    });
    
    const expoA1 = assemblies.find(a => a.event_name === 'EXPOPÂO - DIA 1');
    const expoA3 = assemblies.find(a => a.event_name === 'EXPOPÂO - DIA 3');
    
    console.log("DIA 1 Montagem: ", expoA1.scanned_labels_data.length, "labels");
    console.log("DIA 3 Montagem: ", expoA3.scanned_labels_data.length, "labels");
}
run();
