const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const index = path.join(__dirname, 'public', 'index.html');
http.createServer((req,res)=>{
 const url = new URL(req.url,'http://localhost');
 if(url.pathname==='/health'){res.writeHead(200);return res.end('OK');}
 if(url.pathname==='/audio'){res.writeHead(501,{'Content-Type':'application/json'});return res.end(JSON.stringify({error:'External audio import is not implemented'}));}
 if(!['/','/index.html'].includes(url.pathname)){res.writeHead(404);return res.end('Not found');}
 res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Content-Length':fs.statSync(index).size,'X-Content-Type-Options':'nosniff'});
 if(req.method==='HEAD')return res.end();
 fs.createReadStream(index).pipe(res);
}).listen(Number(process.env.PORT)||3000,'0.0.0.0');
