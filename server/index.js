import 'dotenv/config';
import mongoose from 'mongoose';
import {config} from './config.js';
import {connectDatabase,initializeDatabase,snapshot,performCommand} from './db.js';
import {userRepository} from './users.js';
import {createApp} from './app.js';
try{
 const cfg=config();
 await connectDatabase();await initializeDatabase();
 const app=createApp({cfg,store:{snapshot,performCommand},users:userRepository});
 const server=app.listen(cfg.port,cfg.host,()=>console.log('Vanniyan Bungalow API running on http://'+cfg.host+':'+cfg.port));
 const shutdown=()=>server.close(async()=>{await mongoose.disconnect();process.exit(0);});
 process.on('SIGTERM',shutdown);process.on('SIGINT',shutdown);
}catch(error){console.error('Startup failed:',error.name==='MongoServerSelectionError'?'Unable to connect to MongoDB. Check Atlas credentials, IP access list and cluster status.':error.message.replace(/mongodb(?:\+srv)?:\/\/[^\s]+/gi,'[database URI redacted]'));process.exitCode=1;}
