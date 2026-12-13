import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'

export const hash = bytes => createHash('sha256').update(bytes).digest('hex')
const day = 86400000
const localDay = ms => Math.floor((ms + 5*3600000)/day)
export function slot(posts, now=Date.now()) {
  const last = Math.max(localDay(now), ...posts.map(p=>localDay(Date.parse(p.dueAt))))
  return new Date((last+1)*day+5*3600000).toISOString()
}
export function captions(md) {
  return new Map(md.replaceAll('\r','').split(/^##\s+/m).slice(1).map(section=>{
    const [header,...lines]=section.split('\n')
    return [header.replace(/^\d+\s*[-—–]\s*/, '').trim(),lines.join('\n').replace(/\n---\s*$/,'').trim()]
  }))
}
export class Issue extends Error {
  constructor(message,wait=0,rejected=false){super(message);this.wait=wait;this.rejected=rejected}
}
export function check(ok,message='Buffer javobi kutilgan shaklda emas.') {
  if(!ok) throw new Issue(message)
}
export class BufferAPI {
  constructor(key,request=fetch){this.key=key;this.request=request}
  async send(body, headers) {
    const media=!!headers
    const r=await this.request(media?'https://uploads.buffer.com/uploads':'https://api.buffer.com',{
      method:'POST',redirect:'error',signal:AbortSignal.timeout(media?180000:35000),
      headers:{Authorization:'Bearer '+this.key,...(headers||{'Content-Type':'application/json'})},
      body:media?body:JSON.stringify(body)
    })
    if(r.status===429) throw new Issue('Buffer so‘rov limiti tugadi.',Number(r.headers.get('retry-after'))||900,true)
    if([401,403].includes(r.status)) throw new Issue('Kalit yoki Buffer ruxsatlarini tekshiring.',14400,true)
    check(r.ok,'Buffer HTTP '+r.status)
    const json=await r.json()
    if(media) {
      check(json.id && json.type==='video' && json.status==='ready','Buffer videoni tayyorlay olmadi.')
      return json.id
    }
    check(!json.errors?.length && json.data,'Buffer so‘rovni bajarmadi. API ruxsatlarini tekshiring.')
    return json.data
  }
  query(query,variables={}){return this.send({query,variables})}
  async target(){
    const {account}=await this.query('{account{organizations{id}}}')
    const matches=[]
    for(const {id:org} of account.organizations){
      const {channels}=await this.query('query($org:OrganizationId!){channels(input:{organizationId:$org}){id name service isDisconnected isLocked isQueuePaused}}',{org})
      for(const c of channels) if(c.service==='instagram' && c.name.toLowerCase().replace(/^@/,'')==='satway.online') matches.push({...c,org})
    }
    check(matches.length===1,'Instagram @satway.online yagona kanal sifatida topilmadi.')
    const c=matches[0]
    check(c.id && c.org && !c.isDisconnected && !c.isLocked && !c.isQueuePaused,'Buffer’da kanal uzilgan, qulflangan yoki pauzada.')
    return c
  }
  async posts(c,history=false){
    const all=[]
    let after=null
    do {
      const {posts}=await this.query(`query($org:OrganizationId!,$id:ChannelId!){
        posts(first:50,after:${JSON.stringify(after)},input:{organizationId:$org,
          sort:[{field:dueAt,direction:desc}],filter:{channelIds:[$id],status:${history?'[sent,error]':'[scheduled,sending]'}}}){
          edges{node{id channelId status dueAt text assets{id}}} pageInfo{hasNextPage endCursor}
        }}`,{org:c.org,id:c.id})
      for(const {node:p} of posts.edges){
        check(p.channelId===c.id && p.id && (history || Number.isFinite(Date.parse(p.dueAt))))
        all.push(p)
      }
      if(history||!posts.pageInfo.hasNextPage) break
      check(posts.pageInfo.endCursor && posts.pageInfo.endCursor!==after && all.length<1000)
      after=posts.pageInfo.endCursor
    }while(true)
    return all
  }
  upload(c,bytes){
    const b=s=>Buffer.from(s).toString('base64')
    return this.send(bytes,{'Tus-Resumable':'1.0.0','Content-Type':'application/offset+octet-stream',
      'Upload-Length':String(bytes.length),'Upload-Metadata':'filename '+b('reel.mp4')+',organizationId '+b(c.org)})
  }
  async create(c,item){
    const input={channelId:c.id,text:item.text,dueAt:item.dueAt,mode:'customScheduled',schedulingType:'automatic',
      metadata:{instagram:{type:'reel',shouldShareToFeed:true}},assets:[{video:{id:item.asset}}]}
    const {createPost:r}=await this.query(`mutation($input:CreatePostInput!){createPost(input:$input){
      ... on PostActionSuccess{post{id channelId dueAt status}}
      ... on MutationError{message}
    }}`,{input})
    if(r?.message) throw new Issue('Buffer postni rad etdi. Kanal limiti, Reel va captionni tekshiring.',3600,true)
    check(r?.post?.id && r.post.channelId===c.id && r.post.status==='scheduled' && Date.parse(r.post.dueAt)===Date.parse(item.dueAt))
    return r.post
  }
}
const normalize=t=>t?.normalize().trim().replace(/\s+/g,' ')
export async function refill(s,api,save,read=id=>readFileSync('.private.nosync/'+id+'.mp4'),now=Date.now){
  const c=await api.target()
  check(!s.channel||s.channel===c.id,'Kanal ID o‘zgardi. Avtomatika to‘xtadi.')
  s.channel=c.id
  const refresh=async()=>{
    const posts=await api.posts(c)
    s.checked=now()
    s.remote=posts.map(({id,dueAt})=>({id,dueAt}))
    return posts
  }
  let active=await refresh()
  const known=[...active,...await api.posts(c,true)]
  for(const v of s.items){
    if(v.state==='sent') continue
    const p=known.find(p=>v.post?p.id===v.post:
      (v.asset && p.assets?.some(a=>a.id===v.asset)) || normalize(p.text)===normalize(v.text))
    if(p) Object.assign(v,{post:p.id,dueAt:p.dueAt,state:p.status})
    else if(v.post) v.state='missing'
  }
  save()
  check(!s.items.some(v=>['pending','missing','error'].includes(v.state)),'Noaniq yoki xatoli post bor. Buffer’da tekshiring.')
  for(const v of s.items){
    if(v.state!=='local') continue
    if(active.length>=10) break
    const bytes=read(v.id)
    check(hash(bytes)===v.id,'Lokal video o‘zgargan.')
    v.asset=await api.upload(c,bytes)
    active=await refresh()
    if(active.length>=10) break
    if(active.some(p=>normalize(p.text)===normalize(v.text))) throw new Issue('Navbat o‘zgardi. Qayta tekshiring.')
    v.dueAt=slot(active,now())
    v.state='pending'
    save()
    let post
    try{post=await api.create(c,v)}
    catch(e){
      if(e.rejected){v.state='local';delete v.dueAt;save()}
      throw e
    }
    Object.assign(v,{state:'scheduled',post:post.id})
    s.remote.push({id:post.id,dueAt:post.dueAt})
    save()
    const previous=s.remote
    active=await refresh()
    check(previous.every(a=>active.some(p=>p.id===a.id)),'Buffer navbatni yangilamoqda.')
  }
}
