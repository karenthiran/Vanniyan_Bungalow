import {randomUUID} from 'node:crypto';
import bcrypt from 'bcryptjs';
import {User,Audit} from './models.js';
import {text,RuleError} from '../shared/domain.js';
export const identify=u=>u?{id:u._id,name:u.name,email:u.email,role:u.role,active:u.active,sessionVersion:u.sessionVersion}:null;
export const publicUser=u=>({id:u.id??u._id,name:u.name,email:u.email,role:u.role,active:u.active});
export function normalizeEmail(value){const email=text(value,'Email address',150,true).toLowerCase();if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw new RuleError('Enter a valid email address.');return email;}
export function checkPassword(password){if(typeof password!=='string'||password.length<12||Buffer.byteLength(password,'utf8')>72)throw new RuleError('Password must be at least 12 characters and no more than 72 UTF-8 bytes.');return password;}
const passwordHash=password=>bcrypt.hash(checkPassword(password),12);
const audit=async(actor,action,entity)=>Audit.create({_id:randomUUID(),actorId:actor.id,actorName:actor.name,action,entity,timestamp:new Date()});
export async function createAccount({name,email,password,role='staff'}){
 if(!['admin','staff'].includes(role))throw new RuleError('Invalid role.');
 const doc={_id:randomUUID(),name:text(name,'Name',120,true),email:normalizeEmail(email),passwordHash:await passwordHash(password),role,active:true,sessionVersion:0,createdAt:new Date()};
 try{return identify(await User.create(doc));}catch(e){if(e.code===11000)throw new RuleError('An account with this email already exists.',409);throw e;}
}
// Always perform a hash comparison for unknown email to reduce account enumeration.
const dummyHash=bcrypt.hashSync('Vanniyan invalid account timing placeholder',12);
export const userRepository={
 async authenticate(email,password){
  if(typeof email!=='string'||email.length>150||typeof password!=='string'||Buffer.byteLength(password)>72)return null;
  const u=await User.findOne({email:email.trim().toLowerCase()}).select('+passwordHash').lean();
  const valid=await bcrypt.compare(password,u?.passwordHash||dummyHash);
  return valid&&u?.active?identify(u):null;
 },
 async get(id){if(typeof id!=='string'||id.length>100)return null;return identify(await User.findById(id).lean());},
 async list(){const rows=await User.find({}).sort({createdAt:1}).lean();return rows.map(publicUser);},
 async createStaff(data,actor){const u=await createAccount({...data,role:'staff'});await audit(actor,'user.create',u.email);return publicUser(u);},
 async updateStaff(id,data,actor){
  const u=await User.findOne({_id:id,role:'staff'}).select('+passwordHash');if(!u)throw new RuleError('Staff member not found.',404);
  if(typeof data.active==='boolean'&&data.active!==u.active){u.active=data.active;u.sessionVersion+=1;}
  if(data.password){u.passwordHash=await passwordHash(data.password);u.sessionVersion+=1;}
  if(data.name!==undefined)u.name=text(data.name,'Name',120,true);
  await u.save();await audit(actor,'user.update',u.email);return publicUser(u);
 },
 async changePassword(id,oldPassword,newPassword,actor){
  const u=await User.findById(id).select('+passwordHash');
  if(!u||typeof oldPassword!=='string'||Buffer.byteLength(oldPassword)>72||!await bcrypt.compare(oldPassword,u.passwordHash))throw new RuleError('Current password is incorrect.',400);
  u.passwordHash=await passwordHash(newPassword);u.sessionVersion+=1;await u.save();await audit(actor,'user.password',u.email);return identify(u);
 },
 async activity(){return (await Audit.find({}).sort({timestamp:-1}).limit(250).lean()).map(({_id,actorName,action,entity,timestamp})=>({id:_id,actorName,action,entity,timestamp}));}
};
