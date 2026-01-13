/**
 * 🎯 نظام دعم onReply للأوامر
 * 
 * يتيح للأوامر دعم خاصية الرد على رسائل البوت
 */

class OnReplySupport {
    constructor(commandManager) {
        this.commandManager = commandManager;
    }

    /**
     * تهيئة الأمر لدعم onReply
     */
    static initCommand(command) {
        if (!command.onReply) {
            command.onReply = {
                enabled: false,
                data: {}
            };
        }
        return command;
    }

    /**
     * تسجيل رسالة البوت كقابلة للرد
     */
    async registerMessage(sock, chatId, message, commandName, customData = {}) {
        try {
            if (!message.key?.id) {
                console.error('❌ لا يوجد معرف للرسالة');
                return null;
            }

            const messageId = message.key.id;
            const data = {
                chatId,
                commandName,
                timestamp: Date.now(),
                ...customData
            };

            if (this.commandManager?.registerBotMessage) {
                this.commandManager.registerBotMessage(messageId, commandName, data);
                console.log(`✅ تم تسجيل رسالة ${messageId} للرد`);
                return messageId;
            }

            return null;
        } catch (error) {
            console.error('❌ خطأ في تسجيل الرسالة:', error);
            return null;
        }
    }

    /**
     * معالجة الرد من المستخدم
     */
    async processReply(sock, chatId, message, commandName) {
        try {
            // استخراج نص الرد
            const replyText = (
                message.message?.conversation?.trim() ||
                message.message?.extendedTextMessage?.text?.trim() ||
                ''
            );

            console.log(`📨 رد على أمر ${commandName}: ${replyText.substring(0, 50)}...`);

            // البحث عن الأمر
            const command = this.commandManager.getCommand(commandName);
            if (!command) {
                console.error(`❌ الأمر ${commandName} غير موجود`);
                return false;
            }

            // التحقق مما إذا للأمر دالة onReply خاصة
            if (typeof command.onReplyHandler === 'function') {
                await command.onReplyHandler(sock, chatId, message, replyText);
                return true;
            }

            // التنفيذ العادي للأمر مع العلم أنه رد
            const args = [commandName, '--is-reply', '--reply-text=' + replyText];
            await command.execute(sock, chatId, message, args);
            return true;

        } catch (error) {
            console.error('❌ خطأ في معالجة الرد:', error);
            return false;
        }
    }

    /**
     * إنشاء دالة onReply لأي أمر
     */
    createReplyHandler(commandName, handlerFunction) {
        return {
            name: commandName,
            handle: handlerFunction,
            register: async (sock, chatId, message, data = {}) => {
                return await this.registerMessage(sock, chatId, message, commandName, data);
            }
        };
    }
}

module.exports = OnReplySupport;