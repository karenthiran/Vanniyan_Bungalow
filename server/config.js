import 'dotenv/config';
export function config(){
 const secret=process.env.JWT_SECRET??'';
 if(secret.length<32||secret.startsWith('CHANGE_ME'))throw new Error('Configure a random JWT_SECRET of at least 32 characters in .env.');
 const secure=process.env.COOKIE_SECURE==='true',production=process.env.NODE_ENV==='production';
 if(production&&!secure)throw Error('Production requires COOKIE_SECURE=true and HTTPS.');
 if(process.env.APP_ORIGIN){const u=new URL(process.env.APP_ORIGIN);if(u.origin!==process.env.APP_ORIGIN)throw Error('APP_ORIGIN must be an origin without trailing slash or path.');if(production&&u.protocol!=='https:')throw Error('Production APP_ORIGIN must use HTTPS.');}
 return {secret,secure,production,appOrigin:process.env.APP_ORIGIN||'',trustProxy:process.env.TRUST_PROXY==='true',port:Number(process.env.PORT||5000),host:process.env.HOST||'127.0.0.1'};
}
