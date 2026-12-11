require('dotenv').config();
const http = require('http');
const fs = require('fs');
const pino = require('pino');
const { default: makeWASocket, useMultiFileAuthState, DisconnectReason, Browsers } = require('@whiskeysockets/baileys');
const data = require('./data');

const PORT = Number(process.env.PORT || 3000);
const PHONE = String(process.env.WA_PHONE_NUMBER || '').replace(/\D/g, '');
const SESSION_DIR = process.env.SESSION_DIR || (fs.existsSync('/data') ? '/data/session' : './session');

let sock;
let pairingCodeRequested = false;

// دالة مساعدة لاختيار رد عشوائي
const random = (list) => list[Math.floor(Math.random() * list.length)];

// الردود التلقائية (يتم استدعاؤها من ملف data.js)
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

async function startBot() {
    // التأكد من إنشاء مجلد الجلسة إذا لم يكن موجوداً
    fs.mkdirSync(SESSION_DIR, { recursive: true });

    const { state, saveCreds } = await useMultiFileAuthState(SESSION_DIR);
    
    sock = makeWASocket({
        auth: state,
        logger: pino({ level: 'silent' }),
        browser: Browsers.ubuntu('Chrome'),
        printQRInTerminal: false
    });

    sock.ev.on('creds.update', saveCreds);

    // 🌟 هنا يتم طلب رمز الاقتران (تم إصلاحه)
    sock.ev.on('connection.update', async (update) => {
        const { connection, lastDisconnect, qr } = update;

        // إذا كان الاتصال جاهزاً (ظهر QR) ولم نطلب الرمز بعد
        if (qr && !state.creds.registered && PHONE && !pairingCodeRequested) {
            pairingCodeRequested = true;
            try {
                const code = await sock.requestPairingCode(PHONE);
                console.log('=============================================');
                console.log(`🔑 DARK KIN PAIRING CODE: ${code}`);
                console.log('=============================================');
            } catch (error) {
                console.error('❌ فشل طلب رمز الاقتران:', error.message);
            }
        }

        if (connection === 'open') {
            console.log('✅ DARK KIN متصل بواتساب بنجاح');
            pairingCodeRequested = false; // إعادة تعيين للسماح بالاتصال مستقبلاً
        }
        
        if (connection === 'close') {
            const code = lastDisconnect?.error?.output?.statusCode;
            console.error('⚠️ تم قطع الاتصال، الرمز:', code);
            if (code !== DisconnectReason.loggedOut) {
                setTimeout(() => startBot().catch(console.error), 5000);
            }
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

                // الردود التلقائية
                const reply = getAutoReply(text);
                if (reply) {
                    await sock.sendMessage(jid, { text: reply });
                }

            } catch (e) {
                console.error('خطأ في معالجة الرسالة:', e.message);
            }
        }
    });
}

const server = http.createServer((req, res) => {
    res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('DARK KIN IS ALIVE');
});

server.listen(PORT, '0.0.0.0', () => {
    console.log(`Health server listening on port ${PORT}`);
    startBot().catch(console.error);
});
