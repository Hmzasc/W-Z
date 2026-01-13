/**
 * CommandManager - مدير الأوامر الديناميكي
 */

const fs = require('fs');
const path = require('path');

class CommandManager {
    constructor() {
        this.commands = new Map();
        this.commandsDir = path.join(__dirname, '../commands');
        this.aliases = new Map();
        this.loadCommands();
    }

    loadCommands() {
        try {
            this.commands.clear();
            this.aliases.clear();

            if (!fs.existsSync(this.commandsDir)) {
                console.error('❌ مجلد commands/ غير موجود!');
                return;
            }

            const files = fs.readdirSync(this.commandsDir).filter(f => 
                f.endsWith('.js') && !f.startsWith('_')
            );

            console.log(`📦 تحميل ${files.length} أمر...`);

            for (const file of files) {
                try {
                    const filePath = path.join(this.commandsDir, file);
                    
                    delete require.cache[require.resolve(filePath)];
                    
                    const commandModule = require(filePath);
                    
                    if (!commandModule) continue;

                    let commandName, executeFunc, onReplyFunc, config;
                    
                    if (commandModule.config && commandModule.execute) {
                        config = commandModule.config;
                        commandName = config.name;
                        executeFunc = commandModule.execute;
                        onReplyFunc = commandModule.onReply || null;
                    } else {
                        console.log(`  ⚠️ ${file}: بنية غير صحيحة`);
                        continue;
                    }
                    
                    this.commands.set(commandName, {
                        name: commandName,
                        execute: executeFunc,
                        onReply: onReplyFunc,
                        config: config,
                        filePath: filePath,
                        aliases: config.aliases || [],
                    });

                    const aliases = config.aliases || [];
                    for (const alias of aliases) {
                        this.aliases.set(alias.toLowerCase(), commandName);
                    }

                    console.log(`  ✅ ${commandName}${aliases.length > 0 ? ` (${aliases.join(', ')})` : ''}`);
                } catch (error) {
                    console.error(`  ❌ ${file}:`, error.message);
                }
            }

            console.log(`✅ تم تحميل ${this.commands.size} أمر\n`);
        } catch (error) {
            console.error('❌ خطأ في loadCommands:', error);
        }
    }

    getCommand(commandName) {
        commandName = commandName.toLowerCase();
        
        if (this.commands.has(commandName)) {
            return this.commands.get(commandName);
        }
        
        if (this.aliases.has(commandName)) {
            const realName = this.aliases.get(commandName);
            return this.commands.get(realName);
        }
        
        return null;
    }

    async executeCommand(commandName, sock, chatId, message, args) {
        const command = this.getCommand(commandName);
        
        if (!command) {
            return false;
        }

        try {
            await command.execute(sock, chatId, message, args);
            return true;
        } catch (error) {
            console.error(`❌ خطأ في ${commandName}:`, error);
            await sock.sendMessage(chatId, {
                text: `❌ خطأ في الأمر: ${error.message}`
            }, { quoted: message });
            return false;
        }
    }

    reloadCommands() {
        this.loadCommands();
    }

    getCommandCount() {
        return this.commands.size;
    }
}

module.exports = CommandManager;