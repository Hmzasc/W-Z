const config = {
    name: 'reloadcmd',
    aliases: ['إ_الاوامر', 'rc', 'تحديث_الاوامر'],
    description: 'إعادة تحميل جميع الأوامر بدون ريستارت',
    usage: '.reloadcmd',
    category: 'المطور',
    ownerOnly: true
};

async function execute(sock, chatId, message, args) {
    const waitMsg = await sock.sendMessage(chatId, {
        text: '⏳ جاري إعادة تحميل الأوامر...'
    }, { quoted: message });
    
    try {
        // إعادة تحميل CommandManager
        if (global.commandManager) {
            const before = global.commandManager.getCommandCount();
            
            global.commandManager.reloadCommands();
            
            const after = global.commandManager.getCommandCount();
            
            // حذف رسالة الانتظار
            try {
                await sock.sendMessage(chatId, { delete: waitMsg.key });
            } catch (e) {}
            
            await sock.sendMessage(chatId, {
                text: `✅ *تم إعادة تحميل الأوامر!*

📊 *الإحصائيات:*
• قبل: ${before} أمر
• بعد: ${after} أمر
• ${after - before >= 0 ? '+' : ''}${after - before}

⏰ الوقت: ${new Date().toLocaleTimeString('ar-EG')}

💡 الأوامر جاهزة للاستخدام الآن!`
            }, { quoted: message });
            
            console.log(`✅ إعادة تحميل: ${before} → ${after}`);
            
        } else {
            throw new Error('CommandManager غير موجود!');
        }
    } catch (error) {
        // حذف رسالة الانتظار
        try {
            await sock.sendMessage(chatId, { delete: waitMsg.key });
        } catch (e) {}
        
        console.error('❌ خطأ في reloadcmd:', error);
        await sock.sendMessage(chatId, {
            text: `❌ فشل إعادة التحميل!\n\n${error.message}`
        }, { quoted: message });
    }
}

module.exports = { config, execute };