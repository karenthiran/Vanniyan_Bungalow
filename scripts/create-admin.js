import 'dotenv/config';
import mongoose from 'mongoose';
import {connectDatabase,initializeDatabase} from '../server/db.js';
import {createAccount} from '../server/users.js';
import {createInterface} from 'node:readline/promises';
import {Writable} from 'node:stream';
let muted=false;
const output=new Writable({write(chunk,enc,cb){if(!muted)process.stdout.write(chunk);cb();}});
const rl=createInterface({input:process.stdin,output,terminal:!!process.stdin.isTTY});
try{
 const name=(await rl.question('Administrator name: ')).trim();
 const email=(await rl.question('Administrator email: ')).trim();
 process.stdout.write('Administrator password (min 12 characters, input hidden when terminal supports it): ');
 muted=true;const password=await rl.question('');muted=false;process.stdout.write('\nConfirm password: ');muted=true;const confirm=await rl.question('');muted=false;process.stdout.write('\n');
 if(password!==confirm)throw Error('Passwords do not match.');
 await connectDatabase();await initializeDatabase();
 await createAccount({name,email,password,role:'admin'});console.log('Administrator account created. Sign in using this email.');
}catch(e){console.error('Unable to create administrator:',e.name==='MongoServerSelectionError'?'Check Atlas database connectivity.':e.message.replace(/mongodb(?:\+srv)?:\/\/[^\s]+/gi,'[database URI redacted]'));process.exitCode=1;}finally{rl.close();await mongoose.disconnect();}
