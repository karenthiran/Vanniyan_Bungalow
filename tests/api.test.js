import test from 'node:test';
import assert from 'node:assert/strict';
import {createApp} from '../server/app.js';
import {emptyState,applyCommand,RuleError,currentMonth,day} from '../shared/domain.js';
test('Express API authentication, role checks, revision conflicts, billing and payment flow',async()=>{
 let state=emptyState(),revision=0;
 const store={snapshot:async()=>({state,revision}),performCommand:async({revision:r,action,input,user})=>{if(r!==revision)throw new RuleError('Revision conflict.',409);const next=applyCommand(state,action,input,user.role);state=next.state;revision++;return{state,revision,...next.result}}};
 const admin={id:'a',name:'Test Admin',email:'admin@example.test',role:'admin',active:true,sessionVersion:0},staff={id:'s',name:'Test Staff',email:'staff@example.test',role:'staff',active:true,sessionVersion:0};
 const users={authenticate:async(email,password)=>password==='test-password-123'?[admin,staff].find(u=>u.email===email):null,get:async id=>[admin,staff].find(u=>u.id===id),list:async()=>[admin,staff]};
 const app=createApp({cfg:{secret:'a-test-only-key-long-enough-to-sign-token',secure:false,production:false,trustProxy:false,appOrigin:''},store,users,serveFrontend:false});
 const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));const base='http://127.0.0.1:'+server.address().port;
 async function req(path,method='GET',body,cookie,origin){const r=await fetch(base+'/api'+path,{method,headers:{'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{}),...(origin?{Origin:origin}:{})},...(method!=='GET'?{body:JSON.stringify(body??{})}:{})});return{status:r.status,body:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0],setCookie:r.headers.get('set-cookie')}}
 try{
  assert.equal((await req('/state')).status,401);
  assert.equal((await req('/auth/login','POST',{email:admin.email,password:'wrong'})).status,401);
  const a=await req('/auth/login','POST',{email:admin.email,password:'test-password-123'}),s=await req('/auth/login','POST',{email:staff.email,password:'test-password-123'});
  assert.equal(a.status,200);assert.ok(a.setCookie.includes('HttpOnly'));assert.ok(a.setCookie.includes('SameSite=Strict'));assert.ok(a.cookie);
  assert.equal((await req('/admin/users','GET',undefined,s.cookie)).status,403);
  assert.equal((await req('/settings','PUT',{revision:0,input:{property:'Vanniyan',rate:45,fixed:0,dueDay:10,dueOffset:1}},s.cookie)).status,403);
  assert.equal((await req('/settings','PUT',{revision:0,input:{property:'Vanniyan',rate:45,fixed:0,dueDay:10,dueOffset:1}},a.cookie,'https://untrusted.example')).status,403);
  let x=await req('/settings','PUT',{revision:0,input:{property:'Vanniyan',rate:45,fixed:0,dueDay:10,dueOffset:1}},a.cookie);assert.equal(x.status,200);
  assert.equal((await req('/rentals','POST',{revision:0,input:{}},a.cookie)).status,409);
  x=await req('/rentals','POST',{revision:1,input:{roomId:1,name:'QA Tenant',rent:25000,deposit:1000,start:currentMonth()+'-01'}},a.cookie);assert.equal(x.status,200);
  x=await req('/meter-readings/1/'+currentMonth(),'PUT',{revision:2,input:{current:100,date:day(),rate:1}},s.cookie);assert.equal(x.status,200);assert.equal(x.body.state.readings[0].rate,45);
  assert.equal((await req('/bills/generate','POST',{revision:3,input:{month:currentMonth()}},s.cookie)).status,403);
  x=await req('/bills/generate','POST',{revision:3,input:{month:currentMonth(),total:1}},a.cookie);assert.equal(x.status,200);assert.equal(x.body.state.bills[0].total,29500);const b=x.body.state.bills[0];
  x=await req('/payments','POST',{revision:4,input:{billId:b.id,amount:10000,date:day(),method:'Cash'}},s.cookie);assert.equal(x.status,200);assert.equal(x.body.state.payments[0].amount,10000);
  assert.equal((await req('/payments','POST',{revision:5,input:{billId:b.id,amount:19501,date:day(),method:'Cash'}},s.cookie)).status,400);
  assert.equal((await req('/auth/logout','POST',{},a.cookie)).status,200);
 }finally{await new Promise(r=>server.close(r))}
});
