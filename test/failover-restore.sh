#!/usr/bin/env bash
# Isolated MongoDB 7 replica election, Storage Manager and cold restore smoke test.
set -euo pipefail
umask 077
here=$(cd -- "$(dirname -- "$0")" && pwd)
repo=$(cd "$here/.." && pwd)
command -v mongod >/dev/null && command -v nats-server >/dev/null || { echo "Install mongod and nats-server on PATH" >&2; exit 1; }
work=$(mktemp -d "${TMPDIR:-/tmp}/logarys-restore.XXXXXXXX")
trap 'rm -rf -- "$work"' EXIT
cd "$work"
export HOME="$work" TMPDIR="$work"
"$repo/node_modules/.bin/tsc" --project "$repo/tsconfig.build.json" --incremental false --outDir "$work/dist"
env -i PATH="$PATH" HOME="$work" TMPDIR="$work" NODE_PATH="$repo/node_modules" node --input-type=commonjs <<'JS'
const {spawn}=require("node:child_process");
const fs=require("node:fs");
const net=require("node:net");
const {setTimeout:pause}=require("node:timers/promises");
const {MongoClient}=require("mongodb");
const {NestFactory}=require("@nestjs/core");
const {connect,JSONCodec}=require("nats");
const {randomUUID,createHash}=require("node:crypto");
const assert=require("node:assert/strict");
const children=[];
const clients=new Set();
let app, nc;
const hosts=[], mongo=[];
const dbName="synthetic_restore_check";
const rsName="dry_restore_"+randomUUID().replaceAll("-","").slice(0,8);
const connOpts={serverSelectionTimeoutMS:1100,connectTimeoutMS:750,heartbeatFrequencyMS:500,maxPoolSize:4};
async function ports(n) {
  const handles=[];
  try {
    for(let i=0;i<n;i++) {
      const sock=net.createServer();
      await new Promise((ok,fail)=>sock.once("error",fail).listen(0,"127.0.0.1",ok));
      handles.push(sock);
    }
    return handles.map(s=>s.address().port);
  } finally {for(const handle of handles) handle.close()}
}
function service(exe,args,label){
  const fd=fs.openSync(label+".log","a");
  const child=spawn(exe,args,{stdio:["ignore",fd,fd]});
  fs.closeSync(fd);
  children.push(child);
  child.done=new Promise((resolve,reject)=>child.once("error",reject).once("exit",(code,signal)=>resolve({code,signal})));
  return child;
}
function mongodb(dir,port,repl=true){
  if(repl)fs.mkdirSync(dir);
  return service("mongod",[
    "--bind_ip","127.0.0.1","--port",String(port),"--nounixsocket",
    "--dbpath",process.cwd()+"/"+dir,"--wiredTigerCacheSizeGB","0.25",
    "--setParameter","diagnosticDataCollectionEnabled=false",
    "--setParameter","shutdownTimeoutMillisForSignaledShutdown=1000",
    ...repl?["--replSet",rsName,"--oplogSize","32"]:[],
  ],dir);
}
async function waitFor(description,probe,timeout=30000){
  const start=Date.now();
  let last;
  while(Date.now()-start < timeout) {
    for(const child of children) if(child.exitCode && child.exitCode!==0) throw new Error("local service exited "+child.exitCode);
    try {const value=await probe(); if(value)return value} catch(e){last=e}
    await pause(125);
  }
  throw new Error("Timed out: "+description+" "+(last?.message||""));
}
async function client(uri){
  const c=new MongoClient(uri,connOpts); clients.add(c);
  await c.connect(); return c;
}
async function connectLocal(host){
  return waitFor("MongoDB listener "+host,async()=>client("mongodb://"+host+"/?directConnection=true"));
}
async function closeClients() {
  await Promise.all([...clients].map(c=>c.close().catch(()=>{})));
  clients.clear();
}
async function stopChild(child) {
  if(child.exitCode===null && child.signalCode===null){
    child.kill("SIGTERM");
    const result=await child.done;
    assert.equal(result.code,0,"unclean shutdown");
  }
}
async function cleanup() {
  await app?.close().catch(()=>{});
  await nc?.close().catch(()=>{});
  await closeClients();
  await Promise.allSettled(children.map(stopChild));
}
const time0=Date.now();
const events=Array.from({length:50},(_,i)=>{
 const timestamp=new Date(time0-(i<20?86400000:0)).toISOString();
 return {
  pipelineId:"synthetic",source:"sample",eventId:"synthetic-"+String(i).padStart(3,"0"),
  receivedAt:timestamp,
  normalizedLog:{timestamp,level:"ERROR",message:"test record "+i,source:"sample",host:"loopback",context:{extra:{}}}
 };
});
async function records(db){
 const list=await db.listCollections({}, {nameOnly:true}).toArray();
 const names=list.map(o=>o.name).filter(name=>/^logs_\d{4}_\d\d_\d\d$/.test(name)).sort();
 const logRows=[];
 for(const n of names) {
   const rows=await db.collection(n).find({}, {projection:{_id:0,eventId:1,"payload.normalizedLog.message":1}}).toArray();
   for(const doc of rows) logRows.push([doc.eventId,doc.payload.normalizedLog.message,n]);
 }
 return {names,logRows:logRows.sort((a,b)=>a[0].localeCompare(b[0]))};
}
async function verify(db,count){
 const {names,logRows}=await records(db);
 const expected=events.slice(0,count).map(e=>[e.eventId,e.normalizedLog.message,"logs_"+e.receivedAt.slice(0,10).replaceAll("-","_")]);
 assert.deepEqual(logRows,expected);
 assert.equal(names.length,count<=20?1:2);
 for(const name of names) assert((await db.collection(name).indexes()).some(i=>i.key.eventId===1&&i.unique));
 assert.equal(await db.collection("logarys_storage_event_routes").countDocuments(),count);
 assert.equal(await db.collection("logarys_storage_rejections").countDocuments(),0);
 assert.equal((await db.collection("logarys_storage_config").findOne({_id:"default"})).mongodb.writeConcern.w,"majority");
 return createHash("sha256").update(JSON.stringify(logRows)).digest("hex");
}
async function main(){
 const allocated=await ports(5);
 for(let i=0;i<3;i++){
   hosts.push("127.0.0.1:"+allocated[i]);
   mongo.push(mongodb("m"+i,allocated[i]));
 }
 service("nats-server",["-js","-a","127.0.0.1","-p",String(allocated[3]),"-sd",process.cwd()+"/js"],"nats");
 const direct=await Promise.all(hosts.map(connectLocal));
 await direct[0].db("admin").command({replSetInitiate:{_id:rsName,members:hosts.map((host,_id)=>({host,_id}))}});
 const hello=async i=>direct[i].db("admin").command({hello:1});
 const original=await waitFor("primary and two active secondaries",async()=>{
   const replies=await Promise.all([0,1,2].map(hello));
   const index=replies.findIndex(h=>h.isWritablePrimary);
   if(index>=0&&replies.filter(h=>h.secondary).length===2)return {index};
 });
 const old=original.index;
 Object.assign(process.env,{
   MONGODB_URI:"mongodb://"+hosts.join(",")+"/?replicaSet="+rsName,
   MONGODB_DATABASE:dbName,NATS_URL:"nats://127.0.0.1:"+allocated[3],
   API_TOKEN:randomUUID(),INGESTION_ENABLED:"true",INGESTION_WORKERS:"1",
   INGESTION_BATCH_SIZE:"25",INGESTION_FLUSH_INTERVAL_MS:"75",NATS_STREAM:"SYNTHETIC",
   NATS_CONSUMER:"restore-observer",NATS_SUBJECTS:"synthetic.>"
 });
 const {AppModule}=require("./dist/app.module.js");
 app=await NestFactory.createApplicationContext(AppModule,{logger:false,abortOnError:false});
 nc=await connect({servers:process.env.NATS_URL});
 const js=nc.jetstream(), manager=await nc.jetstreamManager(), codec=JSONCodec();
 const publish=async rows=>{
  for(const event of rows) {
   const result=await js.publish("synthetic.normalized",codec.encode(event));
   assert.equal(result.stream,"SYNTHETIC");
  }
 };
 const drained=async expected=>{
  const info=await manager.consumers.info("SYNTHETIC","restore-observer");
  return info.num_pending===0 && info.num_ack_pending===0 && info.ack_floor.stream_seq===expected;
 };
 await publish(events.slice(0,20));
 await waitFor("first 20 acknowledgments",()=>drained(20));
 await verify(direct[old].db(dbName),20);
 console.log("initial=20/20 primaryIndex="+old+" secondaries=2 w=majority");
 const failedAt=Date.now();
 assert(mongo[old].kill("SIGKILL"));
 assert.equal((await mongo[old].done).signal,"SIGKILL");
 await publish(events.slice(20,30));
 const survivors=[0,1,2].filter(i=>i!==old);
 const during=await Promise.all(survivors.map(hello));
 assert(!during.some(x=>x.isWritablePrimary),"election completed before in-flight publication");
 const newPrimary=await waitFor("election",async()=>{
   const status=await Promise.all(survivors.map(hello));
   const j=status.findIndex(s=>s.isWritablePrimary);
   return j>=0?{index:survivors[j]}:null;
 });
 const leader=newPrimary.index, backup=survivors.find(i=>i!==leader);
 console.log("duringOutage=10/10 accepted, electedIndex="+leader+" observedElectionMs="+(Date.now()-failedAt));
 await publish(events.slice(30));
 await publish(events.slice(0,5).map(e=>({...e,receivedAt:new Date().toISOString()})));
 await waitFor("55 total acknowledgments",()=>drained(55),50000);
 const fingerprint=await verify(direct[leader].db(dbName),50);
 console.log("afterElection=20/20, replays=5, JetStream=55/55, unique=50, partitions=2, duplicates=0, rejected=0, digest="+fingerprint);
 await app.close(); app=null;
 await nc.close(); nc=null;
 const mirror=direct[backup].db(dbName,{readPreference:"secondary"});
 await waitFor("consistent secondary",async()=>await verify(mirror,50)===fingerprint);
 await closeClients();
 await stopChild(mongo[backup]);
 fs.cpSync("m"+backup,"snapshot",{recursive:true});
 await stopChild(mongo[leader]);
 fs.cpSync("snapshot","restored",{recursive:true});
 const restore=mongodb("restored",allocated[4],false);
 const restored=await connectLocal("127.0.0.1:"+allocated[4]);
 assert.equal((await restored.db("admin").command({hello:1})).setName,undefined);
 const after=await verify(restored.db(dbName),50);
 assert.equal(after,fingerprint);
 await closeClients();
 await stopChild(restore);
 console.log("PASS cold standalone restore=50/50, partitions=2, event routes=50, unique indexes=2, rejected=0, digest="+after);
}
main().catch(e=>{
  console.error(e.stack.slice(0,1200));
  for (const f of fs.readdirSync(".").filter(f=>f.endsWith(".log"))) console.error(f,fs.readFileSync(f,"utf8").slice(-500));
  process.exitCode=1;
}).finally(cleanup);
JS
