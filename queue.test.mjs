import test from 'node:test'
import assert from 'node:assert/strict'
import {BufferAPI,hash,refill,Issue} from './queue.mjs'

function fixture(n=11){
  const files=new Map(),items=[]
  for(let i=0;i<n;i++){
    const bytes=Buffer.from('video'+i),id=hash(bytes)
    files.set(id,bytes);items.push({id,text:'Test '+i,state:'local'})
  }
  const s={items},posts=[],created=[],uploads=[]
  const channel={service:'instagram',name:'@satway.online',id:'correct'}
  const api=new BufferAPI('fake',async(url,req)=>{
    if(url.startsWith('https://uploads.')){
      assert.equal(req.headers['Upload-Length'],String(req.body.length))
      uploads.push(req.body)
      return Response.json({id:'v'+uploads.length,status:'ready',type:'video'},{status:201})
    }
    const {query,variables}=JSON.parse(req.body)
    let data
    if(query.includes('organizations'))data={account:{organizations:[{id:'org'}]}}
    else if(query.includes('channels('))data={channels:[{...channel,id:'other',name:'unrelated'},channel]}
    else if(query.includes('posts(')){
      assert.equal(variables.id,'correct')
      const history=query.includes('[sent,error]')
      data={posts:{edges:posts.filter(p=>history===(p.status==='sent')).map(node=>({node})),pageInfo:{hasNextPage:false}}}
    }else{
      const input=variables.input
      assert.equal(input.channelId,'correct')
      assert.equal(input.metadata.instagram.type,'reel')
      created.push(input)
      const post={...input,id:'p'+created.length,status:'scheduled',assets:[input.assets[0].video]}
      posts.push(post)
      if(api.lost)throw new Error('timeout')
      data={createPost:{post}}
    }
    return Response.json({data})
  })
  const run=()=>refill(s,api,()=>{},id=>files.get(id),()=>Date.parse('2030-01-01T20:00:00Z'))
  return {run,s,posts,created,channel,uploads,api}
}
test('10 + 1, timezone, append and repeat sync',async()=>{
  const {run,posts,created,s}=fixture()
  await run();await run()
  assert.equal(created.length,10)
  assert.equal(created[0].dueAt,'2030-01-03T05:00:00.000Z')
  posts[0].status='sent'
  await run();await run()
  assert.equal(s.remote.length,10)
  assert.equal(created.length,11)
  assert.equal(created[10].dueAt,'2030-01-13T05:00:00.000Z')
  assert.equal(s.items[0].state,'sent')
})
test('existing queue and matching caption',async()=>{
  const {run,posts,created}=fixture()
  posts.push({id:'existing',channelId:'correct',status:'scheduled',text:'Test 0',dueAt:'2030-02-01T20:00:00Z'})
  await run()
  assert.equal(created.length,9)
  assert.equal(created[0].text,'Test 1')
  assert.equal(created[0].dueAt,'2030-02-03T05:00:00.000Z')
})
test('wrong channel, service, paused and changed ID fail before upload',async()=>{
  for(const changes of [{name:'satway.online.fake'},{service:'facebook'},{isQueuePaused:true},{isDisconnected:true},{id:'new'}]){
    const {run,channel,uploads,s}=fixture()
    s.channel='correct'
    Object.assign(channel,changes)
    await assert.rejects(run,Issue)
    assert.equal(uploads.length,0)
  }
})
test('lost mutation response recovers without re-posting',async()=>{
  const {run,s,created,api}=fixture(1)
  api.lost=true
  await assert.rejects(run,/timeout/)
  assert.equal(s.items[0].state,'pending')
  await run()
  assert.equal(s.items[0].state,'scheduled')
  assert.equal(created.length,1)
})
test('unknown outcome blocks another attempt',async()=>{
  const {run,posts,api,created}=fixture()
  api.lost=true
  await assert.rejects(run)
  posts.pop()
  await assert.rejects(run,Issue)
  assert.equal(created.length,1)
})
test('honors Retry-After',async()=>{
  const api=new BufferAPI('fake',async()=>new Response('',{status:429,headers:{'Retry-After':'738'}}))
  await assert.rejects(api.target(),e=>e.wait===738)
})
