'use strict';

require('dotenv').config();

const http = require('http');
const fs = require('fs');
const path = require('path');
const pino = require('pino');

const {
  default: makeWASocket,
  useMultiFileAuthState,
  DisconnectReason,
  Browsers
} = require('@whiskeysockets/baileys');

// ===============================
// إعدادات البوت
// ===============================

const PORT = process.env.PORT || 3000;

const PHONE_NUMBER = String(process.env.WA_PHONE_NUMBER || '')
  .replace(/\D/g, '');

const SESSION_DIR = process.env.SESSION_DIR || '/data/session';

const AUTO_REPLIES =
  String(process.env.AUTO_REPLIES || 'true').toLowerCase() === 'true';

const logger = pino({ level: 'silent' });

let currentSocket = null;
let isStarting = false;
let reconnectTimer = null;
let pairingCodeRequested = false;
let reconnectAttempts = 0;

// ===============================
// خادم Railway
// ===============================

const server = http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('DARK KIN WhatsApp Bot is running.');
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`DARK KIN is running on port ${PORT}`);
});

// ===============================
// أدوات مساعدة
// ===============================

function getStatusCode(error) {
  return error?.output?.statusCode ||
         error?.statusCode ||
         error?.data?.statusCode ||
         null;
}

function scheduleReconnect() {
  if (reconnectTimer) return;

  reconnectAttempts += 1;

  const delay = Math.min(5000 * reconnectAttempts, 30000);

  console.log(`إعادة الاتصال بعد ${delay / 1000} ثانية...`);

  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    startBot();
  }, delay);
}

// ===============================
// الردود الأساسية
// ===============================

function getReply(text) {
  const message = text.trim().toLowerCase();

  const replies = [
    {
      words: ['السلام عليكم', 'سلام عليكم', 'السلام'],
      answer: 'وعليكم السلام ورحمة الله وبركاته 🌹'
    },
    {
      words: ['مرحبا', 'هلا', 'اهلا', 'أهلا'],
      answer: 'أهلاً وسهلاً بك في DARK KIN 🤖✨'
    },
    {
      words: ['صباح الخير'],
      answer: 'صباح النور والسرور ☀️'
    },
    {
      words: ['مساء الخير'],
      answer: 'مساء الورد والنور 🌙'
    },
    {
      words: ['كيف حالك', 'كيفك'],
      answer: 'أنا بخير، شكراً لسؤالك! كيف حالك أنت؟ 😊'
    },
    {
      words: ['شكرا', 'شكراً'],
      answer: 'العفو، يسعدني مساعدتك 🌷'
    }
  ];

  for (const item of replies) {
    if (item.words.some(word => message.includes(word))) {
      return item.answer;
    }
  }

  return null;
}

// ===============================
// تشغيل واتساب
// ===============================

async function startBot() {
  if (isStarting) return;

  isStarting = true;

  try {
    fs.mkdirSync(SESSION_DIR, { recursive: true });

    console.log('جاري تجهيز اتصال واتساب...');

    const { state, saveCreds } =
      await useMultiFileAuthState(SESSION_DIR);

    const sock = makeWASocket({
      auth: state,
      logger,
      browser: Browsers.ubuntu('DARK KIN'),
      markOnlineOnConnect: false,
      syncFullHistory: false,
      generateHighQualityLinkPreview: false
    });

    currentSocket = sock;

    sock.ev.on('creds.update', saveCreds);

    // =============================
    // استقبال تحديثات الاتصال
    // =============================

    sock.ev.on('connection.update', async (update) => {
      const { connection, lastDisconnect, qr } = update;

      // طلب رمز الاقتران مرة واحدة فقط
      if (
        qr &&
        !sock.authState.creds.registered &&
        !pairingCodeRequested
      ) {
        pairingCodeRequested = true;

        if (!PHONE_NUMBER) {
          console.log('خطأ: لم يتم ضبط WA_PHONE_NUMBER في Railway.');
          return;
        }

        try {
          console.log('جاري طلب رمز الاقتران...');

          const code = await sock.requestPairingCode(PHONE_NUMBER);

          console.log('');
          console.log('================================');
          console.log('       DARK KIN PAIRING CODE');
          console.log('================================');
          console.log(`رمز الاقتران: ${code}`);
          console.log('================================');
          console.log('افتح واتساب ثم الأجهزة المرتبطة');
          console.log('اختر الربط باستخدام رقم الهاتف');
          console.log('================================');
          console.log('');
        } catch (error) {
          console.error('تعذر طلب رمز الاقتران:', error.message);
          pairingCodeRequested = false;
        }
      }

      if (connection === 'connecting') {
        console.log('جاري الاتصال بواتساب...');
      }

      if (connection === 'open') {
        reconnectAttempts = 0;
        pairingCodeRequested = true;

        console.log('================================');
        console.log('تم الاتصال بواتساب بنجاح ✅');
        console.log('DARK KIN BOT IS CONNECTED');
        console.log('================================');
      }

      if (connection === 'close') {
        const statusCode = getStatusCode(lastDisconnect?.error);

        console.log('انقطع اتصال واتساب. رمز الحالة:', statusCode);

        currentSocket = null;

        if (statusCode === DisconnectReason.loggedOut) {
          console.log(
            'تم تسجيل الخروج من واتساب. يلزم ربط الجهاز من جديد.'
          );
          return;
        }

        // 515 يعني أن الاتصال يحتاج إلى إعادة تشغيل
        if (statusCode === 515) {
          console.log('واتساب طلب إعادة تشغيل الاتصال (515).');
        }

        scheduleReconnect();
      }
    });

    // =============================
    // استقبال الرسائل
    // =============================

    sock.ev.on('messages.upsert', async ({ messages, type }) => {
      if (type !== 'notify') return;

      for (const message of messages) {
        try {
          if (!message.message) continue;
          if (message.key.fromMe) continue;

          const jid = message.key.remoteJid;

          if (!jid || jid === 'status@broadcast') continue;
          if (jid.endsWith('@g.us')) continue;

          const content = message.message;

          const text =
            content.conversation ||
            content.extendedTextMessage?.text ||
            content.imageMessage?.caption ||
            content.videoMessage?.caption ||
            '';

          if (!text.trim()) continue;

          console.log(`رسالة واردة من ${jid}: ${text}`);

          if (AUTO_REPLIES) {
            const reply = getReply(text);

            if (reply) {
              await sock.sendMessage(jid, { text: reply });
            }
          }
        } catch (error) {
          console.error('خطأ أثناء معالجة الرسالة:', error.message);
        }
      }
    });

  } catch (error) {
    console.error('خطأ أثناء تشغيل البوت:', error);

    scheduleReconnect();
  } finally {
    isStarting = false;
  }
}

// ===============================
// إيقاف آمن
// ===============================

process.on('SIGTERM', () => {
  console.log('إيقاف DARK KIN...');
  server.close();
  process.exit(0);
});

process.on('SIGINT', () => {
  console.log('تم طلب إيقاف البوت.');
  server.close();
  process.exit(0);
});

// ===============================
// بدء التشغيل
// ===============================

startBot();
