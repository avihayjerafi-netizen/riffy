const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {execFile}=require('node:child_process');
const {promisify}=require('node:util');const run=promisify(execFile);
const index=path.join(__dirname,'public','index.html');let busy=false;
function json(res,status,error){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify({error}));}
function video(raw){try{const u=new URL(raw.trim());if(u.protocol!=='https:')return null;let id;if(u.hostname==='youtu.be')id=u.pathname.slice(1);else if(['youtube.com','www.youtube.com','m.youtube.com','music.youtube.com'].includes(u.hostname))id=u.pathname==='/watch'?u.searchParams.get('v'):u.pathname.match(/^\/(?:shorts|live)\/([^/]+)$/)?.[1];return /^[\w-]{11}$/.test(id||'')?`https://www.youtube.com/watch?v=${id}`:null;}catch{return null;}}
http.createServer(async(req,res)=>{const url=new URL(req.url,'http://localhost');if(url.pathname==='/health')return res.end('OK');
if(url.pathname==='/audio'){
if(req.method!=='POST'||req.headers['x-solo']!=='1')return json(res,405,'Invalid request');
if(process.env.ENABLE_YOUTUBE_IMPORT!=='1')return json(res,503,'ייבוא YouTube עדיין לא הופעל בשרת');
if(busy)return json(res,429,'השרת עסוק בייבוא אחר. נסה שוב בעוד רגע.');
let raw='';try{for await(const chunk of req){raw+=chunk;if(raw.length>2048)return json(res,413,'Link too long');}}catch{return;}
const link=video(raw);if(!link)return json(res,400,'קישור YouTube לא תקין');if(busy)return json(res,429,'השרת עסוק');busy=true;let dir;
try{dir=await fs.promises.mkdtemp(path.join(os.tmpdir(),'riff-'));const opts={timeout:90000,maxBuffer:1024*1024};const {stdout}=await run('yt-dlp',['--no-playlist','--no-cache-dir','--skip-download','--dump-single-json','--',link],opts);const meta=JSON.parse(stdout);if(!meta.duration||meta.duration>900||meta.is_live)return json(res,400,'ניתן לייבא סרטונים עד 15 דקות בלבד, ללא שידור חי');
await run('yt-dlp',['--no-playlist','--no-cache-dir','--max-filesize','40M','-f','bestaudio','-x','--audio-format','mp3','--audio-quality','128K','-o',path.join(dir,'audio.%(ext)s'),'--',link],opts);const data=await fs.promises.readFile(path.join(dir,'audio.mp3'));if(data.length>20*1024*1024)return json(res,413,'Audio too large');res.writeHead(200,{'Content-Type':'audio/mpeg','Content-Length':data.length,'Cache-Control':'no-store'});res.end(data);
}catch(e){console.error('Import failed:',String(e.stderr||e.message).slice(0,600));if(!res.headersSent)json(res,502,'ייבוא YouTube נכשל. ייתכן שהמקור חסום או לא זמין לשרת.');}finally{if(dir)await fs.promises.rm(dir,{recursive:true,force:true}).catch(()=>{});busy=false;}return;}
if(!['/','/index.html'].includes(url.pathname)){res.writeHead(404);return res.end('Not found');}res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Content-Length':fs.statSync(index).size,'Cache-Control':'no-cache, must-revalidate','X-Content-Type-Options':'nosniff'});if(req.method==='HEAD')return res.end();fs.createReadStream(index).pipe(res);
}).listen(Number(process.env.PORT)||3000,'0.0.0.0');
