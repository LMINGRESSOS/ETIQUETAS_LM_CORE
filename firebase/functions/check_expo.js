const https = require('https');
async function run() {
    const login = await new Promise(r => {
        const req = https.request({hostname:'etiqueta-lm-core.web.app',path:'/api/auth/login',method:'POST',headers:{'Content-Type':'application/json'}}, res=>{let d='';res.on('data',c=>d+=c);res.on('end',()=>r(JSON.parse(d)))});
        req.write(JSON.stringify({username:'admin',password:'admin123'})); req.end();
    });
    
    const disassemblies = await new Promise(r => {
        https.get({hostname:'etiqueta-lm-core.web.app',path:'/api/disassemblies',headers:{'Authorization':'Bearer '+login.token}}, res=>{let d='';res.on('data',c=>d+=c);res.on('end',()=>r(JSON.parse(d)))});
    });

    const expoD = disassemblies.filter(d => d.event_name === 'EXPOPÂO - DIA 1' || d.event_name === 'EXPOPÂO - DIA 3');
    
    console.log(JSON.stringify(expoD, null, 2));
}
run();
