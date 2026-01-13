const fs = require('fs');
const path = require('path');

/**
 * نظام تحميل الأوامر الديناميكي المتقدم
 * يدعم:
 * - تعريف أسماء متعددة للأمر الواحد
 * - وصف الأمر وطريقة استخدامه
 * - التصنيف التلقائي
 * - الصلاحيات المطلوبة
 */

class AdvancedCommandLoader {
    constructor(commandsDir = './commands') {
        this.commandsDir = commandsDir;
        this.commands = new Map(); // Map<commandName, commandInfo>
        this.aliases = new Map();   // Map<alias, mainCommandName>
        this.loadAllCommands();
    }

    /**
     * تحميل جميع الأوامر من المجلد
     */
    loadAllCommands() {
        try {
            const files = fs.readdirSync(this.commandsDir);
            let successCount = 0;
            let failCount = 0;
            
            files.forEach(file => {
                if (file.endsWith('.js')) {
                    try {
                        const commandPath = path.join(this.commandsDir, file);
                        
                        // حذف من الذاكرة المؤقتة
                        delete require.cache[require.resolve(commandPath)];
                        
                        // تحميل الملف
                        const commandModule = require(commandPath);
                        
                        // استخراج معلومات الأمر
                        const commandInfo = this.extractCommandInfo(commandModule, file);
                        
                        if (commandInfo) {
                            // تخزين الأمر الرئيسي
                            this.commands.set(commandInfo.name, commandInfo);
                            
                            // تخزين الاختصارات
                            if (commandInfo.aliases && Array.isArray(commandInfo.aliases)) {
                                commandInfo.aliases.forEach(alias => {
                                    this.aliases.set(alias.toLowerCase(), commandInfo.name);
                                });
                            }
                            
                            successCount++;
                            console.log(`✅ ${commandInfo.name} (${commandInfo.aliases ? commandInfo.aliases.join(', ') : 'لا يوجد اختصارات'})`);
                        } else {
                            failCount++;
                            console.log(`⚠️ ${file} - صيغة غير صحيحة`);
                        }
                    } catch (error) {
                        failCount++;
                        console.error(`❌ خطأ في ${file}:`, error.message);
                    }
                }
            });
            
            console.log(`\n📊 النتيجة: ${successCount} نجح | ${failCount} فشل | المجموع: ${this.commands.size} أمر\n`);
        } catch (error) {
            console.error('❌ خطأ في تحميل مجلد الأوامر:', error);
        }
    }

    /**
     * استخراج معلومات الأمر من الملف
     */
    extractCommandInfo(commandModule, fileName) {
        // الصيغة الجديدة: الأمر يحتوي على config و execute
        if (commandModule.config && commandModule.execute) {
            return {
                name: commandModule.config.name,
                aliases: commandModule.config.aliases || [],
                description: commandModule.config.description || 'لا يوجد وصف',
                usage: commandModule.config.usage || `.${commandModule.config.name}`,
                category: commandModule.config.category || 'أخرى',
                ownerOnly: commandModule.config.ownerOnly || false,
                adminOnly: commandModule.config.adminOnly || false,
                groupOnly: commandModule.config.groupOnly || false,
                execute: commandModule.execute
            };
        }
        
        // الصيغة القديمة: الأمر عبارة عن دالة فقط
        if (typeof commandModule === 'function') {
            const commandName = fileName.replace('.js', '');
            return {
                name: commandName,
                aliases: [],
                description: 'أمر قديم - لا يوجد وصف',
                usage: `.${commandName}`,
                category: 'أخرى',
                ownerOnly: false,
                adminOnly: false,
                groupOnly: false,
                execute: commandModule
            };
        }
        
        return null;
    }

    /**
     * الحصول على أمر (بالاسم أو الاختصار)
     */
    getCommand(commandName) {
        commandName = commandName.toLowerCase();
        
        // البحث بالاسم الرئيسي
        if (this.commands.has(commandName)) {
            return this.commands.get(commandName);
        }
        
        // البحث بالاختصار
        if (this.aliases.has(commandName)) {
            const mainName = this.aliases.get(commandName);
            return this.commands.get(mainName);
        }
        
        return null;
    }

    /**
     * الحصول على جميع الأوامر
     */
    getAllCommands() {
        return Array.from(this.commands.values());
    }

    /**
     * الحصول على الأوامر حسب الفئة
     */
    getCommandsByCategory() {
        const categories = {};
        
        this.commands.forEach(cmd => {
            if (!categories[cmd.category]) {
                categories[cmd.category] = [];
            }
            categories[cmd.category].push(cmd);
        });
        
        return categories;
    }

    /**
     * البحث عن أوامر
     */
    searchCommands(query) {
        query = query.toLowerCase();
        const results = [];
        
        this.commands.forEach(cmd => {
            if (cmd.name.includes(query) || 
                cmd.description.toLowerCase().includes(query) ||
                cmd.aliases.some(alias => alias.includes(query))) {
                results.push(cmd);
            }
        });
        
        return results;
    }

    /**
     * إعادة تحميل الأوامر
     */
    reloadCommands() {
        console.log('🔄 إعادة تحميل الأوامر...\n');
        this.commands.clear();
        this.aliases.clear();
        this.loadAllCommands();
    }

    /**
     * تنفيذ أمر
     */
    async executeCommand(commandName, sock, chatId, message, args = '', senderId = '', isGroup = false, isOwner = false, isAdmin = false) {
        const command = this.getCommand(commandName);
        
        if (!command) {
            return false;
        }

        // فحص الصلاحيات
        if (command.ownerOnly && !isOwner) {
            await sock.sendMessage(chatId, {
                text: '🔒 هذا الأمر للمالك فقط!'
            }, { quoted: message });
            return true;
        }

        if (command.adminOnly && !isAdmin && !isOwner) {
            await sock.sendMessage(chatId, {
                text: '🔒 هذا الأمر للإداريين فقط!'
            }, { quoted: message });
            return true;
        }

        if (command.groupOnly && !isGroup) {
            await sock.sendMessage(chatId, {
                text: '👥 هذا الأمر يعمل في المجموعات فقط!'
            }, { quoted: message });
            return true;
        }

        // تنفيذ الأمر
        try {
            await command.execute(sock, chatId, message, args);
            console.log(`✅ تم تنفيذ: .${commandName}`);
            return true;
        } catch (error) {
            console.error(`❌ خطأ في تنفيذ .${commandName}:`, error);
            
            try {
                await sock.sendMessage(chatId, {
                    text: `❌ حدث خطأ في تنفيذ الأمر\n\n*الاستخدام الصحيح:*\n${command.usage}`
                }, { quoted: message });
            } catch (e) {
                console.error('❌ فشل إرسال رسالة الخطأ');
            }
            
            return true;
        }
    }
}

// إنشاء نسخة واحدة
const advancedCommandLoader = new AdvancedCommandLoader();

/**
 * معالج الرسائل الديناميكي المتقدم
 */
async function handleAdvancedCommand(userMessage, sock, chatId, message, context = {}) {
    if (!userMessage.startsWith('.')) {
        return false;
    }

    const messageWithoutPrefix = userMessage.slice(1).trim();
    const parts = messageWithoutPrefix.split(/\s+/);
    const commandName = parts[0].toLowerCase();
    const args = parts.slice(1).join(' ');

    return await advancedCommandLoader.executeCommand(
        commandName,
        sock,
        chatId,
        message,
        args,
        context.senderId || '',
        context.isGroup || false,
        context.isOwner || false,
        context.isAdmin || false
    );
}

module.exports = {
    advancedCommandLoader,
    handleAdvancedCommand,
    AdvancedCommandLoader
};
