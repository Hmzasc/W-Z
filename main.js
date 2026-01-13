/**
 * Main.js - يعمل للمطور فقط (موافقة جديدة لكل إضافة)
 */

const settings = require('./settings');
require('./config.js');
const fs = require('fs');
const path = require('path');

const commandManager = global.commandManager;

if (!commandManager) {
    console.error('❌ commandManager غير موجود!');
    process.exit(1);
}

// استيراد الأنظمة
function safeRequire(path, def = null) {
    try { return require(path); } 
    catch (e) { 
        console.error(`⚠️ فشل تحميل: ${path}`, e.message);
        return def; 
    }
}

// نظام الحظر
const banModule = safeRequire('./commands/ban');
const isBanned = banModule ? banModule.isBanned : (() => false);

// نظام مكافحة الروابط
const antilinkModule = safeRequire('./commands/antilink');
const checkAntilink = antilinkModule ? antilinkModule.checkMessage : null;

// الأحداث
const events = safeRequire('./commands/events');

const isOwnerOrSudo = safeRequire('./lib/isOwner') || (() => false);

const channelInfo = {
    contextInfo: {
        forwardingScore: 1,
        isForwarded: true,
    }
};

// ملف تخزين المجموعات المسموحة
const allowedGroupsPath = path.join(__dirname, 'data', 'allowed_groups.json');

function getAllowedGroups() {
    try {
        if (!fs.existsSync(allowedGroupsPath)) {
            const dir = path.dirname(allowedGroupsPath);
            if (!fs.existsSync(dir)) {
                fs.mkdirSync(dir, { recursive: true });
            }
            fs.writeFileSync(allowedGroupsPath, JSON.stringify({ groups: [] }, null, 2));
            return [];
        }
        const data = JSON.parse(fs.readFileSync(allowedGroupsPath, 'utf8'));
        return data.groups || [];
    } catch (error) {
        console.error('⚠️ خطأ في قراءة المجموعات المسموحة:', error.message);
        return [];
    }
}

function saveAllowedGroups(groups) {
    try {
        const dir = path.dirname(allowedGroupsPath);
        if (!fs.existsSync(dir)) {
            fs.mkdirSync(dir, { recursive: true });
        }
        fs.writeFileSync(allowedGroupsPath, JSON.stringify({ groups }, null, 2));
        console.log(`✅ تم حفظ ${groups.length} مجموعة`);
        return true;
    } catch (error) {
        console.error('⚠️ خطأ في حفظ المجموعات المسموحة:', error.message);
        return false;
    }
}

function isGroupAllowed(groupId) {
    const allowedGroups = getAllowedGroups();
    return allowedGroups.includes(groupId);
}

function addAllowedGroup(groupId) {
    const allowedGroups = getAllowedGroups();
    if (!allowedGroups.includes(groupId)) {
        allowedGroups.push(groupId);
        saveAllowedGroups(allowedGroups);
        console.log(`✅ تمت إضافة مجموعة: ${groupId}`);
    }
}

function removeAllowedGroup(groupId) {
    try {
        const allowedGroups = getAllowedGroups();
        const index = allowedGroups.indexOf(groupId);
        if (index !== -1) {
            allowedGroups.splice(index, 1);
            const saved = saveAllowedGroups(allowedGroups);
            if (saved) {
                console.log(`✅ تمت إزالة مجموعة: ${groupId}`);
                console.log(`📊 المجموعات المتبقية: ${allowedGroups.length}`);
                return true;
            } else {
                console.error('❌ فشل حفظ التغييرات بعد الإزالة!');
                return false;
            }
        } else {
            console.log(`⚠️ المجموعة غير موجودة في القائمة: ${groupId}`);
            return false;
        }
    } catch (error) {
        console.error('❌ خطأ في removeAllowedGroup:', error.message);
        return false;
    }
}

// متغير عام لحفظ معرفات البوت
global.botIdentifiers = new Set();

async function handleMessages(sock, messageUpdate, printLog) {
    try {
        // حفظ معرفات البوت في أول رسالة
        if (sock.user && global.botIdentifiers.size === 0) {
            try {
                const mainNumber = sock.user.id.split(':')[0];
                global.botIdentifiers.add(mainNumber);
                global.botIdentifiers.add(mainNumber + '@s.whatsapp.net');
                global.botIdentifiers.add(mainNumber + '@c.us');
                if (sock.user.lid) global.botIdentifiers.add(sock.user.lid);
                if (sock.user.jid) global.botIdentifiers.add(sock.user.jid);
                console.log(`✅ تم حفظ معرفات البوت: ${Array.from(global.botIdentifiers).join(', ')}`);
            } catch (e) {
                console.error('⚠️ خطأ في حفظ معرفات البوت:', e.message);
            }
        }
        const { messages, type } = messageUpdate;
        if (type !== 'notify') return;

        const message = messages[0];
        if (!message?.message) return;

        const chatId = message.key.remoteJid;
        const senderId = message.key.participant || message.key.remoteJid;
        const isGroup = chatId.endsWith('@g.us');

        // استخراج النص أولاً
        const rawText = 
            message.message?.conversation?.trim() ||
            message.message?.extendedTextMessage?.text?.trim() ||
            message.message?.imageMessage?.caption?.trim() ||
            message.message?.videoMessage?.caption?.trim() ||
            '';

        const userMessage = rawText.toLowerCase();
        
        
        

        // فحص إذا كان المرسل هو المالك
        let senderIsOwner = false;
        try {
            senderIsOwner = await isOwnerOrSudo(senderId, sock, chatId);
        } catch (error) {
            senderIsOwner = message.key.fromMe || senderId.startsWith(settings.ownerNumber);
        }

        // في الخاص: فقط المطور يمكنه المحادثة
        if (!isGroup && !senderIsOwner) {
            console.log(`🚫 تجاهل رسالة من غير المطور: ${senderId}`);
            return; // تجاهل تام
        }

        // في المجموعات: فحص الصلاحيات
        if (isGroup) {
            // إذا كان المرسل هو المطور
            if (senderIsOwner) {
                const wasAllowed = isGroupAllowed(chatId);
                
                console.log(`📝 المطور أرسل: "${rawText}"`);
                console.log(`❓ هل المجموعة مفعلة؟ ${wasAllowed ? 'نعم' : 'لا'}`);
                console.log(`❓ هل الرسالة أمر؟ ${userMessage.startsWith('.') ? 'نعم' : 'لا'}`);
                
                // الموافقة تحدث فقط إذا أرسل أمراً (يبدأ بنقطة)
                if (!wasAllowed && userMessage.startsWith('.')) {
                    addAllowedGroup(chatId);
                    console.log(`✅ المطور أرسل أمر، تم تفعيل المجموعة: ${chatId}`);
                    
                    // إرسال رسالة التفعيل
                    try {
                        const groupMeta = await sock.groupMetadata(chatId);
                        await sock.sendMessage(chatId, {
                            text: `✅ *تم التعرف على المطور!*\n\n🤖 تم تفعيل البوت بنجاح في هذه المجموعة\n\n📝 المجموعة: ${groupMeta.subject}\n👥 الأعضاء: ${groupMeta.participants.length}\n\n🎮 يمكن للجميع استخدام البوت الآن!\n📖 استخدم: .الاوامر`
                        });
                    } catch (e) {
                        console.error('⚠️ فشل إرسال رسالة التفعيل:', e.message);
                    }
                } else if (!wasAllowed) {
                    // المطور أرسل رسالة عادية في مجموعة غير مفعلة
                    console.log(`ℹ️ المطور أرسل رسالة عادية في مجموعة غير مفعلة - تم التجاهل`);
                    return; // تجاهل الرسالة
                }
            } else {
                // ليس المطور - نفحص إذا كانت المجموعة مسموحة
                if (!isGroupAllowed(chatId)) {
                    console.log(`🚫 تجاهل رسالة من مجموعة غير مسموحة: ${chatId}`);
                    return; // تجاهل تام
                }
            }
        }
        // ================== التحميل التلقائي ==================
try {
    const fs = require('fs');
    const path = require('path');

    const DB_PATH = path.join(process.cwd(), 'data', 'autoDownload.json');

    if (fs.existsSync(DB_PATH)) {
        const autoDB = JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));

        // إذا كان مفعل في هذا الشات
        if (autoDB[chatId]) {

            // تجاهل أوامر البوت
            if (!userMessage.startsWith('.')) {

                // البحث عن رابط
                const match = rawText.match(/https?:\/\/\S+/);
                if (match) {
                    const url = match[0];

                    // استدعاء أمر التحميل مباشرة
                    const cmd = commandManager.getCommand('تحميل');
                    if (cmd) {
                        console.log('⚡ تحميل تلقائي:', url);
                        await cmd.execute(sock, chatId, message, url);
                        return;
                    }
                }
            }
        }
    }
} catch (e) {
    console.error('❌ AutoDownload Error:', e);
}
        // فحص الحظر
        if (isBanned(senderId)) {
            console.log(`🚫 محظور: ${senderId}`);
            return;
        }

        // مكافحة الروابط
        if (checkAntilink && isGroup) {
            try {
                await checkAntilink(sock, message);
            } catch (error) {
                console.error('⚠️ خطأ في antilink:', error.message);
            }
        }

        // فحص onReply
        const quotedMsg = message.message?.extendedTextMessage?.contextInfo;
        const quotedMsgId = quotedMsg?.stanzaId;
        
        if (quotedMsgId && global.onReplyData && global.onReplyData.has(quotedMsgId)) {
            const replyData = global.onReplyData.get(quotedMsgId);
            const command = commandManager.getCommand(replyData.commandName);
            
            if (command && command.onReply) {
                try {
                    await command.onReply(sock, chatId, message, replyData, rawText);
                } catch (error) {
                    console.error(`❌ خطأ في onReply:`, error.message);
                }
                return;
            }
        }

        // إذا لم يكن أمر، توقف
        if (!userMessage.startsWith('.')) return;

        // استخراج اسم الأمر
        const commandName = userMessage.slice(1).split(' ')[0];

        // فحص أوامر المالك
        const ownerCommands = ['reload', 'restart', 'ban', 'unban'];
        
        if (ownerCommands.includes(commandName) && !senderIsOwner) {
            try {
                await sock.sendMessage(chatId, { 
                    text: '❌ هذا الأمر للمالك فقط!',
                    ...channelInfo 
                }, { quoted: message });
            } catch (error) {
                console.error('⚠️ فشل إرسال رسالة:', error.message);
            }
            return;
        }

        // تنفيذ الأمر
        try {
            await commandManager.executeCommand(commandName, sock, chatId, message, userMessage);
        } catch (error) {
            console.error(`❌ خطأ في تنفيذ الأمر ${commandName}:`, error.message);
            try {
                await sock.sendMessage(chatId, {
                    text: `❌ حدث خطأ أثناء تنفيذ الأمر`
                }, { quoted: message });
            } catch (sendError) {
                console.error('⚠️ فشل إرسال رسالة الخطأ');
            }
        }

    } catch (error) {
        console.error('❌ خطأ عام في handleMessages:', error.message);
        // لا نوقف البوت - نستمر
    }
}

async function handleGroupParticipantUpdate(sock, update) {
    try {
        const { id, participants, action } = update;
        
        console.log(`📢 حدث Group Update: ${action} في ${id}`);
        console.log(`👥 الأعضاء المتأثرون: ${participants.length}`);

        if (action === 'add') {
            // فحص إذا كان البوت هو المضاف
            const botNumbers = [];
            try {
                const mainNum = sock.user.id.split(':')[0];
                botNumbers.push(mainNum + '@s.whatsapp.net');
                if (sock.user.lid) botNumbers.push(sock.user.lid);
                if (sock.user.jid) botNumbers.push(sock.user.jid);
            } catch (e) {
                console.error('⚠️ خطأ في جمع أرقام البوت:', e.message);
            }
            
            const botAdded = participants.some(p => botNumbers.includes(p));
            
            if (botAdded) {
                // حفظ معرف البوت من المجموعة (LID الحقيقي)
                participants.forEach(p => {
                    if (p.includes('@lid') || botNumbers.includes(p)) {
                        global.botIdentifiers.add(p);
                        console.log(`✅ تم حفظ معرف جديد: ${p}`);
                    }
                });
                
                // البوت تمت إضافته - نحذف الموافقة السابقة أولاً!
                console.log(`📢 البوت تمت إضافته للمجموعة: ${id}`);
                
                // حذف الموافقة السابقة بشكل قوي (فورس ديليت)
                console.log(`🔄 حذف الموافقة السابقة (إن وجدت)...`);
                try {
                    const allowedGroups = getAllowedGroups();
                    const filtered = allowedGroups.filter(g => g !== id);
                    if (allowedGroups.length !== filtered.length) {
                        saveAllowedGroups(filtered);
                        console.log(`✅ تم حذف الموافقة السابقة بنجاح!`);
                    } else {
                        console.log(`ℹ️ لا توجد موافقة سابقة`);
                    }
                } catch (e) {
                    console.error('⚠️ خطأ في حذف الموافقة:', e.message);
                }
                
                try {
                    const groupMeta = await sock.groupMetadata(id);
                    
                    // نفحص من أضاف البوت
                    let addedByOwner = false;
                    
                    // فحص جميع الأدمنز
                    for (const participant of groupMeta.participants) {
                        if (participant.admin) {
                            try {
                                const isOwner = await isOwnerOrSudo(participant.id, sock, id);
                                if (isOwner) {
                                    addedByOwner = true;
                                    console.log(`✅ المطور هو من أضاف البوت: ${participant.id}`);
                                    break;
                                }
                            } catch (e) {
                                console.error('⚠️ خطأ في فحص الأدمن:', e.message);
                            }
                        }
                    }
                    
                    if (addedByOwner) {
                        // المطور هو من أضافه - نرسل رسالة الانتظار
                        await sock.sendMessage(id, {
                            text: `👋 *مرحباً!*\n\n🤖 شكراً لإضافة Z A C K Bot\n\n⏳ *البوت في وضع الانتظار*\n\n✅ لتفعيل البوت، يرجى من المطور إرسال أي أمر مثل:\n• .ping\n• .menu\n• أي أمر آخر\n\n📝 المجموعة: ${groupMeta.subject}\n👥 الأعضاء: ${groupMeta.participants.length}`
                        });
                        
                        console.log(`⏳ البوت في انتظار موافقة المطور في: ${groupMeta.subject}`);
                    } else {
                        // شخص آخر أضافه - نخرج
                        console.log(`🚫 البوت لم يُضف من المطور، سيتم المغادرة`);
                        
                        await sock.sendMessage(id, {
                            text: `⚠️ *عذراً!*\n\nهذا البوت خاص ولا يمكن إضافته إلا من قبل المطور.\n\nسيتم المغادرة تلقائياً...`
                        });
                        
                        setTimeout(async () => {
                            try {
                                await sock.groupLeave(id);
                                console.log(`🚫 البوت غادر المجموعة: ${groupMeta.subject}`);
                            } catch (e) {
                                console.error('⚠️ خطأ في المغادرة:', e.message);
                            }
                        }, 3000);
                    }
                } catch (error) {
                    console.error('⚠️ خطأ في معالجة الإضافة للمجموعة:', error.message);
                }
                
            } else {
                // أعضاء عاديون - رسائل ترحيب فقط في المجموعات المسموحة
                if (isGroupAllowed(id) && events && events.onMemberJoin) {
                    try {
                        await events.onMemberJoin(sock, id, participants);
                    } catch (error) {
                        console.error('⚠️ خطأ في onMemberJoin:', error.message);
                    }
                }
            }
        }

        if (action === 'remove') {
            // استخدام المعرفات المحفوظة مسبقاً
            let botIdentifiers = [];
            
            if (global.botIdentifiers && global.botIdentifiers.size > 0) {
                botIdentifiers = Array.from(global.botIdentifiers);
            } else {
                // احتياطي: جمع من sock مباشرة
                try {
                    const mainNumber = sock.user.id.split(':')[0];
                    botIdentifiers.push(mainNumber);
                    botIdentifiers.push(mainNumber + '@s.whatsapp.net');
                    botIdentifiers.push(mainNumber + '@c.us');
                    if (sock.user.lid) botIdentifiers.push(sock.user.lid);
                    if (sock.user.jid) botIdentifiers.push(sock.user.jid);
                } catch (e) {
                    console.error('⚠️ خطأ في جمع معرفات البوت:', e.message);
                }
            }
            
            console.log(`📢 حدث Remove في المجموعة: ${id}`);
            console.log(`👤 الأعضاء المُزالون: ${participants.join(', ')}`);
            console.log(`🤖 معرفات البوت: ${botIdentifiers.join(', ')}`);
            
            // فحص إذا كان البوت ضمن المُزالين
            const botRemoved = participants.some(participantId => {
                console.log(`🔍 فحص: ${participantId}`);
                
                // فحص مباشر
                if (botIdentifiers.includes(participantId)) {
                    console.log(`✅ تطابق مباشر!`);
                    return true;
                }
                
                // فحص بدون الزيادات
                const cleanP = participantId.split('@')[0].split(':')[0];
                const matched = botIdentifiers.some(botId => {
                    const cleanBot = botId.split('@')[0].split(':')[0];
                    return cleanP === cleanBot;
                });
                
                if (matched) {
                    console.log(`✅ تطابق بعد التنظيف!`);
                }
                return matched;
            });
            
            if (botRemoved) {
                console.log(`🚫 البوت تم طرده/خرج من المجموعة!`);
                console.log(`🗑️ جاري حذف الموافقة فوراً...`);
                
                // حذف الموافقة فوراً بطريقة مباشرة
                try {
                    const allowedGroups = getAllowedGroups();
                    const filtered = allowedGroups.filter(g => g !== id);
                    if (allowedGroups.length !== filtered.length) {
                        saveAllowedGroups(filtered);
                        console.log(`✅ تم حذف الموافقة بنجاح! (${allowedGroups.length} -> ${filtered.length})`);
                        console.log(`🔄 سيحتاج البوت لموافقة جديدة عند الإضافة مرة أخرى`);
                    } else {
                        console.log(`ℹ️ المجموعة لم تكن في القائمة أصلاً`);
                    }
                } catch (removeError) {
                    console.error('❌ خطأ في حذف الموافقة:', removeError.message);
                }
                
                // مهم جداً: لا نستدعي onMemberLeave هنا!
                return; // نتوقف فوراً
            }
            
            // أعضاء عاديون فقط
            console.log(`👤 أعضاء عاديون تم إزالتهم: ${participants.length}`);
            
            // فقط إذا كانت المجموعة مسموحة ولم يكن البوت من المطرودين
            if (isGroupAllowed(id) && events && events.onMemberLeave) {
                try {
                    await events.onMemberLeave(sock, id, participants);
                } catch (error) {
                    console.error('⚠️ خطأ في onMemberLeave:', error.message);
                    // نتجاهل الخطأ ونستمر
                }
            }
        }
    } catch (error) {
        console.error('❌ خطأ في handleGroupParticipantUpdate:', error.message);
        // لا نوقف البوت
    }
}

async function handleStatus(sock, update) {
    // يمكن إضافة معالجة الحالة هنا
}

module.exports = {
    handleMessages,
    handleGroupParticipantUpdate,
    handleStatus
};