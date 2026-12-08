import {db} from 'hatchable';
export function persistence(){
 let original;
 return {
 async get(key){
 if(key==='workspace-v1'){
 const {rows}=await db.query('SELECT payload,revision FROM fleet_workspace WHERE id=$1',[key]);if(!rows.length)return null;
 const state=typeof rows[0].payload==='string'?JSON.parse(rows[0].payload):rows[0].payload;original=new Set(state.members.filter(m=>!m.disabled).map(m=>m.email));
 return {etag:rows[0].revision,json:async()=>state};
 }
 const {rows}=await db.query("SELECT mime,encode(data,'base64') AS data FROM fleet_attachments WHERE id=$1",[key]);if(!rows.length)return null;
 return {body:Buffer.from(rows[0].data,'base64'),httpMetadata:{contentType:rows[0].mime}}
 },
 async put(key,value,options){
 if(key==='workspace-v1'){
 const state=JSON.parse(value),enabled=new Set(state.members.filter(m=>!m.disabled).map(m=>m.email));
 const added=[...enabled].filter(email=>!original.has(email));
 const removed=[...original].filter(email=>!enabled.has(email));
 const result=await db.query('WITH updated AS (UPDATE fleet_workspace SET payload=$1::jsonb, revision=revision+1 WHERE id=$2 AND revision=$3 RETURNING id), invitations AS (INSERT INTO invited_users(email) SELECT address.email FROM updated CROSS JOIN jsonb_array_elements_text($4::jsonb) AS address(email) WHERE NOT EXISTS (SELECT 1 FROM users WHERE lower(users.email)=address.email) ON CONFLICT DO NOTHING), withdrawn AS (DELETE FROM invited_users WHERE EXISTS (SELECT 1 FROM updated) AND email IN (SELECT jsonb_array_elements_text($5::jsonb))) SELECT id FROM updated',[value,key,options.onlyIf.etagMatches,JSON.stringify(added),JSON.stringify(removed)]);return result.rows.length>0;
 }
 await db.query("INSERT INTO fleet_attachments(id,mime,data) VALUES ($1,$2,decode($3,'base64'))",[key,options?.httpMetadata?.contentType||'application/octet-stream',Buffer.from(value).toString('base64')]);return true
 },
 async delete(keys){for(const key of keys)await db.query('DELETE FROM fleet_attachments WHERE id=$1',[key])}
 }
}