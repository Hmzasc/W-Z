/**
 * إدارة المجموعات المسموحة
 */

const fs = require('fs');
const path = require('path');

const config = {
    name: 'approve',
    aliases: ['موافقة', 'groups', 'مجموعات'],
    description: 'إدارة المجموعات المسموحة',
    usage: '.approve (لعرض المجموعات المفعلة)',
    category: 'المطور',
    ownerOnly: true
};

const allowedGroupsPath = path.join(__dirname, '../data/allowed_groups.json');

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
        console.error('⚠️ خطأ في قراءة المجموعات:', error.message);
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
        return true;
    } catch (error) {
        console.error('⚠️ خطأ في حفظ المجموعات:', error.message);
        return false;
    }
}

async function execute(sock, chatId, message, args) {
    try {
        const allowedGroups = getAllowedGroups();
        
        if (allowedGroups.length === 0) {
            await sock.sendMessage(chatId, {
                text: `📋 *المجموعات المُفعّلة*\n\n⚠️ لا توجد مجموعات مُفعّلة حالياً\n\n💡 لتفعيل مجموعة، قم بإضافة البوت لها`
            }, { quoted: message });
            return;
        }
        
        let text = `📋 *المجموعات المُفعّلة* (${allowedGroups.length})\n\n`;
        
        for (let i = 0; i < allowedGroups.length; i++) {
            const groupId = allowedGroups[i];
            try {
                const groupMeta = await sock.groupMetadata(groupId);
                text += `${i + 1}. ${groupMeta.subject}\n`;
                text += `   👥 ${groupMeta.participants.length} عضو\n\n`;
            } catch (error) {
                text += `${i + 1}. ${groupId}\n`;
                text += `   ⚠️ لا يمكن الوصول للمجموعة\n\n`;
            }
        }
        
        text += `💡 لإزالة مجموعة: اطرد البوت منها`;
        
        await sock.sendMessage(chatId, {
            text
        }, { quoted: message });
        
    } catch (error) {
        console.error('❌ خطأ في approve:', error.message);
        await sock.sendMessage(chatId, {
            text: `❌ حدث خطأ: ${error.message}`
        }, { quoted: message });
    }
}

// دوال للتوافق مع الكود القديم
function isApproved(id) {
    return true; // غير مستخدمة الآن
}

function addPending(id, isGroup = false) {
    return true; // غير مستخدمة الآن
}

module.exports = { config, execute, isApproved, addPending };