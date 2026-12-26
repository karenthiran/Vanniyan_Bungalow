import mongoose from 'mongoose';
import { isDeepStrictEqual } from 'node:util';
import { randomUUID } from 'node:crypto';
import {collectionModels,models,Settings,Meta,Audit} from './models.js';
import {emptyState,applyCommand,RuleError} from '../shared/domain.js';
export async function connectDatabase(){
 const uri=process.env.MONGODB_URI;
 if(!uri||uri.includes('YOUR_CLUSTER')||uri.includes('DATABASE_PASSWORD'))throw Error('Set MONGODB_URI in .env to your MongoDB Atlas connection string.');
 await mongoose.connect(uri,{dbName:process.env.DB_NAME||'vanniyan_bungalow',serverSelectionTimeoutMS:12000,autoIndex:false});
}
function clean(doc){const {_id,__v,...rest}=doc;return rest;}
const asDocument=row=>({_id:String(row.id),...row});
export async function initializeDatabase(){
 // Create collections and indexes BEFORE using transactions (MongoDB Atlas replica set).
 for(const model of models){try{await model.createCollection();}catch(e){if(e.code!==48&&e.codeName!=='NamespaceExists')throw e;}await model.createIndexes();}
 const seed=emptyState(),session=await mongoose.startSession();
 try{await session.withTransaction(async()=>{
  const meta=await Meta.findById('property').session(session).lean();
  if(meta)return;
  await Meta.create([{_id:'property',revision:0}],{session});
  await Settings.create([{_id:'property',...seed.settings}],{session});
  await collectionModels.rooms.insertMany(seed.rooms.map(asDocument),{session});
 });}finally{await session.endSession();}
}
export async function readState(session){
 const s={schema:2};
 for(const [key,model] of Object.entries(collectionModels)){let query=model.find({}).lean();if(session)query=query.session(session);s[key]=(await query).map(clean);}
 let settings=Settings.findById('property').lean(),meta=Meta.findById('property').lean();if(session){settings=settings.session(session);meta=meta.session(session);}
 const config=await settings,m=await meta;if(!config||!m)throw Error('Database not initialized. Run npm run db:init.');
 s.settings=clean(config);s.rooms.sort((a,b)=>a.id-b.id);return {state:s,revision:m.revision};
}
export async function snapshot(){
 const session=await mongoose.startSession();
 try{return await session.withTransaction(()=>readState(session),{readConcern:{level:'snapshot'}});}finally{await session.endSession();}
}
async function writeDiff(prior,next,session){
 // Never delete normal operational records; checkout closes a rental.
 for(const [key,model] of Object.entries(collectionModels)){
  const old=new Map(prior[key].map(x=>[String(x.id),x]));const ops=[];
  for(const row of next[key]){
   const iid=String(row.id),before=old.get(iid);
   if(!before)ops.push({insertOne:{document:asDocument(row)}});
   else if(!isDeepStrictEqual(before,row))ops.push({replaceOne:{filter:{_id:iid},replacement:asDocument(row)}});
   old.delete(iid);
  }
  if(old.size)throw Error('Unexpected record deletion.');
  if(ops.length)await model.bulkWrite(ops,{session,ordered:true});
 }
 if(!isDeepStrictEqual(prior.settings,next.settings))await Settings.replaceOne({_id:'property'},{_id:'property',...next.settings},{session,runValidators:true});
}
export async function performCommand({revision,action,input,user}){
 if(!Number.isInteger(revision)||revision<0)throw new RuleError('A valid revision is required. Reload and retry.',400);
 const session=await mongoose.startSession();
 try{return await session.withTransaction(async()=>{
  const {state,revision:actual}=await readState(session);
  if(actual!==revision)throw new RuleError('Records were changed in another session. Reload the data and try again.',409);
  const {state:next,result,entity}=applyCommand(state,action,input,user.role);
  const changed=await Meta.updateOne({_id:'property',revision},{$inc:{revision:1}},{session});
  if(changed.matchedCount!==1)throw new RuleError('Data changed. Reload and try again.',409);
  await writeDiff(state,next,session);
  await Audit.create([{_id:randomUUID(),actorId:user.id,actorName:user.name,action,entity,timestamp:new Date()}],{session});
  return {state:next,revision:revision+1,...result};
 },{readConcern:{level:'snapshot'},writeConcern:{w:'majority'}});}finally{await session.endSession();}
}
// Used by the offline backup-import command only; never overwrites existing business data.
export async function importFreshState(next){
 const session=await mongoose.startSession();
 try{return await session.withTransaction(async()=>{
  const {state,revision}=await readState(session);
  if(revision!==0||['tenants','rentals','readings','bills','payments','solar'].some(k=>state[k].length))throw Error('Import requires a fresh database with no operational records or changes. Use a separate DB_NAME.');
  await Meta.updateOne({_id:'property',revision:0},{$inc:{revision:1}},{session});
  await writeDiff(state,next,session);
  await Audit.create([{_id:randomUUID(),actorId:'migration',actorName:'Backup import',action:'backup.import',entity:'Previous application records',timestamp:new Date()}],{session});
  return next;
 });}finally{await session.endSession();}
}
