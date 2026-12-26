import express from 'express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import jwt from 'jsonwebtoken';
import {rateLimit} from 'express-rate-limit';
import {resolve} from 'node:path';
import {existsSync} from 'node:fs';
import {RuleError,previewBills} from '../shared/domain.js';
import {publicUser} from './users.js';
const cookieName='vb_session';
export function createApp({cfg,store,users,serveFrontend=true}){
 const app=express();
 app.disable('x-powered-by');
 if(cfg.trustProxy)app.set('trust proxy',1);
 app.use(helmet({contentSecurityPolicy:{directives:{defaultSrc:["'self'"],scriptSrc:["'self'"],styleSrc:["'self'","'unsafe-inline'"],imgSrc:["'self'","data:"],connectSrc:["'self'"],objectSrc:["'none'"],frameAncestors:["'none'"],upgradeInsecureRequests:cfg.production?[]:null}},strictTransportSecurity:cfg.production?undefined:false,crossOriginEmbedderPolicy:false}));
 app.use('/api',express.json({limit:'100kb'}),cookieParser(),(req,res,next)=>{
  res.setHeader('Cache-Control','no-store');
  if(!['GET','HEAD','OPTIONS'].includes(req.method)){
   // Cookies are same-site, and state-changing requests must originate from the app.
   const origin=req.get('origin'),fetchSite=req.get('sec-fetch-site');
   const expected=cfg.appOrigin||req.protocol+'://'+req.get('host');
   if(origin&&origin!==expected)return res.status(403).json({error:'Cross-origin requests are not allowed.'});
   if(fetchSite==='cross-site')return res.status(403).json({error:'Cross-site requests are not allowed.'});
   if(!req.is('application/json'))return res.status(415).json({error:'Use application/json.'});
  }next();
 });
 const cookieOpts={httpOnly:true,secure:cfg.secure,sameSite:'strict',path:'/',maxAge:8*60*60*1000};
 function signIn(res,user){const token=jwt.sign({sub:user.id,sv:user.sessionVersion},cfg.secret,{algorithm:'HS256',expiresIn:'8h',issuer:'vanniyan-bungalow',audience:'bungalow-admin'});res.cookie(cookieName,token,cookieOpts);}
 async function auth(req,res,next){
  try{
   const token=req.cookies[cookieName];if(!token)throw new RuleError('Sign in to continue.',401);
   let payload;try{payload=jwt.verify(token,cfg.secret,{algorithms:['HS256'],issuer:'vanniyan-bungalow',audience:'bungalow-admin'});}catch{throw new RuleError('Your session expired. Sign in again.',401);}
   const user=await users.get(payload.sub);if(!user?.active||payload.sv!==user.sessionVersion)throw new RuleError('Your session is no longer valid. Sign in again.',401);
   req.user=user;next();
  }catch(e){next(e);}
 }
 function admin(req,res,next){if(req.user.role!=='admin')return next(new RuleError('Administrator access required.',403));next();}
 const logLimiter=rateLimit({windowMs:15*60*1000,limit:20,standardHeaders:'draft-8',legacyHeaders:false,message:{error:'Too many sign-in attempts. Try again in 15 minutes.'}});
 const mutationLimiter=rateLimit({windowMs:60*1000,limit:120,standardHeaders:'draft-8',legacyHeaders:false,message:{error:'Too many requests. Please wait a moment.'}});
 app.get('/api/health',(req,res)=>res.json({ok:true}));
 app.post('/api/auth/login',logLimiter,async(req,res)=>{const user=await users.authenticate(req.body?.email,req.body?.password);if(!user)throw new RuleError('Invalid email or password.',401);signIn(res,user);res.json({user:publicUser(user)});});
 app.post('/api/auth/logout',auth,(req,res)=>{res.clearCookie(cookieName,{httpOnly:true,secure:cfg.secure,sameSite:'strict',path:'/'});res.json({ok:true});});
 app.get('/api/auth/me',auth,(req,res)=>res.json({user:publicUser(req.user)}));
 app.post('/api/auth/password',auth,logLimiter,async(req,res)=>{const u=await users.changePassword(req.user.id,req.body?.oldPassword,req.body?.newPassword,req.user);signIn(res,u);res.json({message:'Password changed. Other sessions are revoked.'});});
 app.get('/api/state',auth,async(req,res)=>res.json(await store.snapshot()));
 app.get('/api/bills/preview',auth,admin,async(req,res)=>{const {state,revision}=await store.snapshot();res.json({revision,...previewBills(state,req.query.month)});});
 const route=(verb,path,action,buildInput=(req)=>req.body?.input??{})=>app[verb]('/api'+path,auth,mutationLimiter,async(req,res)=>{
  const result=await store.performCommand({revision:req.body?.revision,action,input:buildInput(req),user:req.user});res.json(result);
 });
 const param=(key,name)=>req=>({...req.body?.input,[key]:req.params[name]});
 route('put','/rooms/:roomId','room.update',param('roomId','roomId'));
 route('post','/rentals','tenant.assign');
 route('put','/rentals/:rentalId','rental.update',param('rentalId','rentalId'));
 route('post','/rentals/:rentalId/checkout','rental.checkout',param('rentalId','rentalId'));
 route('put','/meter-readings/:roomId/:month','reading.save',req=>({...req.body?.input,roomId:req.params.roomId,month:req.params.month}));
 route('post','/bills/generate','bill.generate');
 route('post','/payments','payment.record');
 route('put','/solar/:month','solar.save',param('month','month'));
 route('put','/settings','settings.save');
 app.get('/api/admin/users',auth,admin,async(req,res)=>res.json({users:await users.list()}));
 app.post('/api/admin/users',auth,admin,mutationLimiter,async(req,res)=>res.status(201).json({user:await users.createStaff(req.body??{},req.user)}));
 app.put('/api/admin/users/:id',auth,admin,mutationLimiter,async(req,res)=>res.json({user:await users.updateStaff(req.params.id,req.body??{},req.user)}));
 app.get('/api/admin/activity',auth,admin,async(req,res)=>res.json({activity:await users.activity()}));
 app.use('/api',(req,res)=>res.status(404).json({error:'API endpoint not found.'}));
 if(serveFrontend){
  const dir=resolve(import.meta.dirname,'../dist');
  if(existsSync(resolve(dir,'index.html'))){
   app.use(express.static(dir,{index:false,maxAge:cfg.production?'1h':0}));
   app.get('/{*path}',(req,res)=>{res.setHeader('Cache-Control','no-cache');res.sendFile(resolve(dir,'index.html'));});
  }else app.get('/',(req,res)=>res.type('text').send('Vanniyan API running. Use npm run dev or npm run build.'));
 }
 app.use((error,req,res,next)=>{
  if(res.headersSent)return next(error);
  const status=error instanceof RuleError?error.status:error.status===413?413:error.type==='entity.parse.failed'?400:error.code===11000?409:500;
  if(status===500){console.error('API error:',error.name,error.code??'');}
  const message=status===500?'Server operation failed. Please retry or contact the administrator.':error.code===11000?'A duplicate record was prevented. Refresh and retry.':error.message;
  res.status(status).json({error:message});
 });
 return app;
}
