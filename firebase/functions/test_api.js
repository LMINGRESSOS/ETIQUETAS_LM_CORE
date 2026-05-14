const https = require('https');

https.get('https://api-vnlzy4hyea-rj.a.run.app/api/assemblies?client_id=1', (res) => {
  let data = '';
  res.on('data', (chunk) => { data += chunk; });
  res.on('end', () => {
    console.log("STATUS:", res.statusCode);
    if (res.statusCode !== 200) {
       console.log("RESPONSE:", data.substring(0, 500));
    } else {
       const parsed = JSON.parse(data);
       console.log("SUCCESS. Fetched", parsed.length, "assemblies.");
    }
  });
}).on("error", (err) => {
  console.log("Error: " + err.message);
});
