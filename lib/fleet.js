function driverMaster(s){
 const requirements=new Map(s.req.map(r=>[r.id,r]));
 const steps=['HR requirement created','Vendor submission','HR approval','Technical approval','Safety approval'];
 const personal={phone:'Mobile Number',dob:'Date of Birth',gender:'Gender',category:'Driver Category',location:'Location',address:'Address',city:'City',pin:'PIN Code',father:'Father Name',mother:'Mother Name',spouse:'Spouse Name',guarantor:'Guarantor Name'};
 const licence={licence:'DL Number',rto:'Issued by RTO',initialIssue:'DL Initial Issue Date',currentIssue:'DL Current Issue Date',validFrom:'DL Valid From',validTo:'DL Valid To',verified:'DL Verified',verifiedDate:'DL Verified Date'};
 const columns=['Driver Code','Driver Name',...Object.values(personal),...Object.values(licence),...steps.flatMap(step=>[step+' date (IST)',step+' time (IST)']),
 'Joining Date','Resignation Date','Last Working Day','Resignation Remarks','Resignation Recorded By','Resignation Entry Date (IST)','Resignation Entry Time (IST)'];
 function dateTime(at,knownDate){
 if(!at)return [knownDate||'',''];
 const local=new Date(Date.parse(at)+19800000).toISOString();
 return [local.slice(0,10),local.slice(11,19)];
 }
 const rows=s.people.map(p=>{
 const r=requirements.get(p.req),hr=p.hrDecision,t=p.technicalAssessment,a=p.safety;
 const hrApproved=hr?.result==='Approved';
 const technicalAt=t?.outcome==='Pass'?(t.decision?.at||(p.stage==='Written test'&&!p.sheet?p.technicalUpdate?.at:null)):null;
 const profile={...p.profile,phone:p.phone,licence:p.licence};
 profile.verified=typeof profile.verified==='boolean'?(profile.verified?'Yes':'No'):'';
 return [profile.code,p.name,...Object.keys(personal).map(key=>profile[key]),...Object.keys(licence).map(key=>profile[key]),...dateTime(r?.createdAt,r?.date),...dateTime(p.vendorEntry?.at,p.submittedOn),
 ...dateTime(hrApproved?hr.stamp?.at:null,hrApproved?hr.date:null),...dateTime(technicalAt),
 ...dateTime(a?.approvalStamp?.at||a?.approvedAt,p.stage==='Hired'?p.join:null),p.join,p.notice,p.last,p.last?p.reason:'',p.exitStamp?.name||p.exitStamp?.email,...dateTime(p.exitStamp?.at)];
 });
 return {title:'Driver Master Report',scope:'All records',columns,rows};
}
function reportData(s,period){
 const pay=s.runs[period]||monthly(s,period);
 const requirements=new Map(s.req.map(r=>[r.id,r]));
 const drivers=new Map(s.people.map(p=>[p.id,p]));
 const identity=['Driver Code','Driver Name','Requirement','Branch','Vendor'];
 function base(p){const r=requirements.get(p?.req)||{};return [p?.profile?.code,p?.name,r.title,r.branch,r.vendor]}
 const report=(title,columns,rows,scope='All records')=>({title,columns,rows,scope});
 const perDriver=(title,columns,make)=>report(title,[...identity,...columns],s.people.flatMap(p=>make(p).map(row=>[...base(p),...row])));
 const auditColumns=['Vendor name','Vendor entry date (IST)','Vendor entry time (IST)','Technical last updated by','Technical update date (IST)','Technical update time (IST)','Safety last updated by','Safety update date (IST)','Safety update time (IST)'];
 const reviewReport=(title,columns,make)=>perDriver(title,[...auditColumns,...columns],p=>{
 const updates=applicationUpdates(s,p).flatMap(r=>[r.user,r.date,r.time]);return make(p).map(row=>[...updates,...row]);
 });
 function register(title,data){return report(title,[...identity,'Date','Status'],Object.entries(data).filter(([key])=>key.slice(-10,-3)===period).sort(([a],[b])=>a.slice(-10).localeCompare(b.slice(-10))).map(([key,status])=>[...base(drivers.get(key.slice(0,-11))),key.slice(-10),status]),period)}
 return [
 driverMaster(s),
 report('Requirements',['Requirement','Branch','Vendor','Created','Required','Submitted','Hired','Open'],s.req.map(r=>{const apps=s.people.filter(p=>p.req===r.id),hired=apps.filter(p=>p.stage==='Hired').length;return [r.title,r.branch,r.vendor,r.date,r.count,apps.length,hired,Math.max(0,r.count-hired)]})),
 reviewReport('Hiring and HR review',['Application stage','HR decision','HR reviewer','HR decision date','Joining date','Rejection reason'],p=>[[p.stage,p.hrDecision?.result||(p.stage==='HR review'?'Pending':p.stage==='Rejected'?'Not recorded':'Approved'),p.hrDecision?.by,p.hrDecision?.date,p.join,p.stage==='Rejected'?p.reason:'']]),
 reviewReport('Technical assessments',['Date','Reviewer','Vehicle','Location','Test','Result','Outcome','Remarks'],p=>{const a=p.technicalAssessment;return a?a.results.map(t=>[a.date,a.reviewer,a.vehicle,a.location,t.label,t.result,a.outcome,a.remarks]):[]}),
 reviewReport('Written tests',['Application stage','Answer sheet','Upload date','Uploaded by'],p=>p.sheet||p.stage==='Written test'?[[p.stage,p.sheet?'Uploaded':'Pending',p.sheetDate,p.sheetBy]]:[]),
 reviewReport('Safety assessments',['Date','Reviewer','Location','Safety check','Result','Evidence count','Clearance','Approved by','Approved at','Remarks'],p=>{const a=p.safety;return a?a.results.map(t=>[a.date,a.reviewer,a.location,t.label,t.result,a.docs?.length||0,a.approvedAt?'Approved':p.stage==='Rejected'?'Rejected':a.passed?'Awaiting clearance':'Retraining required',a.approvedBy,a.approvedAt,a.remarks]):[]}),
 perDriver('Documents',['Source','Document type','Filename'],p=>[...(p.docs||[]).map(d=>['Vendor',d.kind,d.name]),...(p.safety?.docs||[]).map(d=>['Safety',d.kind,d.name]),...(p.sheet?[['Technical','Written test answer sheet','']]:[])]),
 perDriver('Hired drivers',['Joining date','Employment status','Last working day','Attendance ID'],p=>p.stage==='Hired'?[[p.join,p.last?(p.last<now()?'Exited':'Serving notice'):'Active',p.last,p.external]]:[]),
 register('Attendance',{...s.att,...s.leave}),register('Leave',s.leave),
 perDriver('Resignations',['Resignation date','Last working day','Reason'],p=>p.last?[[p.notice,p.last,p.reason]]:[]),
 report('Payroll',[...identity,'Month','Run status','Payable days','Missing days','Payable salary (INR)'],pay.map(row=>[...base(drivers.get(row.id)),period,s.runs[period]?'Finalized':'Draft',row.paid,row.missing,row.net]),period)
 ];
}

const safetyChecks=[
 ['induction','Site routes, speed limits and pedestrian zones'],
 ['ppe','PPE and seat-belt demonstration'],
 ['pretrip','Pre-trip safety checks and defect reporting'],
 ['reverse','Blind spots, reversing and banksman signals'],
 ['fatigue','Fatigue, distractions and fitness to drive'],
 ['loading','Loading, unloading and site exclusion zones'],
 ['incident','Emergency contacts, SOS and incident reporting']
];
const safetyFiles=['Signed safety induction','Completed safety checklist','Training certificate','Other safety evidence'];
const technicalChecks=[
 ['vehicle','Pre-trip vehicle inspection'],
 ['controls','Cab controls, mirrors and warning indicators'],
 ['start','Starting, clutch and gear control'],
 ['brake','Braking and stopping control'],
 ['road','Lane discipline, signals and traffic observation'],
 ['turn','Turning, clearance and vehicle handling'],
 ['reverse','Reversing and parking'],
 ['trailer','Trailer coupling and tipper controls (if applicable)']
];
const stages=['HR review','Technical review','Written test','Safety review','Hired'];
const now=()=>new Date(Date.now()+19800000).toISOString().slice(0,10);
function check(ok,msg){if(!ok)throw new Error(msg)}
function field(v){check(typeof v==='string'&&v.trim()&&v.length<=250,'Please complete every required field.');return v.trim()}
function day(v){check(/^\d{4}-\d\d-\d\d$/.test(v)&&new Date(v).toISOString().slice(0,10)===v,'Invalid date.');return v}
function allowed(role,...list){check(list.includes(role),'Your role cannot perform this action.')}
function monthly(s,month){
 check(/^\d{4}-(0[1-9]|1[0-2])$/.test(month),'Select a month.');
 const days=new Date(Date.UTC(+month.slice(0,4),+month.slice(5),0)).getUTCDate();
 return s.people.filter(p=>p.stage==='Hired'&&p.join<=month+'-'+days&&(!p.last||p.last>=month+'-01')).map(p=>{
 let paid=0,missing=0;for(let i=1;i<=days;i++){const date=month+'-'+String(i).padStart(2,'0');if(date<p.join||p.last&&date>p.last)continue;
 const status=s.leave[p.id+'_'+date]||s.att[p.id+'_'+date];if(!status)missing++;if(['Present','Paid leave','Paid off'].includes(status))paid++}
 return {name:p.name,id:p.id,paid,missing,net:Math.round(p.salary*paid/days*100)/100}
 })
}
function updateStamp(user){return {name:user.name||user.email,email:user.email,at:new Date().toISOString()}}
function applicationUpdates(s,p){
 const vendorEmail=s.req.find(r=>r.id===p.req)?.vendor;
 function row(label,stamp,email,at,date){
 const user=stamp?.name||s.members.find(m=>m.email===email)?.name||email||'';
 const instant=stamp?.at||at;
 const ist=instant?new Date(Date.parse(instant)+19800000).toISOString():'';
 return {label,user,date:ist.slice(0,10)||date||'',time:ist.slice(11,19)};
 }
 return [row('Vendor entry',p.vendorEntry,vendorEmail,null,p.submittedOn),
 row('Technical last update',p.technicalUpdate,p.sheetBy||p.technicalAssessment?.reviewer,null,p.sheetDate),
 row('Safety last update',p.safetyUpdate,p.safety?.approvedBy||p.safety?.reviewer,p.safety?.approvedAt)];
}
function visible(s,user){const hr=user.role==='HR', vendor=user.role==='Vendor';const req=s.req.filter(r=>!vendor||r.vendor===user.email);
 const people=s.people.filter(p=>req.some(r=>r.id===p.req)&&(!['Technical','Safety'].includes(user.role)|| (user.role==='Technical'?['Technical review','Written test']:['Safety review']).includes(p.stage))).map(p=>hr?{...p,updates:applicationUpdates(s,p)}:({id:p.id,req:p.req,name:p.name,licence:p.licence,phone:p.phone,stage:p.stage,sheet:!vendor&&!!p.sheet,...(user.role==='Safety'?{code:p.profile?.code,technicalAssessment:p.technicalAssessment,safety:p.safety}: {})}));
 const scopedReq=hr||vendor?req:req.filter(r=>people.some(p=>p.req===r.id)).map(({id,title,branch})=>({id,title,branch}));
 return {user,req:scopedReq,people,technicalChecks:hr||user.role==='Technical'?technicalChecks:[],safetyChecks:hr||user.role==='Safety'?safetyChecks:[],safetyFiles:hr||user.role==='Safety'?safetyFiles:[],members:hr?s.members:[],att:hr?s.att:{},leave:hr?s.leave:{},runs:hr?s.runs:{},synced:hr?s.synced:null}}
async function command(s,u,x,env){
 const role=u.role;const p=s.people.find(p=>p.id===x.id);const hr=()=>allowed(role,'HR');const unlocked=d=>check(!s.runs[d.slice(0,7)],'Payroll is finalized for this month.');
 switch(x.action){
 case 'member':{hr();const email=field(x.email).toLowerCase();check(/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)&&!s.members.some(m=>m.email===email),'Enter a new valid email.');allowed(x.role,'Vendor','Technical','Safety','HR');s.members.push({email,role:x.role,name:field(x.name)});break}
 case 'member-access':{
 hr();
 const member=s.members.find(m=>m.email===x.id);
 check(member&&member.email!==u.email,'Select another team member.');
 allowed(x.access,'Enabled','Disabled');
 allowed(x.role,'Vendor','Technical','Safety','HR');
 check(x.role==='Vendor'||member.role!=='Vendor'||!s.req.some(r=>r.vendor===member.email),
  'This vendor has assigned requirements. You can disable access and keep the vendor role.');
 member.role=x.role;
 member.disabled=x.access==='Disabled';
 break;
 }
 case 'require':{hr();check(s.members.some(m=>m.role==='Vendor'&&!m.disabled&&m.email===x.vendor),'Add or select a vendor first.');check(Number.isInteger(+x.count)&&+x.count>0&&+x.count<=1000,'Invalid headcount.');s.req.unshift({id:crypto.randomUUID(),title:field(x.title),branch:field(x.branch),vendor:x.vendor,count:+x.count,date:now(),createdAt:new Date().toISOString()});break}
 case 'apply':{allowed(role,'Vendor');check(x.formVersion===2,'Refresh to use the driver onboarding form.');const r=s.req.find(r=>r.id===x.req&&r.vendor===u.email);check(r,'Unknown requirement.');check(s.people.filter(p=>p.req===r.id&&p.stage==='Hired').length<r.count,'Requirement filled.');const licence=field(x.licence).toUpperCase();check(!s.people.some(p=>p.licence===licence&&p.stage!=='Rejected'&&(!p.last||p.last>=now())),'Driver already in process.');check(/^\d{10}$/.test(x.phone),'Enter a 10-digit phone.');const profile={};for(const k of ['category','gender','location','guarantor','city','rto','pin'])profile[k]=field(x[k]);
 const last=s.people.reduce((max,person)=>{
 const match=/^D(\d{6})$/i.exec(person.profile?.code||'');
 return match?Math.max(max,Number(match[1])):max;
 },0);
 check(last<999999,'Driver code sequence is full.');
 profile.code='D'+String(last+1).padStart(6,'0');
 check(/^[1-9]\d{5}$/.test(profile.pin),'Enter a 6-digit PIN code.');profile.dob=day(x.dob);check(profile.dob<=now(),'Birth date cannot be in the future.');
 for(const k of ['father','mother','spouse','address'])profile[k]=x[k]?field(x[k]):'';
 for(const k of ['validFrom','validTo','initialIssue','currentIssue','verifiedDate'])profile[k]=x[k]?day(x[k]):'';
 check(!profile.validFrom||!profile.validTo||profile.validTo>=profile.validFrom,'Validity end must follow validity start.');
 profile.verified=x.verified==='on';
 s.people.unshift({id:crypto.randomUUID(),req:r.id,name:field(x.name),phone:x.phone,licence,stage:stages[0],profile,vendorEntry:updateStamp(u),submittedOn:now(),docs:[]});break}
 case 'advance':case 'reject':{check(p&&p.stage===x.stage,'Application changed. Refresh and retry.');const i=stages.indexOf(p.stage);allowed(role,['HR','Technical','Technical','Safety'][i]);if(i===1||i===2)p.technicalUpdate=updateStamp(u);if(i===3)p.safetyUpdate=updateStamp(u);if(i===0)p.hrDecision={result:x.action==='advance'?'Approved':'Rejected',by:u.email,date:now(),stamp:updateStamp(u)};if(i===1){
 const results=technicalChecks.map(([key,label])=>{
 const result=x.results?.[key];check(['Pass','Fail'].includes(result)||(key==='trailer'&&result==='Not applicable'),'Complete every technical check.');
 return {label,result};
 });
 const failed=results.some(row=>row.result==='Fail');
 check(x.action===(failed?'reject':'advance'),'The decision must match the recorded results.');
 const date=day(x.testDate);check(date<=now(),'Test date cannot be in the future.');
 const remarks=x.remarks||failed?field(x.remarks):'';
 p.technicalAssessment={decision:p.technicalUpdate,results,date,vehicle:field(x.vehicle),location:field(x.location),reviewer:u.email,remarks,outcome:failed?'Fail':'Pass'};
 if(failed)x.reason=remarks;
 }
 if(x.action==='reject'){p.stage='Rejected';p.reason=field(x.reason);break}
 if(i===0){p.salary=Number(x.salary);check(Number.isFinite(p.salary)&&p.salary>0,'Enter a positive monthly salary.');p.external=field(x.external);check(!s.people.some(q=>q.id!==p.id&&q.external===p.external&&q.stage!=='Rejected'),'Attendance ID already assigned.')}
 if(i===2){check(typeof x.sheet==='string'&&x.sheet.length<4200000&&/^data:(application\/pdf|image\/(jpeg|png));base64,/.test(x.sheet),'Upload a PDF, JPG or PNG under 3 MB.');const file=Uint8Array.from(atob(x.sheet.split(',')[1]),c=>c.charCodeAt(0)).buffer;const bytes=new Uint8Array(file);check(bytes.length>4&&((bytes[0]===37&&bytes[1]===80)||(bytes[0]===255&&bytes[1]===216)||(bytes[0]===137&&bytes[1]===80)),'Invalid test file.');const key='tests/'+crypto.randomUUID();await env.BUCKET.put(key,file,{httpMetadata:{contentType:x.sheet.slice(5,x.sheet.indexOf(';'))}});p.sheet=key;p.sheetDate=now();p.sheetBy=u.email;p.sheetStamp=p.technicalUpdate}
 if(i===3){check(p.safety?.passed&&p.safety.docs.length&&x.revision===p.safety.revision,'Save and review a passing safety assessment with evidence before hiring.');p.safety.approvalStamp=p.safetyUpdate;p.safety.approvedBy=u.email;p.safety.approvedAt=new Date().toISOString();check(p.sheet,'Written test required.');check(s.people.filter(q=>q.req===p.req&&q.stage==='Hired').length<s.req.find(r=>r.id===p.req).count,'Requirement filled.');p.join=now();unlocked(p.join)}
 p.stage=stages[i+1];break}
 case 'leave':case 'mark':{hr();check(p?.stage==='Hired','Select a hired driver.');const from=day(x.date),end=x.action==='leave'?day(x.end):from;check(from>=p.join&&end>=from&&(!p.last||end<=p.last)&&Date.parse(end)-Date.parse(from)<=366*86400000,'Dates outside employment or range too long.');const leave=x.action==='leave';allowed(x.status,...(leave?['Paid leave','Unpaid leave','Clear leave']:['Present','Absent','Paid off']));for(let t=Date.parse(from);t<=Date.parse(end);t+=86400000){const d=new Date(t).toISOString().slice(0,10);unlocked(d);const k=p.id+'_'+d;if(x.status==='Clear leave')delete s.leave[k];else (leave?s.leave:s.att)[k]=x.status;if(!leave)s.manual[k]=true}break}
 case 'exit':{hr();check(p?.stage==='Hired'&&!p.last,'Select a driver without an exit.');const last=day(x.last),notice=day(x.notice);check(notice>=p.join&&last>=notice&&!Object.keys(s.runs).some(m=>m>=last.slice(0,7)),'Check employment dates and finalized months.');Object.assign(p,{last,notice,reason:field(x.reason),exitStamp:updateStamp(u)});break}
 case 'sync':{hr();check(env.ATTENDANCE_URL,'Attendance API is awaiting configuration.');const response=await fetch(env.ATTENDANCE_URL,{redirect:'error',headers:env.ATTENDANCE_TOKEN?{Authorization:'Bearer '+env.ATTENDANCE_TOKEN}:{}});check(response.ok,'Attendance provider unavailable.');const payload=await response.json();const rows=Array.isArray(payload)?payload:payload.records;check(Array.isArray(rows),'Expected an array of attendance records.');let count=0,skipped=0;for(const r of rows){const driver=s.people.find(p=>p.external===String(r.driver_id)&&p.stage==='Hired');const date=day(r.date);allowed(r.status,'Present','Absent','Paid off');const k=driver?.id+'_'+date;if(!driver||date<driver.join||driver.last&&date>driver.last||s.runs[date.slice(0,7)]||s.manual[k]){skipped++;continue}s.att[k]=r.status;count++}s.synced=now()+' · '+count+' imported, '+skipped+' skipped';break}
 case 'final':{hr();const rows=monthly(s,x.month);check(!s.runs[x.month]&&rows.length&&rows.every(r=>!r.missing)&&x.month<now().slice(0,7),'Finalize a completed month after resolving missing attendance.');s.runs[x.month]=rows;break}
 default:throw new Error('Unknown operation.')}
}
export default {async fetch(req,env){try{
 const url=new URL(req.url);
 const email=req.headers.get('oai-authenticated-user-email')?.toLowerCase();check(email,'Please sign in to open FleetDesk.');const bucket=env.BUCKET;check(bucket,'Workspace storage unavailable.');
 const key='workspace-v1',obj=await bucket.get(key);check(obj,'Workspace setup is pending.');
 const s=await obj.json();const u=s.members.find(m=>m.email===email);if(!u||u.disabled)return Response.json({error:'Contact HR to enable access for this email.'},{status:403,headers:{'Cache-Control':'no-store'}});const view=visible(s,u);
 if(url.pathname==='/state')return Response.json(view);
 if(url.pathname==='/reports'){allowed(u.role,'HR');const period=url.searchParams.get('month');check(/^\d{4}-(0[1-9]|1[0-2])$/.test(period),'Select a valid report month.');return Response.json(reportData(s,period),{headers:{'Cache-Control':'private, no-store'}})}
 if(url.pathname==='/pay'){allowed(u.role,'HR');const month=url.searchParams.get('month');return Response.json(s.runs[month]||monthly(s,month))}
 if(url.pathname==='/profile'||url.pathname==='/document'){
 const p=s.people.find(q=>q.id===url.searchParams.get('id'));
 const safetyDoc=url.pathname==='/document'&&url.searchParams.get('scope')==='safety';
 if(safetyDoc)check(p&&(u.role==='HR'||u.role==='Safety'&&p.stage==='Safety review'),'Safety document unavailable.');
 else check(p&&(u.role==='HR'||u.role==='Vendor'&&s.req.some(r=>r.id===p.req&&r.vendor===u.email)),'Application unavailable.');
 const docs=(safetyDoc?p.safety?.docs:p.docs)||[];if(url.pathname==='/profile')return Response.json({name:p.name,phone:p.phone,licence:p.licence,...p.profile,docs:docs.map(({kind,name,type},index)=>({kind,name,type,index}))},{headers:{'Cache-Control':'no-store'}});
 const d=docs[Number(url.searchParams.get('index'))];check(d,'Attachment unavailable.');const f=await bucket.get(d.key);check(f,'File unavailable.');return new Response(f.body,{headers:{'Content-Type':d.type,'Content-Disposition':(url.searchParams.get("view")==="preview"&&["image/jpeg","image/png","application/pdf"].includes(d.type)?"inline":"attachment")+"; filename*=UTF-8''"+encodeURIComponent(d.name),'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}})}
 if(['/onboard','/safety-assessment'].includes(url.pathname)){
 const safety=url.pathname==='/safety-assessment';
 allowed(u.role,safety?'Safety':'Vendor');check(req.method==='POST'&&req.headers.get('origin')===url.origin,'Unsupported request.');
 const form=await req.formData();const x={};for(const [k,v] of form)if(typeof v==='string')x[k]=v;
 let p;const files=[];
 if(safety){
 p=s.people.find(q=>q.id===x.id);check(p?.stage==='Safety review'&&p.sheet,'Driver is not awaiting safety review.');
 check((p.safety?.revision||'')===x.revision,'Assessment changed. Refresh and review again.');
 const date=day(x.date);check(date<=now(),'Test date cannot be in the future.');
 const results=safetyChecks.map(([key,label])=>{allowed(x[key],'Pass','Needs retraining');return {key,label,result:x[key]}});
 const passed=results.every(row=>row.result==='Pass');check(x.reviewed==='on','Confirm that you reviewed the written test.');
 p.safetyUpdate=updateStamp(u);
 p.safety={assessor:p.safetyUpdate,date,location:field(x.location),results,passed,remarks:x.remarks||!passed?field(x.remarks):'',reviewer:u.email,revision:crypto.randomUUID(),docs:p.safety?.docs||[]};
 }else{await command(s,u,{...x,action:'apply',formVersion:2},env);p=s.people[0]}

 for(const kind of (safety?safetyFiles:['Passport-size Photo','Aadhaar','PAN','DL','Other'])){const items=form.getAll(kind).filter(f=>typeof f!=='string'&&f.name);
 check(items.length<=(kind==='Other'?5:1),'Too many files for '+kind+'.');
 for(const file of items){check(file.size>0&&file.size<=3*1024*1024,'Each file must be up to 3 MB.');const b=new Uint8Array(await file.slice(0,8).arrayBuffer());
 const matches=arr=>arr.every((v,i)=>b[i]===v);
 const type=matches([37,80,68,70,45])?'application/pdf':matches([255,216,255])?'image/jpeg':matches([137,80,78,71,13,10,26,10])?'image/png':'';
 check(type,'Choose a valid PDF, JPG or PNG file.');if(kind==='Passport-size Photo')check(type==='image/png'||type==='image/jpeg','Choose a JPG or PNG for the passport-size photo.');files.push({file,meta:{key:(safety?'safety/':'onboarding/')+p.id+'/'+crypto.randomUUID(),kind,type,name:file.name.slice(-150)}})}}
 if(safety)check(p.safety.docs.length+files.length>0,'Attach at least one safety evidence document.');
 const uploaded=[];try{for(const {file,meta} of files){await bucket.put(meta.key,await file.arrayBuffer());uploaded.push(meta.key);(safety?p.safety.docs:p.docs).push(meta)}
 check(await bucket.put(key,JSON.stringify(s),{onlyIf:{etagMatches:obj.etag}}),'Another user saved a change. Please submit again.')}catch(e){if(uploaded.length)await bucket.delete(uploaded);throw e}
 return Response.json({...visible(s,u),assignedCode:p.profile?.code})}
 if(url.pathname==='/sheet'){const p=s.people.find(p=>p.id===url.searchParams.get('id'));check(p?.sheet&&u.role!=='Vendor'&&view.people.some(q=>q.id===p.id),'Sheet unavailable.');const f=await bucket.get(p.sheet);return new Response(f.body,{headers:{'Content-Type':f.httpMetadata.contentType,'Content-Disposition':'attachment; filename="written-test.'+({'application/pdf':'pdf','image/jpeg':'jpg','image/png':'png'}[f.httpMetadata.contentType])+'"','Cache-Control':'no-store'}})}
 check(req.method==='POST'&&url.pathname==='/action'&&req.headers.get('origin')===url.origin,'Unsupported request.');const payload=await req.json();check(payload.action!=='apply','Use the driver onboarding form.');await command(s,u,payload,env);check(await bucket.put(key,JSON.stringify(s),{onlyIf:{etagMatches:obj.etag}}),'Another user saved a change. Refresh and retry.');return Response.json(visible(s,u))
 }catch(e){return Response.json({error:e.message},{status:400,headers:{'Cache-Control':'no-store'}})}}}