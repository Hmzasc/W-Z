const axios = require('axios');
const fs = require('fs');
const path = require('path');

// ================== الإعدادات ==================
const config = {
  name: 'download',
  aliases: ['تحميل', 'megadl', 'yt', 'ytdl', 'insta', 'fb'],
  description: 'تحميل فيديو يدوي أو تلقائي',
  usage:
`📥 *أمر التحميل*

🔹 تحميل يدوي:
.تحميل <رابط>
أو الرد على رسالة تحتوي رابط

🔹 التحميل التلقائي:
.تحميل تلقائي تشغيل
.تحميل تلقائي إيقاف`,
  category: 'خدمات'
};

// ================== ملف التفعيل ==================
const DB_PATH = path.join(process.cwd(), 'data', 'autoDownload.json');

if (!fs.existsSync(path.dirname(DB_PATH)))
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

if (!fs.existsSync(DB_PATH))
  fs.writeFileSync(DB_PATH, JSON.stringify({}, null, 2));

function readDB() {
  return JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
}
function saveDB(db) {
  fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2));
}

// ================== المنصات المدعومة ==================
const supportedDomains = [
  'facebook.com',
  'instagram.com',
  'youtube.com',
  'youtu.be',
  'pinterest.com',
  'tiktok.com'
];

// ================== أدوات ==================
function getMainDomain(url) {
  try {
    const h = new URL(url).hostname.replace('www.', '');
    if (h === 'youtu.be') return 'youtube.com';
    const p = h.split('.');
    return p.length > 2 ? p.slice(-2).join('.') : h;
  } catch {
    return null;
  }
}

// ================== التنفيذ ==================
async function execute(sock, chatId, message, args) {
  try {
    const db = readDB();
    let text = '';

    // 🔹 حالة التحميل التلقائي (args = رابط مباشر)
    if (/^https?:\/\//i.test(args.trim())) {
      text = args.trim();
    } 
    // 🔹 حالة الأمر العادي
    else {
      text = args.slice(config.name.length + 1).trim();
    }

    // ===== عرض الاستخدام =====
    if (!text) {
      return sock.sendMessage(
        chatId,
        { text: config.usage },
        { quoted: message }
      );
    }

    // ===== التحكم بالتحميل التلقائي =====
    if (text.startsWith('تلقائي')) {
      if (text.includes('تشغيل')) {
        db[chatId] = true;
        saveDB(db);
        return sock.sendMessage(
          chatId,
          { text: '✅ تم تشغيل التحميل التلقائي في هذا الشات' },
          { quoted: message }
        );
      }

      if (text.includes('إيقاف')) {
        delete db[chatId];
        saveDB(db);
        return sock.sendMessage(
          chatId,
          { text: '❌ تم إيقاف التحميل التلقائي في هذا الشات' },
          { quoted: message }
        );
      }

      return sock.sendMessage(
        chatId,
        { text: config.usage },
        { quoted: message }
      );
    }

    // ===== التحميل =====
    let url = text.match(/https?:\/\/\S+/)?.[0];

    // محاولة من الرد
    if (!url) {
      const quoted =
        message.message?.extendedTextMessage?.contextInfo?.quotedMessage;
      const qText =
        quoted?.conversation ||
        quoted?.extendedTextMessage?.text ||
        quoted?.imageMessage?.caption ||
        quoted?.videoMessage?.caption ||
        '';
      const m = qText.match(/https?:\/\/\S+/);
      if (m) url = m[0];
    }

    if (!url) {
      return sock.sendMessage(
        chatId,
        { text: '❌ لم يتم العثور على رابط.\n\n' + config.usage },
        { quoted: message }
      );
    }

    const domain = getMainDomain(url);
    if (!supportedDomains.includes(domain)) {
      return sock.sendMessage(
        chatId,
        { text: '❌ هذه المنصة غير مدعومة.' },
        { quoted: message }
      );
    }

    // 🔄 انتظار
    await sock.sendMessage(chatId, {
      react: { text: '🔄', key: message.key }
    });

    await download(sock, chatId, message, url);

  } catch (e) {
    console.error(e);
    await sock.sendMessage(
      chatId,
      { text: '❌ حدث خطأ أثناء تنفيذ الأمر.' },
      { quoted: message }
    );
  }
}

// ================== التحميل ==================
async function download(sock, chatId, message, url) {
  try {
    const apiUrl = (await axios.get(
      'https://raw.githubusercontent.com/Tanvir0999/stuffs/refs/heads/main/raw/addresses.json'
    )).data.megadl;

    const { data } = await axios.post(apiUrl, {
      url,
      filesize: 25
    });

    if (!data?.url) throw new Error();

    const sent = await sock.sendMessage(
      chatId,
      {
        video: { url: data.url },
        caption:
`• العنوان: ${data.title?.slice(0, 60) || '--'}
• المدة: ${data.duration || '--'}
• المصدر: ${data.source || '--'}`
      },
      { quoted: message }
    );

    await sock.sendMessage(chatId, {
      react: { text: '✅', key: sent.key }
    });

  } catch (e) {
    console.error(e);
    await sock.sendMessage(chatId, {
      react: { text: '❌', key: message.key }
    });
  }
}

// ================== التصدير ==================
module.exports = { config, execute };