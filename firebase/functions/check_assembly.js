const https = require('https');
async function req(p, method, body, token){
  return new Promise((r,rj)=>{
    const options = {
      hostname:'etiqueta-lm-core.web.app',
      port:443,
      path:'/api'+p,
      method: method,
      headers:{'Content-Type':'application/json'}
    };
    if (token) options.headers['Authorization'] = 'Bearer ' + token;
    
    const rq=https.request(options, rs=>{
      let d='';
      rs.on('data',c=>d+=c);
      rs.on('end',()=>r(JSON.parse(d)))
    });
    if(body) rq.write(JSON.stringify(body));
    rq.end()
  })
}
async function run(){
  const l=await req('/auth/login', 'POST', {username:'admin',password:'admin123'}, null);
  const path = '/assemblies?event_name=' + encodeURIComponent('ABRE CAMPO - 3 DIA');
  const d=await req(path, 'GET', null, l.token);
  console.log(JSON.stringify(d,null,2));
}
run();
