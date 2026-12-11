require('dotenv').config();
const http = require('http');
const pino = require('pino');
const { default: makeWASocket, useMultiFileAuthState, DisconnectReason, Browsers } = require('@whiskeysockets/baileys');
const data = require('./data');

const PORT = Number(process.env.PORT || 3000);
const PHONE = String(process.env.WA_PHONE_NUMBER || '').replace(/\D/g, '');
const SESSION_DIR = './session';

let sock;
let pairingCodeRequested = false;

const random = (list) => list[Math.floor(Math.random() * list.length)];

// ==========================================
// 🌟 الردود التلقائية
// ==========================================
function getAutoReply(text) {
    const msg = text.toLowerCase().trim();
    for (const [emoji, replies] of Object.entries(data.emojiReplies)) {
        if (text.includes(emoji)) return random(replies);
    }
    if (msg.includes('صباح')) return "صباح الورد والسرور ☀️";
    if (msg.includes('مساء')) return "مساء الورد والهدوء 🌙";
    if (msg.includes('السلام') || msg.includes('سلام')) return "وعليكم السلام ورحمة الله وبركاته 🌹";
    if (msg.includes('أحبك') || msg.includes('حبيبي')) return random(data.loveList);
    if (msg.includes('مازن') || msg.includes('𝑫𝑨𝑹𝑲 𝑲𝑰𝑵')) return "يا هلا ومرحبا بـ 𝑫𝑨𝑹𝑲 𝑲𝑰𝑵، صاحب البوت الأسطوري! أمرك تدلل 👑";
    if (msg.includes('نكتة')) return random(data.jokesList);
    if (msg.includes('إسلاميات')) return random(data.islamicList);
    if (msg.includes('خواطر')) return random(data.thoughtsList);
    if (msg.includes('لغز')) {
        const r = random(data.riddlesList);
        return `🧠 *لغز:* ${r.q}\n\n_أرسل إجابتك الآن._`;
    }
    return null;
}

// ==========================================
// 🌟 القائمة الفخمة (10 أقسام)
// ==========================================
function mainMenu() {
    return `╭━━〔 👑 𝑫𝑨𝑹𝑲 𝑲𝑰𝑵 • القائمة 〕━━╮
┃ 🤖 بوت واتساب ذكي ومتعدد الخدمات
┃ 👨‍💻 المبرمج: 𝑫𝑨𝑹𝑲 𝑲𝑰𝑵
┣━━〔 ① 🛠️ النظام 〕
┣━━〔 ② 🎮 الترفيه 〕
┣━━〔 ③ 🧠 الذكاء الاصطناعي 〕
┣━━〔 ④ 🛠️ الأدوات 〕
┣━━〔 ⑤ 👥 إدارة المجموعات 〕
┣━━〔 ⑥ 📥 التحميلات 〕
┣━━〔 ⑦ 🖼️ الوسائط والملصقات 〕
┣━━〔 ⑧ 🌐 المعلومات 〕
┣━━〔 ⑨ 💎 المميز 〕
┣━━〔 ⑩ 📜 كل الأوامر 〕
┃
┃ © جميع الحقوق محفوظة
┃ للمبرمج 𝑫𝑨𝑹𝑲 𝑲𝑰𝑵
╰━━━━━━━━━━━━━━━━━━━━━━╯`;
}

// ==========================================
// 🌟 الأوامر
// ==========================================
async function handleCommand(text, jid, msg) {
    const command = text.trim().toLowerCase();

    // 1. النظام
    if (command === '.القائمة' || command === '.menu') { await sock.sendMessage(jid, { text: mainMenu() }); return; }
    if (command === '.ping') { await sock.sendMessage(jid, { text: '🏓 Pong!' }); return; }
    if (command === '.وقت') { await sock.sendMessage(jid, { text: `🕒 ${new Date().toLocaleTimeString('ar')}` }); return; }
    
    // 2. الترفيه
    if (command === '.نكتة') { await sock.sendMessage(jid, { text: random(data.jokesList) }); return; }
    if (command === '.لغز') { 
        const r = random(data.riddlesList); 
        await sock.sendMessage(jid, { text: `🧠 *لغز:* ${r.q}` }); 
        return; 
    }
    
    // 3. الذكاء الاصطناعي
    if (command.startsWith('.ai ')) {
        const question = text.slice(4).trim();
        await sock.sendMessage(jid, { text: '⏳ جاري التفكير...' });
        try {
            const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
                method: 'POST',
                headers: { 'Authorization': `Bearer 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`, 'Content-Type': 'application/json' },
                body: JSON.stringify({ model: 'google/gemini-2.0-flash-001', messages: [{ role: 'user', content: question }] })
            });
            const json = await response.json();
            await sock.sendMessage(jid, { text: `🤖 ${json.choices[0].message.content}` });
        } catch (e) { await sock.sendMessage(jid, { text: '❌ تعذر الاتصال بالذكاء الاصطناعي.' }); }
        return;
    }

    // 4. التحميلات (قريباً)
    if (command === '.تحميل_فيديو' || command === '.تحميل_صوت') {
        await sock.sendMessage(jid, { text: '⚠️ ميزة التحميل قيد التطوير، قريباً.' });
        return;
    }

    // 5. أوامر المجموعات
    if (jid.endsWith('@g.us')) {
        if (command === '.قفل') { await sock.groupSettingUpdate(jid, 'announcement'); return; }
        if (command === '.فتح') { await sock.groupSettingUpdate(jid, 'not_announcement'); return; }
        if (command === '.طرد') {
            const mentioned = msg.message.extendedTextMessage?.contextInfo?.mentionedJid || [];
            if (mentioned[0]) await sock.groupParticipantsUpdate(jid, [mentioned[0]], 'remove');
            return;
        }
        if (command === '.ترقية') {
            const mentioned = msg.message.extendedTextMessage?.contextInfo?.mentionedJid || [];
            if (mentioned[0]) await sock.groupParticipantsUpdate(jid, [mentioned[0]], 'promote');
            return;
        }
        if (command === '.منشن_الكل') {
            const meta = await sock.groupMetadata(jid);
            const list = meta.participants.map(p => p.id);
            await sock.sendMessage(jid, { text: '📢 منشن للجميع!', mentions: list });
            return;
        }
    }

    // 6. الردود التلقائية
    const autoReply = getAutoReply(text);
    if (autoReply) await sock.sendMessage(jid, { text: autoReply });
}

// ==========================================
// تشغيل البوت
// ==========================================
async function startBot() {
    const { state, saveCreds } = await useMultiFileAuthState(SESSION_DIR);
    sock = makeWASocket({
        auth: state,
        logger: pino({ level: 'silent' }),
        browser: Browsers.ubuntu('Chrome'),
        printQRInTerminal: false
    });

    sock.ev.on('creds.update', saveCreds);

    sock.ev.on('connection.update', async (update) => {
        const { connection, lastDisconnect, qr } = update;

        if (qr && !state.creds.registered && PHONE && !pairingCodeRequested) {
            pairingCodeRequested = true;
            try {
                const code = await sock.requestPairingCode(PHONE);
                console.log('================================');
                console.log('🔑 DARK KIN PAIRING CODE:', code);
                console.log('================================');
            } catch (e) { console.error('فشل طلب رمز الاقتران:', e.message); }
        }

        if (connection === 'open') console.log('✅ DARK KIN متصل بواتساب بنجاح');
        if (connection === 'close') {
            const code = lastDisconnect?.error?.output?.statusCode;
            if (code !== DisconnectReason.loggedOut) setTimeout(() => startBot().catch(console.error), 5000);
        }
    });

    sock.ev.on('messages.upsert', async ({ messages, type }) => {
        if (type !== 'notify') return;
        for (const msg of messages) {
            try {
                if (!msg.message || msg.key.fromMe) continue;
                const jid = msg.key.remoteJid;
                if (!jid || jid === 'status@broadcast') continue;

                const text = (msg.message.conversation || msg.message.extendedTextMessage?.text || '').trim();
                if (!text) continue;

                await handleCommand(text, jid, msg);

            } catch (e) { console.error(e.message); }
        }
    });
}

http.createServer((req, res) => res.end('DARK KIN IS ALIVE')).listen(PORT, () => {
    console.log(`Health server listening on port ${PORT}`);
});

startBot().catch(console.error);
