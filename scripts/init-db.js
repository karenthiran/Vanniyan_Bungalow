import 'dotenv/config';
import mongoose from 'mongoose';
import {connectDatabase,initializeDatabase} from '../server/db.js';
try{await connectDatabase();await initializeDatabase();console.log('MongoDB database and indexes ready. The 14 rooms are initialized. Existing records were preserved.');}catch(e){console.error('Initialization failed:',e.name==='MongoServerSelectionError'?'Check your MongoDB Atlas connection and network access.':e.message.replace(/mongodb(?:\+srv)?:\/\/[^\s]+/gi,'[database URI redacted]'));process.exitCode=1;}finally{await mongoose.disconnect();}
