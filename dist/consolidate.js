"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.consolidateConversation = consolidateConversation;
const db_1 = __importDefault(require("./db"));
const ollama_1 = __importDefault(require("ollama"));
const dotenv_1 = __importDefault(require("dotenv"));
const ai_1 = require("./ai");
dotenv_1.default.config();
const model = process.env.OLLAMA_MODEL || 'llama3.2:latest';
async function consolidateConversation(conversationId) {
    console.log(`Consolidating conversation ${conversationId}...`);
    const messages = await db_1.default.message.findMany({
        where: { conversationId },
        orderBy: { createdAt: 'asc' }
    });
    if (messages.length === 0)
        return;
    const chatTranscript = messages
        .map(m => `${m.role.toUpperCase()}: ${m.content}`)
        .join('\n');
    const prompt = `Summarize the following conversation into a few key facts or context that should be remembered for future interactions with this user.
  Only return the summarized facts, one per line. Do not include any other text.
  
  Conversation:
  ${chatTranscript}`;
    const response = await ollama_1.default.chat({
        model: model,
        messages: [{ role: 'user', content: prompt }],
    });
    const memories = response.message.content.split('\n').filter(line => line.trim().length > 0);
    console.log(`Extracted ${memories.length} memories. Saving with embeddings...`);
    for (const memoryContent of memories) {
        const embedding = await (0, ai_1.getEmbedding)(memoryContent);
        await db_1.default.memory.create({
            data: {
                content: memoryContent,
                embedding: JSON.stringify(embedding)
            }
        });
    }
    console.log('Consolidation complete.');
}
// Allow running for all recent conversations
if (require.main === module) {
    db_1.default.conversation.findMany({
        orderBy: { createdAt: 'desc' },
        take: 5
    }).then(async (convs) => {
        for (const conv of convs) {
            await consolidateConversation(conv.id);
        }
        process.exit(0);
    });
}
