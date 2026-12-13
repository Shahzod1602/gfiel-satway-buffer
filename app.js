const $=id=>document.getElementById(id)
const el=(tag,text='',cls='')=>Object.assign(document.createElement(tag),{textContent:text,className:cls})
const btn=(label,fn,cls='')=>Object.assign(el('button',label,cls),{onclick:()=>run(fn)})
const labels={local:'Lokal',scheduled:'Rejada',sent:'Chiqdi',sending:'Yuborilmoqda',missing:'Topilmadi',pending:'Noaniq',error:'Xato'}
function date(t){
  const iso=new Date(new Date(t).getTime()+5*3600000).toISOString()
  const month='yan fev mar apr may iyn iyl avg sen okt noy dek'.split(' ')[Number(iso.slice(5,7))-1]
  return iso.slice(8,10)+' '+month+' · '+iso.slice(11,16)
}
let s,filter=0,previous=''
async function run(fn){
  $('warning').textContent=''
  try{await fn();await load()}catch(e){$($('modal').open?'warning':'error').textContent=e.message}
}
async function post(url,data={}){
  const r=await fetch('/'+url,{method:'POST',headers:{'X-Gfiel':'1'},body:data instanceof FormData?data:JSON.stringify(data)})
  const result=await r.json()
  if(!r.ok)throw new Error(result.error)
}
async function load(){
  const data=await (await fetch('/state')).text()
  if(data===previous)return
  s=JSON.parse(data)
  previous=data
  $('count').textContent=(s.remote?.length??'—')+' / 10'
  $('meter').replaceChildren(...Array.from({length:10},(_,i)=>el('div','',i<s.remote?.length?'on':'')))
  $('status').textContent=s.busy?'Buffer tekshirilmoqda…':!s.connected?'API kaliti ulanmagan':!s.enabled?'Pauzada':s.error?'Tekshiruvda xato':s.checked?'Oxirgi tekshiruv · '+date(s.checked):'Tekshiruv kutilmoqda'
  $('settings').textContent=s.connected?'Buffer sozlamalari':'Buffer’ni ulash'
  $('controls').hidden=!s.connected
  $('pause').textContent=s.enabled?'Pauza':'Davom etish'
  $('sync').hidden=!s.enabled
  $('sync').disabled=$('pause').disabled=s.busy
  $('notice').textContent=!s.connected?'Videolar shu Mac’da saqlangan. Rejalashtirish uchun Buffer’ni ulang.':s.enabled&&s.next?'Keyingi tekshiruv · '+date(s.next):'Faqat @satway.online uchun'
  $('error').textContent=s.error||''
  render()
}
function render(){
  const local=s.items.filter(v=>v.state==='local')
  const groups=[s.items,local,s.items.filter(v=>['scheduled','sending'].includes(v.state)),s.items.filter(v=>v.state==='sent')]
  $('filters').replaceChildren(...['Barchasi','Lokal','Rejada','Chiqdi'].map((name,i)=>btn(name+' '+groups[i].length,()=>{filter=i;render()},filter===i?'active':'')))
  $('total').textContent='Jami '+s.items.length+' ta video'
  $('list').replaceChildren()
  if(!groups[filter].length)$('list').append(el('p','Bu bo‘limda video yo‘q.'))
  for(const v of groups[filter]){
    const row=el('div','','row'),media=btn('',()=>detail(v),'media')
    const preview=Object.assign(el('video'),{src:'/video/'+v.id+'#t=0.2',muted:true,preload:'metadata'})
    const title=el('div',v.name)
    title.append(el('span',v.text.split('\n')[0]))
    media.append(preview,title)
    const when=el('div',v.dueAt?date(v.dueAt):'—','date')
    if(v.state==='local')when.append(el('small','Taxminiy'))
    const order=el('div','','order')
    if(v.state==='local')for(const step of [-1,1]){
      const b=btn(step<0?'↑':'↓',()=>post('move',{id:v.id,step}))
      b.disabled=!local[local.indexOf(v)+step]||s.busy
      order.append(b)
    }
    row.append(el('span',String(s.items.indexOf(v)+1).padStart(2,'0')),media,when,el('span',labels[v.state],'badge '+v.state),order)
    $('list').append(row)
  }
}
function openDialog(title,...nodes){
  $('warning').textContent=''
  $('title').textContent=title
  $('body').replaceChildren(...nodes)
  $('modal').showModal()
}
const closeDialog=()=>$('modal').close()
$('close').onclick=closeDialog
$('modal').onclose=()=>$('body').replaceChildren()
$('pause').onclick=()=>run(()=>post(s.enabled?'pause':'start'))
$('sync').onclick=()=>run(()=>post('start'))
$('settings').onclick=()=>{
  const key=Object.assign(el('input'),{type:'password',autocomplete:'off',placeholder:'Buffer API kaliti'})
  const link=Object.assign(el('a','Buffer’da kalit yaratish ↗'),{href:'https://publish.buffer.com/settings/api',target:'_blank',rel:'noreferrer'})
  openDialog('Buffer ulanishi',el('p','Kalit faqat shu Mac’da, faqat sizning hisobingiz o‘qiy oladigan faylda saqlanadi. Ulangach, Instagram @satway.online tekshiriladi va Buffer navbati avtomatik 10 tagacha to‘ldiriladi.'),link,el('p','Ruxsatlar · account:read, posts:read, posts:write, assets:write'),key,
    btn('Ulash va rejalashtirish',async()=>{await post('connect',{key:key.value.trim()});closeDialog()},'green'))
  if(s.connected)$('body').append(btn('Kalitni o‘chirish',async()=>{await post('forget');closeDialog()}))
}
function detail(v){
  const video=Object.assign(el('video'),{src:'/video/'+v.id,controls:true})
  const field=Object.assign(el('textarea'),{value:v.text,readOnly:v.state!=='local'})
  const action=async(op)=>{await post(op,{id:v.id,text:field.value});closeDialog()}
  openDialog(v.name,video,field)
  if(v.state==='local')$('body').append(btn('Saqlash',()=>action('edit'),'green'),btn('O‘chirish',()=>confirm('Lokal nusxa o‘chirilsinmi?')&&action('remove')))
  if(['missing','pending','error'].includes(v.state))$('body').append(btn('Lokal navbatga qaytarish',()=>confirm('Buffer va Instagram’da nusxa yo‘qligini tekshirdingizmi? Takroriy post chiqishi mumkin.')&&action('retry')))
}
$('upload').onclick=()=>{
  const files=Object.assign(el('input'),{type:'file',multiple:true,accept:'.mp4'})
  const md=Object.assign(el('input'),{type:'file',accept:'.md'})
  const fields=el('div')
  async function prepare(){
    const sections=(await md.files[0]?.text()||'').replaceAll('\r','').split(/^##\s+/m).slice(1)
    fields.replaceChildren()
    for(const f of [...files.files].sort((a,b)=>a.name.localeCompare(b.name,'uz',{numeric:true}))){
      const block=sections.find(x=>x.split('\n')[0].trim().endsWith(f.name))
      const area=Object.assign(el('textarea'),{placeholder:'Caption',value:block?.split('\n').slice(1).join('\n').replace(/\n---\s*$/,'').trim()||''})
      const group=el('div')
      group.append(el('b',f.name),area);group.file=f;fields.append(group)
    }
  }
  files.onchange=md.onchange=prepare
  const submit=btn('Navbatga qo‘shish',async()=>{
    if(!fields.children.length)throw new Error('MP4 tanlang.')
    submit.disabled=true
    const errors=[]
    try{
      for(const group of [...fields.children]){
        const data=new FormData()
        data.append('file',group.file);data.append('text',group.lastChild.value)
        try{await post('add',data);group.remove()}catch(e){errors.push(group.file.name+' · '+e.message)}
      }
      await load()
      if(errors.length)throw new Error(errors.join('\n'))
      closeDialog()
    }finally{submit.disabled=false}
  },'green')
  openDialog('Video yuklash',el('p','MP4 · har biri 100 MB gacha'),files,el('p','Ixtiyoriy captions.md · har bir sarlavha “## 01 — video.mp4” shaklida. Captionni qo‘lda ham yozish mumkin.'),md,fields,submit)
}
run(load)
setInterval(()=>load().catch(()=>{previous='';$('error').textContent='Lokal server bilan aloqa uzildi.'}),4000)
