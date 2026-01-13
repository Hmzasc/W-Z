const fs = require('fs');
const path = require('path');
const axios = require('axios');

const config = {
    name: 'reload',
    aliases: ['ريلود', 'rl'],
    description: 'إعادة تحميل أو تثبيت أوامر جديدة',
    usage: '.reload <اسم_الامر> | .reload all | .reload install <اسم.js> <كود_او_رابط>',
    category: 'المطور',
    ownerOnly: true
};

async function execute(sock, chatId, message, args) {
    const commandsDir = path.join(__dirname);
    
    try {
        // تحليل المدخلات
        const parts = args.trim().split(/\s+/);
        const command = parts[0]?.toLowerCase(); // .reload
        const action = parts[1]?.toLowerCase();  // all / install / اسم_امر
        
        // ═══════════════════════════════════════════════════
        // 1️⃣ إعادة تحميل أمر واحد
        // ═══════════════════════════════════════════════════
        if (action && action !== 'all' && action !== 'install') {
            const commandName = action.replace('.js', '');
            const commandFile = path.join(commandsDir, `${commandName}.js`);
            
            if (!fs.existsSync(commandFile)) {
                await sock.sendMessage(chatId, {
                    text: `❌ الأمر غير موجود: ${commandName}`
                }, { quoted: message });
                return;
            }
            
            try {
                delete require.cache[require.resolve(commandFile)];
                const reloadedCommand = require(commandFile);
                
                if (!reloadedCommand.config || !reloadedCommand.execute) {
                    await sock.sendMessage(chatId, {
                        text: `❌ الأمر ${commandName} بنية خاطئة`
                    }, { quoted: message });
                    return;
                }
                
                await sock.sendMessage(chatId, {
                    text: `✅ تم إعادة تحميل: *${commandName}*`
                }, { quoted: message });
                
            } catch (error) {
                await sock.sendMessage(chatId, {
                    text: `❌ فشل: ${commandName}\n${error.message}`
                }, { quoted: message });
            }
            return;
        }
        
        // ═══════════════════════════════════════════════════
        // 2️⃣ إعادة تحميل جميع الأوامر
        // ═══════════════════════════════════════════════════
        if (action === 'all') {
            await sock.sendMessage(chatId, {
                text: '⏳ جاري إعادة تحميل جميع الأوامر...'
            }, { quoted: message });
            
            const files = fs.readdirSync(commandsDir).filter(f => 
                f.endsWith('.js') && !f.startsWith('_')
            );
            
            const success = [];
            const failed = [];
            
            for (const file of files) {
                const commandFile = path.join(commandsDir, file);
                const commandName = file.replace('.js', '');
                
                try {
                    delete require.cache[require.resolve(commandFile)];
                    const reloadedCommand = require(commandFile);
                    
                    if (reloadedCommand.config && reloadedCommand.execute) {
                        success.push(commandName);
                    } else {
                        failed.push(`${commandName} (بنية خاطئة)`);
                    }
                } catch (error) {
                    failed.push(`${commandName} (${error.message})`);
                }
            }
            
            let resultText = `✅ تم إعادة تحميل ${success.length} أمر بنجاح!`;
            
            if (failed.length > 0) {
                resultText += `\n\n❌ فشل ${failed.length}:\n${failed.join('\n')}`;
            }
            
            await sock.sendMessage(chatId, {
                text: resultText
            }, { quoted: message });
            return;
        }
        
        // ═══════════════════════════════════════════════════
        // 3️⃣ تثبيت أمر جديد
        // ═══════════════════════════════════════════════════
        if (action === 'install') {
            const fileName = parts[2]; // اسم الملف
            
            if (!fileName) {
                await sock.sendMessage(chatId, {
                    text: `❌ الاستخدام:

📝 من رابط:
.reload install test.js https://raw.github.com/.../test.js

📝 من كود مباشر:
.reload install test.js const config = {...}

💡 أرسل الكود كاملاً بعد اسم الملف!`
                }, { quoted: message });
                return;
            }
            
            // التأكد من امتداد .js
            const finalFileName = fileName.endsWith('.js') ? fileName : `${fileName}.js`;
            const commandFile = path.join(commandsDir, finalFileName);
            
            // استخراج الكود أو الرابط (كل شيء بعد اسم الملف)
            const startIndex = args.indexOf(fileName) + fileName.length;
            const codeOrUrl = args.substring(startIndex).trim();
            
            if (!codeOrUrl) {
                await sock.sendMessage(chatId, {
                    text: `❌ أرسل الكود أو الرابط بعد اسم الملف!

مثال رابط:
.reload install test.js https://...

مثال كود:
.reload install test.js const config = { name: 'test' }; ...`
                }, { quoted: message });
                return;
            }
            
            // التحقق إذا كان الأمر موجوداً
            if (fs.existsSync(commandFile)) {
                await sock.sendMessage(chatId, {
                    text: `⚠️ الأمر ${finalFileName} موجود مسبقاً!\n\nأضف "force" في البداية للاستبدال:\n.reload install force ${fileName} ...`
                }, { quoted: message });
                
                // التحقق من force
                if (parts[2]?.toLowerCase() !== 'force') {
                    return;
                }
                
                // إذا كان force، استخدم المعاملات الصحيحة
                const forceFileName = parts[3];
                const forceStartIndex = args.indexOf(forceFileName) + forceFileName.length;
                const forceCodeOrUrl = args.substring(forceStartIndex).trim();
                
                // تحديث المتغيرات
                finalFileName = forceFileName.endsWith('.js') ? forceFileName : `${forceFileName}.js`;
                commandFile = path.join(commandsDir, finalFileName);
                codeOrUrl = forceCodeOrUrl;
            }
            
            try {
                await sock.sendMessage(chatId, {
                    text: '⏳ جاري التثبيت...'
                }, { quoted: message });
                
                let code;
                
                // التحقق إذا كان رابط
                if (codeOrUrl.startsWith('http://') || codeOrUrl.startsWith('https://')) {
                    console.log('📥 تحميل من رابط:', codeOrUrl);
                    const response = await axios.get(codeOrUrl, { timeout: 30000 });
                    code = response.data;
                } else {
                    // كود مباشر
                    console.log('📝 استخدام كود مباشر');
                    code = codeOrUrl;
                }
                
                // التحقق من البنية
                if (!code.includes('config') || !code.includes('execute')) {
                    await sock.sendMessage(chatId, {
                        text: '❌ الكود يجب أن يحتوي على:\n• config\n• execute\n• module.exports'
                    }, { quoted: message });
                    return;
                }
                
                // حفظ الملف
                fs.writeFileSync(commandFile, code, 'utf8');
                console.log('💾 تم حفظ الملف:', commandFile);
                
                // محاولة تحميله
                try {
                    delete require.cache[require.resolve(commandFile)];
                    const newCommand = require(commandFile);
                    
                    await sock.sendMessage(chatId, {
                        text: `✅ *تم التثبيت بنجاح!*

📁 الملف: ${finalFileName}
📝 الاسم: ${newCommand.config?.name || 'غير معروف'}
📋 الوصف: ${newCommand.config?.description || 'لا يوجد'}

💡 استخدم: .${newCommand.config?.name}`
                    }, { quoted: message });
                    
                } catch (loadError) {
                    fs.unlinkSync(commandFile); // حذف الملف المعطل
                    await sock.sendMessage(chatId, {
                        text: `❌ تم حفظ الملف لكن فشل تحميله:\n${loadError.message}\n\nتحقق من الكود!`
                    }, { quoted: message });
                }
                
            } catch (error) {
                console.error('❌ خطأ في التثبيت:', error);
                await sock.sendMessage(chatId, {
                    text: `❌ فشل التثبيت!\n${error.message}`
                }, { quoted: message });
            }
            return;
        }
        
        // ═══════════════════════════════════════════════════
        // 4️⃣ رسالة المساعدة
        // ═══════════════════════════════════════════════════
        await sock.sendMessage(chatId, {
            text: `🔄 *أمر إعادة التحميل*

1️⃣ إعادة تحميل أمر:
.reload <اسم_الامر>
مثال: .reload ping

2️⃣ إعادة تحميل الكل:
.reload all

3️⃣ تثبيت من رابط:
.reload install test.js https://raw.github.com/.../test.js

4️⃣ تثبيت من كود مباشر:
.reload install test.js const config = { name: 'test', ... }; async function execute() { ... } module.exports = { config, execute };

5️⃣ استبدال أمر موجود:
.reload install force test.js <كود>`
        }, { quoted: message });
        
    } catch (error) {
        console.error('❌ خطأ في reload:', error);
        await sock.sendMessage(chatId, {
            text: `❌ حدث خطأ:\n${error.message}`
        }, { quoted: message });
    }
}

module.exports = { config, execute };