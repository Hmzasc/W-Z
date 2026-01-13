/**
 * معالج الأحداث - مع منشن صحيح واستخراج الأسماء
 */

const settings = require('../settings');

function getPhoneNumber(jid) {
    return jid.split('@')[0].replace(/:\d+/, '');
}

async function getUserName(sock, jid) {
    try {
        // محاولة جلب الاسم من جهات الاتصال المخزنة
        const contacts = sock.store?.contacts || {};
        if (contacts[jid]?.name) {
            return contacts[jid].name;
        }
        
        // محاولة جلب الاسم من معلومات WhatsApp
        try {
            const [contact] = await sock.onWhatsApp(jid);
            if (contact?.notify) return contact.notify;
            if (contact?.name) return contact.name;
        } catch (e) {}
        
        // محاولة جلب الاسم من بروفايل المستخدم
        try {
            const profile = await sock.fetchStatus(jid);
            if (profile?.status) return profile.status;
        } catch (e) {}
        
        // الرجوع لرقم الهاتف
        return getPhoneNumber(jid);
    } catch (error) {
        console.error('❌ خطأ في getUserName:', error.message);
        return getPhoneNumber(jid);
    }
}

async function getGroupMemberName(sock, groupId, jid) {
    try {
        // محاولة الحصول على معلومات العضو من المجموعة
        const groupMetadata = await sock.groupMetadata(groupId);
        const participant = groupMetadata.participants.find(p => p.id === jid);
        
        if (participant?.name || participant?.notify) {
            return participant.name || participant.notify;
        }
        
        // محاولة الحصول على الاسم من جهات الاتصال
        const [contact] = await sock.onWhatsApp(jid);
        if (contact?.name || contact?.notify) {
            return contact.name || contact.notify;
        }
        
        // الرجوع لرقم الهاتف
        return getPhoneNumber(jid);
    } catch (error) {
        console.error('❌ خطأ في getGroupMemberName:', error.message);
        return getPhoneNumber(jid);
    }
}

async function onBotAddedToGroup(sock, groupId) {
    try {
        const groupMetadata = await sock.groupMetadata(groupId);
        
        await sock.sendMessage(groupId, {
            text: `🤖 *مرحباً! أنا Z A C K Bot*

📝 المجموعة: ${groupMetadata.subject}
📊 الأعضاء: ${groupMetadata.participants.length}

✨ البوت جاهز للاستخدام!

📖 الاستخدام: ضع (.) قبل أي أمر
مثال: .menu

👨‍💻 المطور: حمزة سكوربيون 🦂`
        });
        
        console.log(`✅ البوت أُضيف لـ: ${groupMetadata.subject}`);
    } catch (error) {
        console.error('❌ خطأ في onBotAddedToGroup:', error);
    }
}

async function onBotRemovedFromGroup(sock, groupId, removerJid) {
    try {
        let groupName = groupId;
        
        try {
            const groupMetadata = await sock.groupMetadata(groupId);
            groupName = groupMetadata.subject;
        } catch (e) {}
        
        console.log(`⚠️ البوت طُرد من: ${groupName}`);
    } catch (error) {
        console.error('❌ خطأ في onBotRemovedFromGroup:', error);
    }
}

async function onMemberJoin(sock, groupId, participants) {
    try {
        // إذا لم يكن هناك مشاركين، توقف
        if (!participants || participants.length === 0) return;

        // إذا كان هناك أكثر من مشارك، نرحب بهم جميعاً في رسالة واحدة
        if (participants.length > 1) {
            let welcomeMessage = `🎊 *مرحباً بالجدد!* 🎊\n\n`;
            
            participants.forEach((participant, index) => {
                const phone = getPhoneNumber(participant);
                welcomeMessage += `${index + 1}. @${phone}\n`;
            });
            
            welcomeMessage += `\nنورتو المجموعة! ✨`;
            
            await sock.sendMessage(groupId, {
                text: welcomeMessage,
                mentions: participants
            });
            
            console.log(`👋 ترحيب جماعي بـ ${participants.length} عضو`);
            return;
        }

        // ترحيب فردي
        for (const participant of participants) {
            try {
                // الحصول على الاسم بشكل صحيح
                const name = await getGroupMemberName(sock, groupId, participant);
                const phone = getPhoneNumber(participant);
                
                // رسائل ترحيبية عشوائية
                const welcomeMessages = [
                    {
                        text: `🎊 *مرحباً بك!* 🎊\n\nأهلاً وسهلاً @${phone} 👋\nنورت المجموعة بنورك ✨`,
                        emoji: '🎊'
                    },
                    {
                        text: `🌟 *أهلاً بالغالي!* 🌟\n\nمرحبا @${phone} 🫂\nسعداء بانضمامك إلينا!`,
                        emoji: '🌟'
                    },
                    {
                        text: `🎉 *تهانينا!* 🎉\n\nمرحبا @${phone} 🎊\nأضفت بهجة للمجموعة!`,
                        emoji: '🎉'
                    },
                    {
                        text: `👑 *الغالي وصل!* 👑\n\nمرحبا @${phone} 👑\nشرفنا بانضمامك!`,
                        emoji: '👑'
                    },
                    {
                        text: `🤝 *أهلًا وسهلًا!* 🤝\n\nمرحبا @${phone} 🌷\nنورتنا بحضورك!`,
                        emoji: '🤝'
                    }
                ];
                
                // اختيار رسالة عشوائية
                const randomMessage = welcomeMessages[Math.floor(Math.random() * welcomeMessages.length)];
                
                // إضافة رد فعل
                try {
                    await sock.sendMessage(groupId, {
                        react: {
                            text: randomMessage.emoji,
                            key: { remoteJid: groupId, fromMe: false }
                        }
                    });
                } catch (e) {
                    console.log('⚠️ فشل إرسال رد الفعل');
                }
                
                // محاولة جلب صورة البروفايل
                let profilePic = null;
                try {
                    profilePic = await sock.profilePictureUrl(participant, 'image');
                } catch (e) {
                    profilePic = null;
                }
                
                // إذا كان هناك صورة بروفايل، نرسل مع صورة
                if (profilePic) {
                    try {
                        const axios = require('axios');
                        const response = await axios.get(profilePic, { responseType: 'arraybuffer' });
                        const imageBuffer = Buffer.from(response.data, 'binary');
                        
                        await sock.sendMessage(groupId, {
                            image: imageBuffer,
                            caption: randomMessage.text,
                            mentions: [participant]
                        });
                    } catch (e) {
                        // إذا فشل تحميل الصورة، نرسل نص فقط
                        await sock.sendMessage(groupId, {
                            text: randomMessage.text,
                            mentions: [participant]
                        });
                    }
                } else {
                    // إرسال رسالة نصية مع المنشن
                    await sock.sendMessage(groupId, {
                        text: randomMessage.text,
                        mentions: [participant]
                    });
                }
                
                console.log(`👋 ترحيب: @${phone} (${name})`);
                
            } catch (error) {
                console.error(`❌ خطأ في ترحيب ${participant}:`, error.message);
                
                // محاولة إرسال رسالة بسيطة كبديل
                try {
                    const phone = getPhoneNumber(participant);
                    await sock.sendMessage(groupId, {
                        text: `👋 مرحباً @${phone}!\nأهلاً وسهلاً بك في المجموعة!`,
                        mentions: [participant]
                    });
                } catch (e) {
                    console.error(`❌ فشل إرسال رسالة بديلة:`, e.message);
                }
            }
        }
    } catch (error) {
        console.error('❌ خطأ في onMemberJoin:', error.message);
    }
}

async function onMemberLeave(sock, groupId, participants) {
    try {
        // إذا كان هناك أكثر من مشارك، نودعهم في رسالة واحدة
        if (participants.length > 1) {
            let goodbyeMessage = `😢 *وداعاً!* 😢\n\nغادر المجموعة:\n`;
            
            participants.forEach((participant, index) => {
                const phone = getPhoneNumber(participant);
                goodbyeMessage += `${index + 1}. @${phone}\n`;
            });
            
            goodbyeMessage += `\nنتمنى لهم التوفيق في طريقهم 👋`;
            
            await sock.sendMessage(groupId, {
                text: goodbyeMessage,
                mentions: participants
            });
            
            console.log(`👋 وداع جماعي لـ ${participants.length} عضو`);
            return;
        }

        // وداع فردي
        for (const participant of participants) {
            try {
                // الحصول على الاسم بشكل صحيح
                const name = await getGroupMemberName(sock, groupId, participant);
                const phone = getPhoneNumber(participant);
                
                // رسائل وداع عشوائية
                const goodbyeMessages = [
                    `👋 *وداعاً!* 👋\n\nغادر @${phone}\nنتمنى له التوفيق في طريق الجديد 🌟`,
                    `😢 *الله يحفظه!* 😢\n\nغادرنا @${phone}\nكان معنا خير رفيق وسنشتاق له 🌹`,
                    `🚪 *راحل!* 🚪\n\nغادر @${phone}\nتركني وتركني وتركني... ولكن الله يجمعنا مرة أخرى 💔`,
                    `🌟 *إلى اللقاء!* 🌟\n\nغادر @${phone}\nلكل بداية نهاية، ولكل لقاء وداع 👋`,
                    `🕊️ *سلاماً!* 🕊️\n\nغادر @${phone}\nنسأل الله أن يوفقه في حياته الجديدة 🤲`
                ];
                
                const randomMessage = goodbyeMessages[Math.floor(Math.random() * goodbyeMessages.length)];
                
                await sock.sendMessage(groupId, {
                    text: randomMessage,
                    mentions: [participant]
                });
                
                console.log(`👋 وداع: @${phone} (${name})`);
                
            } catch (error) {
                console.error(`❌ خطأ في وداع ${participant}:`, error.message);
                
                // محاولة إرسال رسالة بسيطة كبديل
                try {
                    const phone = getPhoneNumber(participant);
                    await sock.sendMessage(groupId, {
                        text: `👋 غادر @${phone}\nنتمنى له التوفيق!`,
                        mentions: [participant]
                    });
                } catch (e) {
                    console.error(`❌ فشل إرسال رسالة وداع بديلة:`, e.message);
                }
            }
        }
    } catch (error) {
        console.error('❌ خطأ في onMemberLeave:', error.message);
    }
}

// دالة مساعدة لترحيب يدوي
async function manualWelcome(sock, groupId, participantJid, customMessage = '') {
    try {
        const phone = getPhoneNumber(participantJid);
        const name = await getGroupMemberName(sock, groupId, participantJid);
        
        const welcomeMessage = customMessage 
            ? `🎊 *${customMessage}* 🎊\n\nمرحبا @${phone} 👋\nأهلاً وسهلاً بك!`
            : `🎊 *مرحباً بك!* 🎊\n\nمرحبا @${phone} 👋\nنورت المجموعة بنورك ✨`;
        
        await sock.sendMessage(groupId, {
            text: welcomeMessage,
            mentions: [participantJid]
        });
        
        console.log(`👋 ترحيب يدوي: @${phone} (${name})`);
        
    } catch (error) {
        console.error('❌ خطأ في manualWelcome:', error.message);
    }
}

module.exports = {
    config: {
        name: 'events',
        description: 'معالج أحداث المجموعات مع منشن صحيح'
    },
    onBotAddedToGroup,
    onBotRemovedFromGroup,
    onMemberJoin,
    onMemberLeave,
    manualWelcome,
    getUserName,
    getPhoneNumber,
    getGroupMemberName
};