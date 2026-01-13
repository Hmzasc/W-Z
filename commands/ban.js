const fs = require('fs');
const path = require('path');

const config = {
    name: 'ban',
    aliases: ['حظر', 'unban', 'فك_حظر'],
    description: 'حظر أو فك حظر مستخدم',
    usage: '.ban @منشن أو .unban @منشن',
    category: 'المطور',
    ownerOnly: true
};

const banFilePath = path.join(__dirname, '../data/banned.json');

function getBannedUsers() {
    try {
        if (!fs.existsSync(banFilePath)) {
            const dir = path.dirname(banFilePath);
            if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
            fs.writeFileSync(banFilePath, JSON.stringify({ users: [] }, null, 2));
        }
        return JSON.parse(fs.readFileSync(banFilePath, 'utf8'));
    } catch (error) {
        return { users: [] };
    }
}

function saveBannedUsers(data) {
    const dir = path.dirname(banFilePath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(banFilePath, JSON.stringify(data, null, 2));
}

async function execute(sock, chatId, message, args) {
    const senderId = message.key.participant || message.key.remoteJid;
    const commandName = args.split(' ')[0].substring(1).toLowerCase();
    
    let targetUser = null;
    
    const mentionedJid = message.message?.extendedTextMessage?.contextInfo?.mentionedJid?.[0];
    if (mentionedJid) {
        targetUser = mentionedJid;
    } else if (message.message?.extendedTextMessage?.contextInfo?.participant) {
        targetUser = message.message.extendedTextMessage.contextInfo.participant;
    } else {
        const phoneMatch = args.match(/\d{10,15}/);
        if (phoneMatch) {
            targetUser = phoneMatch[0] + '@s.whatsapp.net';
        }
    }
    
    if (!targetUser) {
        await sock.sendMessage(chatId, {
            text: `❌ *الاستخدام:*\n\n.ban @منشن\n.unban @منشن`
        }, { quoted: message });
        return;
    }
    
    if (targetUser === senderId) {
        await sock.sendMessage(chatId, {
            text: '❌ لا يمكنك حظر نفسك!'
        }, { quoted: message });
        return;
    }
    
    const bannedData = getBannedUsers();
    const isUnban = commandName === 'unban' || commandName === 'فك_حظر';
    
    if (isUnban) {
        const index = bannedData.users.findIndex(u => u.id === targetUser);
        if (index === -1) {
            await sock.sendMessage(chatId, {
                text: `⚠️ غير محظور!`
            }, { quoted: message });
            return;
        }
        
        bannedData.users.splice(index, 1);
        saveBannedUsers(bannedData);
        
        await sock.sendMessage(chatId, {
            text: `✅ تم فك الحظر!\n\n📱 ${targetUser.split('@')[0]}`
        }, { quoted: message });
        
    } else {
        if (bannedData.users.some(u => u.id === targetUser)) {
            await sock.sendMessage(chatId, {
                text: `⚠️ محظور مسبقاً!`
            }, { quoted: message });
            return;
        }
        
        bannedData.users.push({
            id: targetUser,
            bannedBy: senderId,
            bannedAt: Date.now()
        });
        
        saveBannedUsers(bannedData);
        
        await sock.sendMessage(chatId, {
            text: `🚫 تم الحظر!\n\n📱 ${targetUser.split('@')[0]}`
        }, { quoted: message });
    }
}

function isBanned(userId) {
    try {
        const bannedData = getBannedUsers();
        return bannedData.users.some(u => u.id === userId);
    } catch (error) {
        return false;
    }
}

module.exports = { config, execute, isBanned };