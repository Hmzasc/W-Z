const fs = require('fs');
const path = require('path');

const config = {
    name: 'restart',
    aliases: ['ترست', 'اعادة_تشغيل', 'rs'],
    description: 'إعادة تشغيل البوت بالكامل',
    usage: '.restart',
    category: 'المطور',
    ownerOnly: true
};

async function execute(sock, chatId, message, args) {
    const restartFile = path.join(__dirname, '../data/restart.json');
    const dir = path.dirname(restartFile);
    
    if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
    }
    
    // حفظ بيانات إعادة التشغيل
    const restartData = {
        chatId: chatId,
        userId: message.key.participant || message.key.remoteJid,
        timestamp: Date.now()
    };
    
    fs.writeFileSync(restartFile, JSON.stringify(restartData, null, 2));
    
    // رسالة إعادة التشغيل بتصميم أنيق وفخم
    const restartMsg = `
✦═━─━━━━━━━━━━━━─━═✦
      🔄 *إعادة تشغيل البوت*
✦═━─━━━━━━━━━━━━─━═✦

⌬ جاري إعادة تشغيل بوت *زاك / Z A C K*...
⌬ سيتم العودة خلال ثوانٍ قليلة

⏳ انتظر قليلاً.........

✦ البوت زاك في الخدمة ✦
`.trim();

    await sock.sendMessage(chatId, {
        text: restartMsg
    }, { quoted: message });
    
    console.log('🔄 إعادة تشغيل البوت بواسطة المطور...');
    
    // الخروج مع كود 2 (لدعم PM2 أو Nodemon)
    setTimeout(() => {
        process.exit(2);
    }, 1500);
}

module.exports = { config, execute };