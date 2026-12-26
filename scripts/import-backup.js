import 'dotenv/config';
import {readFile} from 'node:fs/promises';
import mongoose from 'mongoose';
import {connectDatabase,initializeDatabase,importFreshState} from '../server/db.js';
import {convertLegacy,validateBackup} from '../server/backup.js';
try{
 const path=process.argv[2];if(!path)throw Error('Usage: npm run backup:import -- path/to/backup.json [--legacy]');
 const data=JSON.parse(await readFile(path,'utf8'));
 if(data.schema===1&&!process.argv.includes('--legacy'))throw Error('Version 1 backup: pass --legacy to acknowledge historical rental dates will be estimated from invoice snapshots.');
 const state=data.schema===1?convertLegacy(data):validateBackup(data);
 await connectDatabase();await initializeDatabase();await importFreshState(state);
 console.log('Import complete: '+state.rooms.length+' rooms, '+state.bills.length+' invoices, '+state.payments.length+' payments. Review rental dates, rates and balances before use.');
}catch(e){console.error('Import stopped:',e.name==='MongoServerSelectionError'?'Check Atlas database connectivity.':e.message.replace(/mongodb(?:\+srv)?:\/\/[^\s]+/gi,'[database URI redacted]'));process.exitCode=1;}finally{await mongoose.disconnect();}
