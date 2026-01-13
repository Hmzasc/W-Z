const os = require('os');
const settings = require('../settings.js');

// ✅ تكوين الأمر (Config)
const config = {
    name: 'ping',
    aliases: ['بينج', 'p', 'بنج'],
    description: 'فحص سرعة استجابة البوت',
    usage: '.ping',
    category: 'المطور',
    ownerOnly: true,
    adminOnly: false,
    groupOnly: false
};

function formatTime(seconds) {
    const days = Math.floor(seconds / (24 * 60 * 60));
    seconds = seconds % (24 * 60 * 60);
    const hours = Math.floor(seconds / (60 * 60));
    seconds = seconds % (60 * 60);
    const minutes = Math.floor(seconds / 60);
    seconds = Math.floor(seconds % 60);

    let time = '';
    if (days > 0) time += `${days} يوم `;
    if (hours > 0) time += `${hours} ساعة `;
    if (minutes > 0) time += `${minutes} دقيقة `;
    if (seconds > 0 || time === '') time += `${seconds} ثانية`;

    return time.trim();
}

// ✅ دالة التنفيذ (Execute)
async function execute(sock, chatId, message, args) {
    try {
        const start = Date.now();
        await sock.sendMessage(chatId, { text: 'بونج! 🏓' }, { quoted: message });
        const end = Date.now();
        const ping = Math.round((end - start) / 2);

        const uptimeInSeconds = process.uptime();
        const uptimeFormatted = formatTime(uptimeInSeconds);

        const botInfo = `
┌───「 🤖 زاك بوت 」───┐
┃ 🚀 البينج     : ${ping} ميلي ثانية
┃ ⏱️ وقت التشغيل   : ${uptimeFormatted}
┃ 📖 الإصدار  : v${settings.version}
└─────────────────────┘`.trim();

        await sock.sendMessage(chatId, { text: botInfo},{ quoted: message });

    } catch (error) {
        console.error('خطأ في أمر البينج:', error);
        await sock.sendMessage(chatId, { text: '❌ فشل في الحصول على حالة البوت.' });
    }
}

// ✅ التصدير الصحيح
module.exports = { config, execute };