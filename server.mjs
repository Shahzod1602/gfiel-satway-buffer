import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import {BufferAPI,captions,check,hash,Issue,refill,slot} from './queue.mjs'

process.umask(0o077)
const dir='.private.nosync/', db=dir+'queue.json', secret=dir+'token'
if(!fs.existsSync(db) && fs.existsSync('.private/queue.json')) throw new Error('Avval eski navbatni .private.nosync papkasiga ko‘chiring.')
fs.mkdirSync(dir,{recursive:true,mode:0o700})
function atomic(file,data){
  fs.writeFileSync(file+'.tmp',data,{mode:0o600,flush:true})
  fs.renameSync(file+'.tmp',file)
}
const s=fs.existsSync(db)?JSON.parse(fs.readFileSync(db)):{items:[],enabled:false}
const save=()=>atomic(db,JSON.stringify(s))
function add(name,text,bytes){
  check(/\.mp4$/i.test(name)&&bytes.length<=100*1024**2&&bytes.toString('ascii',4,8)==='ftyp','MP4 fayl tanlang (100 MB gacha).')
  text=text.trim()
  check(text && [...text].length<=2200,'Caption 1–2200 belgi bo‘lsin.')
  const id=hash(bytes)
  check(!s.items.some(v=>v.id===id||v.text===text),'Video yoki caption allaqachon mavjud.')
  atomic(dir+id+'.mp4',bytes)
  s.items.push({id,name:path.basename(name),text,state:'local'})
  save()
}
if(process.argv[2]==='import'){
  const folder=process.argv[3]
  const entries=captions(fs.readFileSync(path.join(folder,'captions.md'),'utf8'))
  check(entries.size,'Caption topilmadi.')
  for(const [name,text] of entries){
    check(path.basename(name)===name)
    const bytes=fs.readFileSync(path.join(folder,name))
    if(!s.items.some(v=>v.id===hash(bytes)))add(name,text,bytes)
  }
  console.log(s.items.length+' ta video')
  process.exit()
}
let busy=false
const connected=()=>fs.existsSync(secret)
async function sync(){
  if(busy||!s.enabled||!connected()||s.blocked>Date.now())return
  busy=true
  try{
    s.error=''
    await refill(s,new BufferAPI(fs.readFileSync(secret,'utf8')),save)
    s.fail=0
    const next=new Date(slot([],Date.now()-86400000)).getTime()+300000
    s.next=Math.min(Date.now()+4*3600000,next>Date.now()?next:Infinity)
  }catch(e){
    if(!(e instanceof Issue)) console.error(new Date().toISOString(),e.name,e.code,e.cause?.code,e.cause?.errors?.map(a=>a.code),e.stack?.split('\n').filter(l=>l.includes('queue.mjs:')||l.includes('server.mjs:')).map(l=>l.split('/').pop()))
    s.error=e instanceof Issue?e.message:'Aloqa yoki fayl xatosi. Jarayon qayta tekshiriladi.'
    s.fail=(s.fail||0)+1
    s.blocked=Date.now()+(e.wait||0)*1000
    s.next=Math.max(s.blocked,Date.now()+Math.min(14400,60*2**Math.min(8,s.fail))*1000)
  }finally{busy=false;save()}
}
function state(){
  const plan=[...s.remote||[]]
  const items=s.items.map(v=>{
    if(v.state!=='local')return v
    const dueAt=slot(plan)
    plan.push({dueAt})
    return {...v,dueAt}
  })
  return {...s,items,busy,connected:connected()}
}
const host='127.0.0.1:4837'
const files={'/':['index.html','text/html'],'/app.js':['app.js','text/javascript'],'/style.css':['style.css','text/css']}
http.createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store')
  res.setHeader('Content-Security-Policy',"default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
  res.setHeader('X-Content-Type-Options','nosniff')
  const json=data=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify(data))}
  try{
    check(req.headers.host===host&&(!req.headers.origin||req.headers.origin==='http://'+host))
    const url=req.url
    if(req.method==='GET'&&Object.hasOwn(files,url)){
      const [file,type]=files[url]
      res.setHeader('Content-Type',type+'; charset=utf-8')
      return res.end(fs.readFileSync(file))
    }
    if(req.method==='GET'&&url==='/state')return json(state())
    if(req.method==='GET'&&/^\/video\/[a-f0-9]{64}$/.test(url)){
      const file=dir+url.slice(7)+'.mp4'
      const size=fs.statSync(file).size
      const range=req.headers.range?.match(/^bytes=(\d+)-(\d*)$/)
      const start=Number(range?.[1]||0),end=Math.min(size-1,Number(range?.[2]||size-1))
      check(start<=end)
      res.writeHead(range?206:200,{'Content-Type':'video/mp4','Accept-Ranges':'bytes','Content-Length':end-start+1,
        ...(range?{'Content-Range':`bytes ${start}-${end}/${size}`}:{})})
      return fs.createReadStream(file,{start,end}).on('error',()=>res.destroy()).pipe(res)
    }
    check(req.method==='POST'&&req.headers['x-gfiel']==='1'&&req.headers.origin==='http://'+host)
    const chunks=[]
    let len=0
    for await(const chunk of req){len+=chunk.length;check(len<=(url==='/add'?101*1024**2:65536));chunks.push(chunk)}
    check(!busy,'Sinxronlash tugagach qayta urinib ko‘ring.')
    const data=Buffer.concat(chunks)
    if(url==='/add'){
      const form=await new Response(data,{headers:{'Content-Type':req.headers['content-type']}}).formData()
      const file=form.get('file'),bytes=Buffer.from(await file.arrayBuffer())
      check(!busy)
      add(file.name,form.get('text'),bytes)
    }else{
      const {key,id,step,text}=JSON.parse(data)
      const i=s.items.findIndex(v=>v.id===id),v=s.items[i]
      if(url==='/connect'){
        check(typeof key==='string'&&/^[!-~]{10,4096}$/.test(key),'Kalitni tekshiring.')
        atomic(secret,key)
        s.enabled=true;s.error='';s.next=0
      }else if(url==='/pause')s.enabled=false
      else if(url==='/start'){check(connected());s.enabled=true;s.next=0}
      else if(url==='/forget'){s.enabled=false;fs.rmSync(secret,{force:true})}
      else if(url==='/retry'){
        check(['pending','missing','error'].includes(v?.state))
        s.items[i]={id,name:v.name,text:v.text,state:'local'}
      }else{
        check(v?.state==='local')
        if(url==='/move'){
          check([1,-1].includes(step))
          let j=i+step
          while(s.items[j]&&s.items[j].state!=='local')j+=step
          if(s.items[j])[s.items[i],s.items[j]]=[s.items[j],v]
        }else if(url==='/edit'){
          check(text.trim()&&[...text.trim()].length<=2200&&!s.items.some(a=>a!==v&&a.text===text.trim()),'Captionni tekshiring.')
          v.text=text.trim()
        }else if(url==='/remove'){
          s.items.splice(i,1);save();fs.unlinkSync(dir+id+'.mp4')
        }else throw new Issue('Noma’lum amal.')
      }
    }
    save()
    if(['/connect','/start'].includes(url))void sync()
    json({ok:true})
  }catch(e){
    res.statusCode=400
    json({error:e instanceof Issue?e.message:'Amal bajarilmadi.'})
  }
}).listen(4837,'127.0.0.1',()=>{
  console.log('http://'+host)
  const tick=()=>{if(!s.next||s.next<=Date.now())void sync()}
  setInterval(tick,30000);tick()
})
