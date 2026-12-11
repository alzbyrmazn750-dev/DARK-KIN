const {
  default: makeWASocket,
  useMultiFileAuthState,
  DisconnectReason,
  Browsers,
  fetchLatestWaWebVersion
} = require('@whiskeysockets/baileys');
const { getAutoReply } = require('./commands/replies');
const { getContentReply } = require('./commands/content');
const { downloadMedia } = require('./commands/downloader');

const PORT = Number(process.env.PORT || 3000);
const PHONE = String(process.env.WA_PHONE_NUMBER || '').replace(/\D/g, '');
const OWNER = String(process.env.OWNER_NUMBER || PHONE).replace(/\D/g, '');
const SESSION_DIR = process.env.SESSION_DIR || (fs.existsSync('/data') ? '/data/session' : './session');
const AUTO = process.env.AUTO_REPLIES !== 'false';
let sock, starting = false, reconnectTimer;
let pairingRequested = false;
let reconnectAttempts = 0;
const seen = new Set();
const groupSettings = new Map();

function numberFromJid(jid='') { return String(jid).split('@')[0].split(':')[0].replace(/\D/g,''); }
function isOwner(jid) { return !!OWNER && numberFromJid(jid) === OWNER; }
function norm(s) { return String(s||'').toLowerCase().replace(/[أإآ]/g,'ا').replace(/ى/g,'ي').trim(); }
async function send(jid,text,extra={}) { if(sock && text) await sock.sendMessage(jid,{text,...extra}); }
function getText(m) { return (m.conversation || m.extendedTextMessage?.text || m.imageMessage?.caption || m.videoMessage?.caption || '').trim(); }
function getMentioned(m) { return m.extendedTextMessage?.contextInfo?.mentionedJid || []; }
function getQuoted(m) { return m.extendedTextMessage?.contextInfo?.participant || null; }

async function groupMeta(jid) { return await sock.groupMetadata(jid); }
async function isGroupAdmin(jid, sender) {
  if (isOwner(sender)) return true;
  const meta=await groupMeta(jid);
  const p=meta.participants.find(x=>x.id===sender);
  return !!(p && (p.admin==='admin' || p.admin==='superadmin'));
}
async function botIsAdmin(jid) {
  const meta=await groupMeta(jid);
  const me=meta.participants.find(x=>x.id===sock.user.id);
  return !!(me && (me.admin==='admin' || me.admin==='superadmin'));
}
function helpText(){
 return `╭━━〔 👑 DARK KIN • المساعدة 〕━━╮
.القائمة — عرض القائمة
.مساعدة — عرض المساعدة
.فحص — اختبار عمل البوت
.وقت — الوقت الحالي
.تاريخ — تاريخ اليوم
.مطور — معلومات المطور
.منشن — الإشارة إلى عضو (بالرد عليه)
.منشن_الكل — منشن أعضاء المجموعة
.معلومات_المجموعة — تفاصيل المجموعة
.رابط_المجموعة — رابط الدعوة
.اسم_المجموعة نص — تغيير اسم المجموعة
.وصف_المجموعة نص — تغيير الوصف
.قفل — منع إرسال الرسائل (يتطلب صلاحية)
.فتح — السماح بإرسال الرسائل
.ترقية — ترقية عضو (بالرد أو المنشن)
.تنزيل — إزالة إشراف عضو
.طرد — إزالة عضو (بالرد أو المنشن)
.حذف — حذف رسالة البوت المقتبسة
.ملصق — تحويل صورة مقتبسة إلى ملصق (يتطلب تثبيت sharp)
.غياب / .حضور — وضع المالك
أرسل رقمًا من 1 إلى 15 لعرض أوامر القسم.
╰━━━━━━━━━━━━━━━━━━━━━━━━━━━━╯`;
}
async function handleMessage(msg) {
  if (!msg.message || msg.key.fromMe) return;
  const jid=msg.key.remoteJid||'', sender=msg.key.participant||jid;
  if (!jid || jid==='status@broadcast' || jid.endsWith('@newsletter')) return;
  const id=msg.key.id; if(id && seen.has(id)) return;
  if(id){seen.add(id); if(seen.size>5000) seen.clear();}
  const m=msg.message, text=getText(m); if(!text) return;
  const command=norm(text.split(/\s+/)[0]);
  const args=text.trim().split(/\s+/).slice(1);
  const isGroup=jid.endsWith('@g.us');

  if (['.القائمة','.menu','.مساعدة'].includes(command)) { await send(jid, command==='.مساعدة'?helpText():mainMenu()); return; }
  if (/^(?:[1-9]|1[0-5])$/.test(command)) { await send(jid,sectionMenu(Number(command))); return; }
  if (['.فحص','.ping'].includes(command)) { await send(jid,'🟢 DARK KIN يعمل بنجاح.'); return; }
  if (command==='.وقت') { await send(jid,`الوقت الآن: ${new Date().toLocaleTimeString('ar',{timeZone:'Asia/Aden'})}`); return; }
  if (command==='.تاريخ') { await send(jid,`التاريخ: ${new Date().toLocaleDateString('ar',{timeZone:'Asia/Aden'})}`); return; }
  if (['.مطور','.حول'].includes(command)) { await send(jid,'👑 المبرمج: مازن الزبير\n🤖 DARK KIN'); return; }

  if(command==='.حاسبة'){
    const expr=args.join('').replace(/×/g,'*').replace(/÷/g,'/');
    if(!expr||!/^[0-9+\-*/().% ]{1,80}$/.test(expr)){await send(jid,'مثال: .حاسبة 25*4');return;}
    try{const n=Function('"use strict";return ('+expr+')')();await send(jid,Number.isFinite(n)?`🧮 الناتج: ${n}`:'عملية غير صالحة.');}
    catch{await send(jid,'صيغة العملية غير صحيحة.');} return;
  }
  if(command==='.حروف'){await send(jid,`عدد الأحرف: ${args.join(' ').length}`);return;}
  if(command==='.عكس'){await send(jid,args.join(' ').split('').reverse().join('')||'اكتب نصًا بعد الأمر.');return;}

  if (command==='.حالة_البوت') { await send(jid,'🟢 البوت متصل ويستقبل الرسائل.'); return; }
  if (command==='.إحصائيات') { await send(jid,`📊 رسائل تمت معالجتها في هذه الجلسة: ${seen.size}`); return; }
  if (command==='.الأقسام' || command==='.الأوامر') { await send(jid,helpText()); return; }


  // تنزيل محتوى عام فقط، دون تجاوز تسجيل الدخول أو DRM.
  if (['.تحميل_فيديو','.تحميل_صوت','.فيديو','.صوت'].includes(command)) {
    const url=args[0];
    if(!url){await send(jid,'أرسل الرابط بعد الأمر.');return;}
    await send(jid,'⏳ جارٍ فحص الرابط والتنزيل...');
    let result;
    try{
      const audio=['.تحميل_صوت','.صوت'].includes(command);
      result=await downloadMedia(url,audio?'audio':'video');
      if(audio) await sock.sendMessage(jid,{audio:fs.readFileSync(result.file),mimetype:'audio/mpeg',fileName:result.name,ptt:false});
      else await sock.sendMessage(jid,{video:fs.readFileSync(result.file),mimetype:'video/mp4',fileName:result.name,caption:`✅ DARK KIN\\nالحجم: ${(result.size/1024/1024).toFixed(1)} MB`});
    }catch(e){await send(jid,`❌ ${e.message}`);}
    finally{if(result?.dir)fs.rmSync(result.dir,{recursive:true,force:true});}
    return;
  }

  // Text-content commands
  if(text.startsWith('.')) {
    const answer=getContentReply(command);
    if(answer){await send(jid,answer);return;}
  }

  // Group-only commands
  if (isGroup && text.startsWith('.')) {
    const mentioned=getMentioned(m);
    const target=mentioned[0] || getQuoted(m);
    try {
      if (command==='.معلومات_المجموعة') {
        const meta=await groupMeta(jid);
        await send(jid,`📌 الاسم: ${meta.subject}\n👥 الأعضاء: ${meta.participants.length}\n📝 الوصف: ${meta.desc||'لا يوجد وصف'}`);
        return;
      }
      if (command==='.منشن' || command==='.منشن_الكل') {
        const meta=await groupMeta(jid);
        const list=command==='.منشن_الكل'?meta.participants.map(p=>p.id):(target?[target]:[]);
        if(!list.length){await send(jid,'رد على رسالة العضو أو قم بعمل منشن له.');return;}
        await send(jid,command==='.منشن_الكل'?'📢 منشن جميع أعضاء المجموعة':`📢 منشن ${numberFromJid(list[0])}`,{mentions:list});
        return;
      }
      if (command==='.رابط_المجموعة') {
        if(!(await isGroupAdmin(jid,sender))){await send(jid,'هذا الأمر للمشرفين فقط.');return;}
        if(!(await botIsAdmin(jid))){await send(jid,'يجب أن يكون البوت مشرفًا للحصول على الرابط.');return;}
        const code=await sock.groupInviteCode(jid);
        await send(jid,`🔗 رابط المجموعة:\nhttps://chat.whatsapp.com/${code}`);
        return;
      }
      if (['.اسم_المجموعة','.وصف_المجموعة','.قفل','.فتح','.ترقية','.تنزيل','.طرد'].includes(command)) {
        if(!(await isGroupAdmin(jid,sender))){await send(jid,'⛔ هذا الأمر مخصص لمشرفي المجموعة.');return;}
        if(!(await botIsAdmin(jid))){await send(jid,'⛔ يجب ترقية البوت إلى مشرف أولًا.');return;}
        if(command==='.اسم_المجموعة'){
          const value=args.join(' '); if(!value){await send(jid,'اكتب الاسم بعد الأمر.');return;}
          await sock.groupUpdateSubject(jid,value); await send(jid,'✅ تم تحديث اسم المجموعة.'); return;
        }
        if(command==='.وصف_المجموعة'){
          const value=args.join(' '); if(!value){await send(jid,'اكتب الوصف بعد الأمر.');return;}
          await sock.groupUpdateDescription(jid,value); await send(jid,'✅ تم تحديث وصف المجموعة.'); return;
        }
        if(command==='.قفل'){await sock.groupSettingUpdate(jid,'announcement');await send(jid,'🔒 تم قفل إرسال الرسائل للأعضاء.');return;}
        if(command==='.فتح'){await sock.groupSettingUpdate(jid,'not_announcement');await send(jid,'🔓 تم فتح إرسال الرسائل للأعضاء.');return;}
        if(!target){await send(jid,'قم بعمل منشن للعضو أو الرد على رسالته أولًا.');return;}
        if(command==='.ترقية'){await sock.groupParticipantsUpdate(jid,[target],'promote');await send(jid,'✅ تمت ترقية العضو إلى مشرف.');return;}
        if(command==='.تنزيل'){await sock.groupParticipantsUpdate(jid,[target],'demote');await send(jid,'✅ تمت إزالة إشراف العضو.');return;}
        if(command==='.طرد'){await sock.groupParticipantsUpdate(jid,[target],'remove');await send(jid,'✅ تم تنفيذ طلب إزالة العضو.');return;}
      }
      if(command==='.حذف'){
        const quotedKey=m.extendedTextMessage?.contextInfo?.stanzaId;
        const quotedParticipant=m.extendedTextMessage?.contextInfo?.participant;
        if(!quotedKey){await send(jid,'رد على رسالة البوت التي تريد حذفها.');return;}
        if(!(await isGroupAdmin(jid,sender))){await send(jid,'هذا الأمر للمشرفين فقط.');return;}
        await sock.sendMessage(jid,{delete:{remoteJid:jid,fromMe:quotedParticipant===sock.user.id,id:quotedKey,participant:quotedParticipant}});
        return;
      }
    } catch(e) { console.error('Group command error:',e.message); await send(jid,'تعذر تنفيذ الأمر. تأكد من صلاحيات البوت وأن الأمر مدعوم.'); return; }
  }

  if (AUTO && !text.startsWith('.')) {
    const reply=getAutoReply(text,jid);
    if(reply) await send(jid,reply);
  }
}
async function startBot() {
  if (starting) return;

  starting = true;
  fs.mkdirSync(SESSION_DIR, { recursive: true });

  try {
    const { state, saveCreds } =
      await useMultiFileAuthState(SESSION_DIR);

    let version;

    try {
      const waVersion = await fetchLatestWaWebVersion();
      version = waVersion.version;
      console.log('WhatsApp Web version:', version.join('.'));
    } catch (error) {
      console.error('Version lookup failed:', error.message);
      throw error;
    }

    sock = makeWASocket({
      version,
      auth: state,
      logger: pino({ level: 'silent' }),
      browser: Browsers.ubuntu('Chrome'),
      printQRInTerminal: false,
      markOnlineOnConnect: false,
      syncFullHistory: false
    });

    sock.ev.on('creds.update', saveCreds);

    sock.ev.on('connection.update', async (u) => {
      const { connection, lastDisconnect } = u;

      if (connection === 'connecting') {
        console.log('DARK KIN connecting...');
      }

      if (connection === 'open') {
        console.log('DARK KIN connected to WhatsApp.');
        starting = false;
        reconnectAttempts = 0;
      }

      if (connection === 'close') {
        starting = false;

        const code = lastDisconnect?.error?.output?.statusCode;
        console.log('WhatsApp disconnected; code =', code);

        if (code === DisconnectReason.loggedOut) {
          console.log('Session logged out. Manual relinking is required.');
          return;
        }

        if (reconnectAttempts >= 5) {
          console.log('Reconnect limit reached. Check Railway logs.');
          return;
        }

        reconnectAttempts++;

        clearTimeout(reconnectTimer);

        const delay = Math.min(5000 * reconnectAttempts, 30000);

        console.log(`Retrying connection in ${delay / 1000} seconds...`);

        reconnectTimer = setTimeout(() => {
          startBot().catch(console.error);
        }, delay);
      }
    });

    sock.ev.on('messages.upsert', async ({ messages, type }) => {
      if (type !== 'notify') return;

      for (const msg of messages) {
        try {
          await handleMessage(msg);
        } catch (e) {
          console.error('Message handler:', e.message);
        }
      }
    });

    if (!state.creds.registered && PHONE && !pairingRequested) {
      pairingRequested = true;

      await new Promise(resolve => setTimeout(resolve, 3000));

      try {
        const code = await sock.requestPairingCode(PHONE);
        console.log('DARK KIN PAIRING CODE:', code);
      } catch (e) {
        console.error('Pairing code failed:', e.message);
      }
    } else if (!state.creds.registered && !PHONE) {
      console.log('Set WA_PHONE_NUMBER in Railway Variables.');
    } else if (state.creds.registered) {
      console.log('Saved WhatsApp session found; reusing it.');
    }

    starting = false;

  } catch (e) {
    starting = false;
    console.error('Startup error:', e.message);
  }
}
 if(starting)return; starting=true; fs.mkdirSync(SESSION_DIR,{recursive:true});
 try{
  const {state,saveCreds}=await useMultiFileAuthState(SESSION_DIR);
  sock=makeWASocket({auth:state,logger:pino({level:'silent'}),browser:Browsers.ubuntu('Chrome'),printQRInTerminal:false,markOnlineOnConnect:false,syncFullHistory:false});
  sock.ev.on('creds.update',saveCreds);
  sock.ev.on('connection.update',async u=>{
   const {connection,lastDisconnect}=u;
   if(connection==='connecting')console.log('DARK KIN connecting...');
   if(connection==='open'){console.log('DARK KIN connected to WhatsApp.');starting=false;}
   if(connection==='close'){
    starting=false;const code=lastDisconnect?.error?.output?.statusCode;
    console.log('WhatsApp disconnected; code=',code);
    if(code===DisconnectReason.loggedOut){console.log('Session logged out. Back it up before pairing again.');return;}
    clearTimeout(reconnectTimer);reconnectTimer=setTimeout(()=>startBot().catch(console.error),5000);
   }
  });
  sock.ev.on('messages.upsert',async({messages,type})=>{if(type!=='notify')return;for(const msg of messages){try{await handleMessage(msg);}catch(e){console.error('Message handler:',e.message);}}});
  if(!state.creds.registered && PHONE){
   await new Promise(r=>setTimeout(r,1500));
   try{const code=await sock.requestPairingCode(PHONE);console.log('DARK KIN PAIRING CODE:',code);}catch(e){console.error('Pairing code failed:',e.message);}
  }else if(!state.creds.registered){console.log('Set WA_PHONE_NUMBER in Railway Variables.');}
  else console.log('Saved WhatsApp session found; reusing it.');
 }catch(e){starting=false;console.error('Startup error:',e);setTimeout(()=>startBot().catch(console.error),10000);}
}
const server=http.createServer((req,res)=>{res.writeHead(200,{'content-type':'text/plain; charset=utf-8'});res.end('DARK KIN is alive 🤖');});
server.listen(PORT,'0.0.0.0',()=>console.log(`DARK KIN health server listening on ${PORT}`));
startBot();
