require('dotenv').config();
const http = require('http');
const pino = require('pino');
const { default: makeWASocket, useMultiFileAuthState, DisconnectReason, Browsers } = require('@whiskeysockets/baileys');
const { mainMenu } = require('./commands');
const { getAutoReply } = require('./replies');

const PORT = Number(process.env.PORT || 3000);
const PHONE = String(process.env.WA_PHONE_NUMBER || '').replace(/\D/g, '');
const SESSION_DIR = './session';

let sock;
let pairingCodeRequested = false;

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

        // طلب رمز الاقتران فقط عندما يصبح الاتصال جاهزاً
        if (qr && !state.creds.registered && PHONE && !pairingCodeRequested) {
            pairingCodeRequested = true;
            try {
                const code = await sock.requestPairingCode(PHONE);
                console.log('================================');
                console.log('🔑 DARK KIN PAIRING CODE:', code);
                console.log('================================');
            } catch (e) {
                console.error('فشل طلب رمز الاقتران:', e.message);
            }
        }

        if (connection === 'open') console.log('✅ DARK KIN متصل بواتساب بنجاح');
        
        if (connection === 'close') {
            const code = lastDisconnect?.error?.output?.statusCode;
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
                if (!jid || jid === 'status@broadcast' || jid.endsWith('@g.us')) continue;

                const text = (msg.message.conversation || msg.message.extendedTextMessage?.text || '').trim();
                if (!text) continue;

                // الأوامر
                if (text === '.القائمة' || text === '.menu') {
                    await sock.sendMessage(jid, { text: mainMenu() });
                    continue;
                }
                if (text === '.نكتة') {
                    await sock.sendMessage(jid, { text: getAutoReply('نكتة') });
                    continue;
                }
                if (text === '.وقت') {
                    const now = new Date();
                    await sock.sendMessage(jid, { text: `🕒 الوقت: ${now.getHours()}:${now.getMinutes()}` });
                    continue;
                }

                // الردود التلقائية
                const autoReply = getAutoReply(text);
                if (autoReply) {
                    await sock.sendMessage(jid, { text: autoReply });
                }

            } catch (error) {
                console.error('Message error:', error.message);
            }
        }
    });
}

http.createServer((req, res) => res.end('DARK KIN IS ALIVE')).listen(PORT, () => {
    console.log(`Health server listening on port ${PORT}`);
});

startBot().catch(console.error);
