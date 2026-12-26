export class ApiError extends Error{constructor(message,status){super(message);this.status=status}}
export async function api(path,method='GET',data){
 const res=await fetch('/api'+path,{method,credentials:'same-origin',headers:{'Accept':'application/json',...(method!=='GET'?{'Content-Type':'application/json'}:{})},...(method!=='GET'?{body:JSON.stringify(data??{})}:{})});
 const result=await res.json().catch(()=>({error:'The server returned an invalid response. Check that the backend is running.'}));
 if(!res.ok)throw new ApiError(result.error||'Request failed.',res.status);return result;
}
export function commandRoute(action,p){
 switch(action){
  case 'room.update':return ['PUT','/rooms/'+p.roomId];
  case 'tenant.assign':return ['POST','/rentals'];
  case 'rental.update':return ['PUT','/rentals/'+p.rentalId];
  case 'rental.checkout':return ['POST','/rentals/'+p.rentalId+'/checkout'];
  case 'reading.save':return ['PUT','/meter-readings/'+p.roomId+'/'+p.month];
  case 'bill.generate':return ['POST','/bills/generate'];
  case 'payment.record':return ['POST','/payments'];
  case 'solar.save':return ['PUT','/solar/'+p.month];
  case 'settings.save':return ['PUT','/settings'];
  default:throw Error('Unknown operation.');
 }
}
export function csv(rows){return '\ufeff'+rows.map(row=>row.map(value=>{let v=String(value??'');if(typeof value==='string'&&/^[=+@\-\t\r]/.test(v))v="'"+v;return '"'+v.replace(/"/g,'""')+'"'}).join(',')).join('\r\n');}
export function download(filename,content,type){const url=URL.createObjectURL(new Blob([content],{type}));const a=document.createElement('a');a.href=url;a.download=filename;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}
