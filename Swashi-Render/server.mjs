import http from 'node:http'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync,mkdirSync} from 'node:fs'
import {randomBytes,createHash,timingSafeEqual} from 'node:crypto'
const {ADMIN_PASSWORD:password,INSTAGRAM_HANDLE:handle='',DATA_DIR:dir='./data',PORT=3000,RENDER}=process.env
if(!password || password.length<12) throw Error('Set ADMIN_PASSWORD with 12+ characters')
mkdirSync(dir,{recursive:true})
const db=new DatabaseSync(dir+'/store.db')
db.exec('CREATE TABLE IF NOT EXISTS clothes(id INTEGER PRIMARY KEY AUTOINCREMENT, info TEXT, photo BLOB)')

db.exec('BEGIN IMMEDIATE; CREATE TABLE IF NOT EXISTS migrations(version INTEGER PRIMARY KEY)')
if(!db.prepare('SELECT version FROM migrations WHERE version=1').get()){
 if(!db.prepare('SELECT id FROM clothes LIMIT 1').get()){
  const insert=db.prepare('INSERT INTO clothes(id,info,photo) VALUES(?,?,?)')
  for(const item of JSON.parse(readFileSync('collection.json','utf8'))){
   insert.run(item.id,item.info,Buffer.from(item.photo,'base64'))
  }
 }
 db.exec('INSERT INTO migrations VALUES(1)')
}
db.exec('COMMIT')
const sessions=new Map(),hash=s=>createHash('sha256').update(s).digest()
let tries=0
setInterval(()=>{tries=0;for(const [k,t] of sessions)if(t<Date.now())sessions.delete(k)},60000)
http.createServer(async(req,res)=>{
 const path=req.url.split('?')[0], token=req.headers.cookie?.match(/(?:^|; )owner=([a-f0-9]+)/)?.[1]
 const owner=sessions.get(token)>Date.now()
 function send(data,code=200,type='application/json'){
 res.writeHead(code,{'Content-Type':type,'X-Content-Type-Options':'nosniff','Cache-Control':'no-store','X-Frame-Options':'DENY'})
 res.end(Buffer.isBuffer(data)?data:JSON.stringify(data))}
 try{
 if(req.method==='GET'){
 if(path==='/api')return send({owner,handle,items:db.prepare('SELECT id,info FROM clothes ORDER BY id DESC').all().map(r=>({id:r.id,...JSON.parse(r.info)}))})
 if(/^\/photo\/\d+$/.test(path)){
 const row=db.prepare('SELECT photo FROM clothes WHERE id=?').get(+path.slice(7))
 return row?send(Buffer.from(row.photo),200,'image/jpeg'):send({},404)}
 const file=['/','/owner'].includes(path)?'/index.html':path
 if(['/index.html','/app.js','/style.css','/hero.png'].includes(file))return send(readFileSync('public'+file),200,{'html':'text/html; charset=utf-8',js:'text/javascript',css:'text/css',png:'image/png'}[file.split('.')[1]])
 return send({},404)}
 if(req.method!=='POST'||req.headers['content-type']!=='application/json')return send({},403)
 if(path!='/login'&&!owner)return send({error:'Please sign in again.'},401)
 let chunks=[],len=0
 for await(const c of req){len+=c.length;if(len>(owner?6500000:4096))return send({error:'File too large'},413);chunks.push(c)}
 const {password:p,id,name,price,size,category,description,photo,sold}=JSON.parse(Buffer.concat(chunks))
 if(path==='/login'){
 if(++tries>20)return send({error:'Try again in a minute.'},429)
 if(!timingSafeEqual(hash(password),hash(String(p))))return send({error:'Incorrect password'},401)
 const key=randomBytes(32).toString('hex')
 sessions.set(key,Date.now()+28800000)
 res.setHeader('Set-Cookie','owner='+key+'; Path=/; HttpOnly; SameSite=Strict; Max-Age=28800'+(RENDER?'; Secure':''))}
 else if(path==='/logout')sessions.delete(token)
 else if(path==='/delete')db.prepare('DELETE FROM clothes WHERE id=?').run(id)
 else if(path==='/save'){
 if(![name,size,category,description].every(x=>typeof x==='string'&&x.trim()&&x.length<=2000)||!Number.isFinite(price)||price<=0)return send({error:'Check the listing fields.'},400)
 const info=JSON.stringify({name,size,category,description,price,sold:!!sold})
 const img=photo?Buffer.from(photo,'base64'):null
 if((!id&&!img)||(img&&img.readUIntBE(0,3)!==0xffd8ff))return send({error:'Choose a photo.'},400)
 if(id)db.prepare('UPDATE clothes SET info=?,photo=coalesce(?,photo) WHERE id=?').run(info,img,id)
 else db.prepare('INSERT INTO clothes(info,photo) VALUES(?,?)').run(info,img)}
 else return send({},404)
 send({ok:true})
 }catch(e){console.error(e.message);send({error:'Could not complete request.'},400)}
}).listen(Number(PORT),process.env.SWASHI_HOST,()=>console.log('Swashi Store ready on port '+PORT))
