'use strict'
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const {randomUUID}=require('node:crypto')
const run=require('node:util').promisify(require('node:child_process').execFile)
const index=path.join(__dirname,'public/index.html'),jobs=new Map(),urls=new Map(),queue=[]
let working=false,cooldown=0
function video(raw){
 try{
 const u=new URL(raw.trim())
 if(u.protocol!=='https:'||u.username||u.password||u.port)return
 let id
 if(u.hostname==='youtu.be')id=u.pathname.split('/')[1]
 else if(['youtube.com','www.youtube.com','m.youtube.com','music.youtube.com'].includes(u.hostname))id=u.pathname==='/watch'?u.searchParams.get('v'):u.pathname.match(/^\/(?:shorts|live|embed)\/([\w-]+)\/?$/)?.[1]
 if(/^[\w-]{11}$/.test(id||''))return 'https://www.youtube.com/watch?v='+id
 }catch{}
}
function json(res,status,obj){
 res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'})
 res.end(JSON.stringify(typeof obj==='string'?{error:obj}:obj))
}
function fail(code,error){return Object.assign(new Error(error),{status:code})}
function prune(){
 let files=[...jobs.values()].filter(j=>j.data).sort((a,b)=>a.done-b.done)
 let total=files.reduce((s,j)=>s+j.data.length,0)
 for(let j of [...jobs.values()].sort((a,b)=>a.done-b.done)){
 if(!j.done)continue
 if(Date.now()-j.done>(j.error?45000:240000)||total>56*1024**2&&j.data&&j!==files.at(-1)){
 total-=j.data?.length||0;jobs.delete(j.id);if(urls.get(j.url)===j)urls.delete(j.url)
 }}
}
setInterval(prune,30000).unref()
async function download(j){
 const dir=await fs.promises.mkdtemp(path.join(os.tmpdir(),'riff-'))
 try{
 for(let attempt=0;attempt<2;attempt++){
 try{
 const args=['--ignore-config','--no-playlist','--no-progress','--js-runtimes','node','--socket-timeout','15','--retries','1','--extractor-retries','1','--fragment-retries','1','--abort-on-unavailable-fragments','--match-filters','duration <= 720 & !is_live','--max-filesize','48M','-f','bestaudio/best','-x','--audio-format','mp3','--audio-quality','160K','--force-overwrites','-o',path.join(dir,'track.%(ext)s'),'--',j.url]
 const {stdout}=await run('yt-dlp',args,{timeout:74000,maxBuffer:2*1024**2})
 const file=path.join(dir,'track.mp3'),st=await fs.promises.stat(file).catch(()=>null)
 if(!st){
 if(/larger than|max.filesize/i.test(stdout))throw fail(413,'הקובץ גדול מדי. בחר קובץ שמע מקומי.')
 if(/does not pass filter|does not match/i.test(stdout))throw fail(422,'יש לבחור סרטון מוקלט של עד 12 דקות.')
 throw fail(502,'לא התקבל קובץ שמע זמין. נסה קובץ מקומי.')}
 if(st.size>20*1024**2||st.size<512)throw fail(413,'גודל קובץ השמע אינו מתאים.')
 const info=await run('ffprobe',['-v','error','-show_entries','format=duration','-of','csv=p=0',file],{timeout:10000})
 if(!(Number(info.stdout)>0&&Number(info.stdout)<=720.1))throw fail(422,'יש לבחור סרטון מוקלט של עד 12 דקות.')
 return await fs.promises.readFile(file)
 }catch(e){
 if(e.status)throw e
 let msg=String(e.stderr||e.message)
 console.error('Import',j.id,attempt+1,msg.replace(/https?:\/\/\S+/g,'[url]').slice(-500))
 if(/429|too many requests/i.test(msg)){cooldown=Date.now()+120000;throw fail(429,'YouTube הגביל בקשות זמנית. נסה שוב בעוד שתי דקות.')}
 const detail=msg.split(/\r?\n/).filter(s=>/ERROR:/i.test(s)).pop()||msg
 if(/private video|members.only|age.restricted|confirm your age/i.test(detail))throw fail(403,'לסרטון יש מגבלת צפייה. בחר סרטון ציבורי אחר או קובץ שיש לך הרשאה להשתמש בו.')
 if(/not available in your country|blocked in your country|geo.restricted/i.test(detail))throw fail(403,'הסרטון אינו זמין באזור של שרת הייבוא.')
 if(/confirm you.re not a bot|sign in|login required/i.test(detail))throw fail(403,'YouTube דורש אימות מהשרת. כרגע אין אפשרות לייבא את הקישור הזה.')
 if(/HTTP Error 503|service unavailable/i.test(detail)&&!attempt){j.state='retry';await new Promise(r=>setTimeout(r,1400));continue}
 if(/403|forbidden|blocked/i.test(detail))throw fail(403,'YouTube דחה את בקשת השמע של השרת (403).')
 if(/unavailable|removed|not available/i.test(detail)&&!/503|service unavailable/i.test(detail))throw fail(403,'הסרטון או ערוץ השמע שלו אינם זמינים לייבוא.')
 if(/timed? ?out|connection reset|network is unreachable|temporary failure|HTTP Error 50[0234]|ECONNRESET|incomplete read/i.test(msg)&&!attempt){j.state='retry';await new Promise(r=>setTimeout(r,1400));continue}
 if(e.killed)throw fail(504,'הייבוא ארך זמן רב מדי. נסה קובץ מקומי.')
 if(e.code==='ENOENT')throw fail(503,'חסרה תוכנת ייבוא בשרת. יש לפרוס את חבילת השרת המלאה.')
 throw fail(502,'ייבוא YouTube נכשל. ניתן לטעון קובץ מקומי.')
 }}
 }finally{await fs.promises.rm(dir,{recursive:true,force:true}).catch(()=>{})}
}
async function pump(){
 if(working)return
 working=true
 try{while(queue.length){
 const j=queue.shift()
 try{
 if(cooldown>Date.now())throw fail(429,'YouTube הגביל בקשות זמנית.')
 if(Date.now()-j.start>145000)throw fail(503,'זמן ההמתנה בתור הסתיים. נסה שוב.')
 j.state='loading';j.data=await download(j)
 }catch(e){j.error=e.status?e:fail(500,'תקלת שרת זמנית');urls.delete(j.url)}
 j.done=Date.now();j.resolve();prune()
 }}finally{working=false}
}
function respond(res,j){
 if(j.error){if(j.error.status===429)res.setHeader('Retry-After',String(Math.max(1,Math.ceil((cooldown-Date.now())/1000))));return json(res,j.error.status,j.error.message)}
 if(!j.data)return json(res,202,{id:j.id,state:j.state,place:queue.indexOf(j)+1})
 res.writeHead(200,{'Content-Type':'audio/mpeg','Content-Length':j.data.length,'Cache-Control':'private, no-store'});res.end(j.data)
}
async function handler(req,res){
 let url=new URL(req.url,'http://localhost')
 if(url.pathname==='/health')return res.end('OK')
 if(url.pathname==='/audio'){
 if(req.method!=='POST'||req.headers['x-solo']!=='1')return json(res,405,'Invalid request')
 if(process.env.ENABLE_YOUTUBE_IMPORT!=='1')return json(res,503,'ייבוא YouTube לא הופעל בשרת')
 let raw='';for await(const chunk of req){raw+=chunk;if(raw.length>2048)return json(res,413,'Link too long')}
 prune()
 if(url.searchParams.has('job')){
 const j=jobs.get(url.searchParams.get('job'))
 return j?respond(res,j):json(res,410,'הייבוא פג או שהשרת הופעל מחדש. נסה שוב.')
 }
 let link=video(raw);if(!link)return json(res,400,'קישור YouTube לא תקין')
 let j=urls.get(link)
 if(!j){
 if(cooldown>Date.now()){res.setHeader('Retry-After',String(Math.ceil((cooldown-Date.now())/1000)));return json(res,429,'YouTube הגביל בקשות זמנית.')}
 if(queue.length>=4||jobs.size>=40)return json(res,503,'התור מלא. נסה שוב בעוד רגע.')
 j={id:randomUUID(),url:link,state:'queued',start:Date.now()}
 j.ready=new Promise(resolve=>j.resolve=resolve)
 jobs.set(j.id,j);urls.set(link,j);queue.push(j);pump()
 }
 if(req.headers['x-riff-async']!=='1')await j.ready
 return respond(res,j)
 }
 if(!['/','/index.html'].includes(url.pathname)){res.writeHead(404);return res.end('Not found')}
 res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Content-Length':fs.statSync(index).size,'Cache-Control':'no-cache, must-revalidate','X-Content-Type-Options':'nosniff'})
 if(req.method==='HEAD')return res.end()
 fs.createReadStream(index).pipe(res)
}
http.createServer((req,res)=>handler(req,res).catch(e=>{console.error(e.code);if(!res.headersSent)json(res,500,'Server error');else res.destroy()})).listen(Number(process.env.PORT)||3000,'0.0.0.0')
