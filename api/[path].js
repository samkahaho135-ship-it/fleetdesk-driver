import fleet from 'lib/fleet.js';
import {persistence} from 'lib/persistence.js';
export const access='user';
export const methods=['GET','POST'];
function multipart(req){
 const values=new Map(Object.entries(req.body||{}).map(([k,v])=>[k,[v]]));
 for(const part of req.files||[]){const bytes=Buffer.from(part.buffer);const file={name:part.filename,size:bytes.length,arrayBuffer:async()=>bytes,slice:(start,end)=>({arrayBuffer:async()=>bytes.subarray(start,end)})};const items=values.get(part.field)||[];items.push(file);values.set(part.field,items)}
 return {getAll:k=>values.get(k)||[],*[Symbol.iterator](){for(const [k,list] of values)for(const value of list)yield [k,value]}}
}
export default async function(req,res){
 const path=req.params.path,origin='https://fleetdesk-driver.hatchable.site';
 if(req.method==='POST'&&req.headers.origin!==origin)return res.status(403).json({error:'Invalid request origin.'});
 const url=new URL('/'+path,origin);for(const [k,v] of Object.entries(req.query||{}))url.searchParams.set(k,String(v));
 const email=req.user?.email;if(!email)return res.status(401).json({error:'Sign in to FleetDesk.'});
 const headers={get:k=>k==='oai-authenticated-user-email'?email:k==='origin'?req.headers.origin:null};
 const response=await fleet.fetch({url:url.href,method:req.method,headers,json:async()=>req.body,formData:async()=>multipart(req)},{BUCKET:persistence()});
 res.status(response.status);res.setHeader('Cache-Control','private, no-store');
 response.headers.forEach((v,k)=>res.setHeader(k,v));
 if((response.headers.get('content-type')||'').includes('json'))return res.json(await response.json());
 return res.send(Buffer.from(await response.arrayBuffer()));
}
