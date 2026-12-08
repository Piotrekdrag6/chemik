'use strict';
require('dotenv').config();
const express = require('express');
const helmet = require('helmet');
const multer = require('multer');
const crypto = require('crypto');
const fs = require('fs/promises');
const path = require('path');
const {pool} = require('./db');
const {verifyPassword} = require('./auth');
const app = express();
const storage = path.join(__dirname, 'storage');
const port = Number(process.env.PORT || 3000);
const host = process.env.HOST || '127.0.0.1';
const secureCookie = process.env.COOKIE_SECURE === 'true';
app.disable('x-powered-by');
app.use(helmet({contentSecurityPolicy: {directives: {defaultSrc: ["'self'"], scriptSrc: ["'self'"], styleSrc: ["'self'"], imgSrc: ["'self'", 'data:'], objectSrc: ["'none'"], baseUri: ["'none'"], frameAncestors: ["'none'"]}}}));
app.use(express.json({limit:'20kb'}));
// A write request must be initiated by the same origin; the CSRF token below provides a second check.
app.use('/api', (req,res,next) => {
 res.set('Cache-Control','no-store');
 if (['POST','PUT','PATCH','DELETE'].includes(req.method)) {
  const expected = `${req.protocol}://${req.get('host')}`;
  if (req.get('origin') !== expected) return res.status(403).json({error:'Nieprawidłowe źródło żądania.'});
 }
 next();
});
const asyncRoute = fn => (req,res,next) => Promise.resolve(fn(req,res,next)).catch(next);
const tokenHash = s => crypto.createHash('sha256').update(s).digest('hex');
function cookie(req) {const m=(req.headers.cookie||'').match(/(?:^|;\s*)panel_session=([a-f0-9]{64})(?:;|$)/);return m ? m[1] : null;}
const loggedIn = asyncRoute(async(req,res,next)=>{
 const token=cookie(req);if(!token) return res.status(401).json({error:'Zaloguj się.'});
 const [rows]=await pool.execute('SELECT s.csrf_token,u.id,u.email,u.display_name,u.role FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>UTC_TIMESTAMP() AND u.active=1',[tokenHash(token)]);
 if(!rows.length) return res.status(401).json({error:'Sesja wygasła. Zaloguj się ponownie.'});
 req.user=rows[0];req.sessionToken=token;
 if(['POST','PUT','PATCH','DELETE'].includes(req.method)) {
  const supplied=String(req.get('x-csrf-token')||''); const expected=req.user.csrf_token;
  if(!/^[a-f0-9]{64}$/.test(supplied)||!crypto.timingSafeEqual(Buffer.from(supplied),Buffer.from(expected))) return res.status(403).json({error:'Nieprawidłowy token bezpieczeństwa.'});
 }
 next();
});
const canEdit=(req,res,next)=>['admin','editor'].includes(req.user.role)?next():res.status(403).json({error:'Nie masz uprawnień do dodawania produktów.'});
const attempts = new Map();
app.post('/api/login', asyncRoute(async(req,res)=>{
 const ip=req.ip, now=Date.now();for(const [key,v] of attempts) if(now-v.start>15*60*1000) attempts.delete(key);
 const state=attempts.get(ip)||{start:now,count:0};if(state.count>=8) return res.status(429).json({error:'Zbyt wiele prób. Spróbuj ponownie za 15 minut.'});
 state.count++;attempts.set(ip,state);
 const email=String(req.body.email||'').trim().toLowerCase(), password=String(req.body.password||'');
 if(email.length>254||password.length>256) return res.status(400).json({error:'Nieprawidłowe dane logowania.'});
 const [rows]=await pool.execute('SELECT id,password_hash FROM users WHERE email=? AND active=1',[email]);
 // A valid fixed dummy hash reduces the difference between missing and existing users.
 const dummy='scrypt$00000000000000000000000000000000$'+'00'.repeat(64);
 const ok=await verifyPassword(password,rows.length?rows[0].password_hash:dummy);
 if(!ok||!rows.length) return res.status(401).json({error:'Nieprawidłowy e-mail lub hasło.'});
 attempts.delete(ip);const token=crypto.randomBytes(32).toString('hex'),csrf=crypto.randomBytes(32).toString('hex');
 await pool.execute('DELETE FROM sessions WHERE expires_at <= UTC_TIMESTAMP()');
 const old=cookie(req);if(old)await pool.execute('DELETE FROM sessions WHERE token_hash=?',[tokenHash(old)]);
 await pool.execute('INSERT INTO sessions (token_hash,user_id,csrf_token,expires_at) VALUES (?,?,?,DATE_ADD(UTC_TIMESTAMP(), INTERVAL 12 HOUR))',[tokenHash(token),rows[0].id,csrf]);
 res.cookie('panel_session',token,{httpOnly:true,secure:secureCookie,sameSite:'strict',path:'/',maxAge:12*60*60*1000});res.json({ok:true});
}));
app.get('/api/me',loggedIn,(req,res)=>{res.set('Cache-Control','no-store');res.json({id:req.user.id,name:req.user.display_name,email:req.user.email,role:req.user.role,csrf:req.user.csrf_token});});
app.post('/api/logout',loggedIn,asyncRoute(async(req,res)=>{await pool.execute('DELETE FROM sessions WHERE token_hash=?',[tokenHash(req.sessionToken)]);res.clearCookie('panel_session',{httpOnly:true,secure:secureCookie,sameSite:'strict',path:'/'});res.json({ok:true});}));
app.get('/api/places',loggedIn,asyncRoute(async(req,res)=>{const [rows]=await pool.query('SELECT id,name FROM usage_places ORDER BY name');res.json(rows);}));
app.get('/api/stats',loggedIn,asyncRoute(async(req,res)=>{const [[p]]=await pool.query('SELECT COUNT(*) AS total FROM products');const [[u]]=await pool.query('SELECT COUNT(*) AS total FROM users WHERE active=1');res.json({products:p.total,users:u.total});}));
app.get('/api/products',loggedIn,asyncRoute(async(req,res)=>{
 const name=String(req.query.name||'').trim().slice(0,200), supplier=String(req.query.supplier||'').trim().slice(0,200);
 if(!name&&!supplier)return res.json([]);
 const esc=s=>s.replace(/[\\%_]/g,x=>'\\'+x);
 const [rows]=await pool.execute("SELECT p.id,p.name,p.supplier, GROUP_CONCAT(up.name ORDER BY up.name SEPARATOR ', ') AS places FROM products p LEFT JOIN product_places pp ON pp.product_id=p.id LEFT JOIN usage_places up ON up.id=pp.place_id WHERE p.name LIKE ? AND p.supplier LIKE ? GROUP BY p.id,p.name,p.supplier ORDER BY p.name LIMIT 100",['%'+esc(name)+'%','%'+esc(supplier)+'%']);res.json(rows);
}));
app.get('/api/documents',loggedIn,asyncRoute(async(req,res)=>{
 const [rows]=await pool.query('SELECT d.id,d.original_name,d.created_at,p.name AS product,p.description,u.display_name AS creator FROM documents d JOIN products p ON p.id=d.product_id JOIN users u ON u.id=p.created_by ORDER BY d.created_at DESC,d.id DESC LIMIT 200');res.json(rows);
}));
app.get('/api/documents/:id',loggedIn,asyncRoute(async(req,res,next)=>{
 if(!/^\d+$/.test(req.params.id))return res.status(404).end();
 const [rows]=await pool.execute('SELECT storage_name FROM documents WHERE id=?',[req.params.id]);if(!rows.length)return res.status(404).json({error:'Nie znaleziono dokumentu.'});
 const filename=rows[0].storage_name;if(!/^[0-9a-f-]{36}$/.test(filename))return next(new Error('Nieprawidłowy identyfikator pliku.'));
 res.set({'Content-Type':'application/pdf','Content-Disposition':`inline; filename="karta-${req.params.id}.pdf"`,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"sandbox; default-src 'none'"});
 res.sendFile(path.join(storage,filename),err=>{if(err)next(err)});
}));
const upload=multer({storage:multer.memoryStorage(),limits:{fileSize:10*1024*1024,files:5,fields:10,fieldSize:16*1024}}).array('files',5);
app.post('/api/products',loggedIn,canEdit,upload,asyncRoute(async(req,res)=>{
 const name=String(req.body.name||'').trim(),supplier=String(req.body.supplier||'').trim(),description=String(req.body.description||'').trim();
 if(!name||name.length>200||!supplier||supplier.length>200||description.length>1000)return res.status(400).json({error:'Podaj nazwę produktu i dostawcę (do 200 znaków) oraz opis do 1000 znaków.'});
 let placeIds;try{placeIds=JSON.parse(req.body.places||'[]');}catch{return res.status(400).json({error:'Nieprawidłowe miejsca użycia.'});}
 if(!Array.isArray(placeIds)||placeIds.length>200||placeIds.some(x=>!Number.isSafeInteger(x)||x<1)||new Set(placeIds).size!==placeIds.length)return res.status(400).json({error:'Nieprawidłowe miejsca użycia.'});
 if(!req.files?.length)return res.status(400).json({error:'Wybierz przynajmniej jeden plik PDF.'});
 for(const f of req.files){if(!f.originalname.toLowerCase().endsWith('.pdf')||f.buffer.subarray(0,5).toString('ascii')!=='%PDF-')return res.status(400).json({error:'Dopuszczalne są wyłącznie pliki PDF z poprawnym nagłówkiem.'});}
 const connection=await pool.getConnection(),saved=[];
 try {
  await connection.beginTransaction();
  if(placeIds.length){const [found]=await connection.query('SELECT id FROM usage_places WHERE id IN (?)',[placeIds]);if(found.length!==placeIds.length){await connection.rollback();return res.status(400).json({error:'Co najmniej jedno miejsce użycia nie istnieje.'});}}
  const [result]=await connection.execute('INSERT INTO products (name,supplier,description,created_by) VALUES (?,?,?,?)',[name,supplier,description,req.user.id]);
  for(const id of placeIds)await connection.execute('INSERT INTO product_places (product_id,place_id) VALUES (?,?)',[result.insertId,id]);
  for(const file of req.files){const fileId=crypto.randomUUID();await fs.writeFile(path.join(storage,fileId),file.buffer,{flag:'wx',mode:0o600});saved.push(fileId);const cleanName=path.basename(file.originalname.replace(/\\/g,'/')).replace(/[\x00-\x1f\x7f]/g,'').slice(0,255);await connection.execute('INSERT INTO documents (product_id,original_name,storage_name) VALUES (?,?,?)',[result.insertId,cleanName,fileId]);}
  await connection.commit();res.status(201).json({id:result.insertId});
 }catch(err){await connection.rollback().catch(()=>{});await Promise.all(saved.map(f=>fs.unlink(path.join(storage,f)).catch(()=>{})));throw err;}finally{connection.release();}
}));
app.use(express.static(path.join(__dirname,'public'),{index:'index.html',extensions:['html']}));
app.use((err,req,res,next)=>{if(res.headersSent)return next(err);if(err instanceof multer.MulterError)return res.status(400).json({error:'Błąd pliku: wybierz maksymalnie 5 plików PDF do 10 MB każdy.'});console.error('Błąd serwera:',err.message);res.status(500).json({error:'Wystąpił błąd serwera. Sprawdź konfigurację i logi.'});});
(async()=>{try{await fs.mkdir(storage,{recursive:true,mode:0o700});await pool.query('SELECT 1');app.listen(port,host,()=>console.log(`Panel działa na http://${host}:${port}`));}catch(err){console.error('Nie można uruchomić aplikacji:',err.message);process.exitCode=1;await pool.end();}})();
