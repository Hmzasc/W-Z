const settings = require('../settings');
const { isSudo } = require('./index');

function normalize(id = '') {
    return id
        .split(':')[0]
        .split('@')[0]
        .replace(/\D/g, '');
}

// دالة للحصول على الرقم الحقيقي من sock.user
function getBotRealNumber(sock) {
    if (!sock?.user?.id) return null;
    const realNumber = sock.user.id.split(':')[0].replace(/\D/g, '');
    return realNumber;
}

async function isOwnerOrSudo(senderId, sock = null, chatId = null) {
    const senderClean = normalize(senderId);
    
    console.log('🔍 [isOwner] فحص المرسل:', senderId);
    console.log('🔍 [isOwner] الرقم المنظف:', senderClean);

    // قائمة المالكين من settings
    const owners = Array.isArray(settings.ownerNumber)
        ? settings.ownerNumber
        : [settings.ownerNumber];

    const cleanOwners = owners.map(o => normalize(o));
    console.log('🔍 [isOwner] قائمة المالكين:', cleanOwners);

    // ✅ مقارنة مباشرة بالأرقام
    if (cleanOwners.includes(senderClean)) {
        console.log('✅ [isOwner] تم التعرف على المالك مباشرة:', senderClean);
        return true;
    }

    // ✅ فحص إذا كان حساب البوت نفسه
    const botRealNumber = getBotRealNumber(sock);
    if (botRealNumber && cleanOwners.includes(botRealNumber)) {
        if (sock?.user?.id && senderId === sock.user.id) {
            console.log('✅ [isOwner] المرسل هو حساب البوت نفسه');
            return true;
        }
        if (sock?.user?.lid && senderId === sock.user.lid) {
            console.log('✅ [isOwner] المرسل هو حساب البوت نفسه (LID)');
            return true;
        }
    }

    // ✅ فحص القروبات والمحادثات - البحث عن الرقم الحقيقي
    if (sock && chatId) {
        try {
            if (chatId.endsWith('@g.us')) {
                const metadata = await sock.groupMetadata(chatId);
                const participant = metadata.participants.find(p => {
                    const pId = normalize(p.id);
                    const pLid = p.lid ? normalize(p.lid) : null;
                    
                    const isOwnerById = cleanOwners.includes(pId);
                    const isOwnerByLid = pLid && cleanOwners.includes(pLid);
                    
                    const isSender = (
                        pId === senderClean ||
                        pLid === senderClean ||
                        p.id === senderId ||
                        (p.lid && p.lid === senderId)
                    );
                    
                    if ((isOwnerById || isOwnerByLid) && isSender) {
                        console.log('✅ [isOwner] وجدنا المالك في المجموعة');
                        console.log('   - رقمه الحقيقي:', pId);
                        console.log('   - LID:', pLid);
                        return true;
                    }
                    
                    return false;
                });

                if (participant) return true;
            } else {
                // المحادثات الخاصة - فحص مع store
                try {
                    const contactId = senderId.split('@')[0];
                    
                    // فحص إذا كان الرقم يحتوي على رقم المالك
                    if (contactId && cleanOwners.some(owner => 
                        contactId.includes(owner) || owner.includes(contactId)
                    )) {
                        console.log('✅ [isOwner] تم التعرف على المالك في المحادثة الخاصة');
                        return true;
                    }
                } catch (e) {
                    console.log('⚠️ [isOwner] خطأ في فحص المحادثة:', e.message);
                }
            }
        } catch (e) {
            console.error('❌ [isOwner] خطأ في الفحص:', e.message);
        }
    }

    // ✅ SUDO
    try {
        const isSudoUser = await isSudo(senderId);
        if (isSudoUser) {
            console.log('✅ [isOwner] مستخدم SUDO:', senderClean);
            return true;
        }
    } catch {}

    console.log('❌ [isOwner] ليس مالك - الرقم لا يطابق');
    return false;
}

module.exports = isOwnerOrSudo;