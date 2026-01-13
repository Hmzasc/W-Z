const config = {
    name: 'lock',
    aliases: ['قفل', 'unlock', 'فتح'],
    description: 'قفل/فتح المجموعة',
    usage: '.lock أو .unlock',
    category: 'اوامر المشرفين',
    adminOnly: true,             // للمشرفين فقط؟
    groupOnly: true        
};

async function execute(sock, chatId, message, args) {
    if (!chatId.endsWith('@g.us')) {
        await sock.sendMessage(chatId, {
            text: '❌ هذا الأمر للمجموعات فقط!'
        }, { quoted: message });
        return;
    }
    
    const commandName = args.split(' ')[0].substring(1).toLowerCase();
    const isLock = commandName === 'lock' || commandName === 'قفل';
    
    try {
        // قفل/فتح المجموعة
        await sock.groupSettingUpdate(chatId, isLock ? 'announcement' : 'not_announcement');
        
        await sock.sendMessage(chatId, {
            text: isLock ?
                `🔒 *تم قفل المجموعة!*\n\n⚠️ المشرفون فقط يمكنهم الإرسال` :
                `🔓 *تم فتح المجموعة!*\n\n✅ الجميع يمكنهم الإرسال الآن`
        }, { quoted: message });
        
        console.log(`${isLock ? '🔒' : '🔓'} تم ${isLock ? 'قفل' : 'فتح'} المجموعة: ${chatId}`);
        
    } catch (error) {
        await sock.sendMessage(chatId, {
            text: `❌ فشل ${isLock ? 'القفل' : 'الفتح'}!\n\nتأكد من أن البوت مشرف`
        }, { quoted: message });
    }
}

module.exports = { config, execute };