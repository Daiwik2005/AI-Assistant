"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const readline_1 = __importDefault(require("readline"));
const db_1 = __importDefault(require("./db"));
const ai_1 = require("./ai");
const consolidate_1 = require("./consolidate");
const rl = readline_1.default.createInterface({
    input: process.stdin,
    output: process.stdout
});
async function main() {
    console.log('Local Memory Assistant (Phase 2 - Advanced)');
    console.log('Type your question or "exit" to quit.');
    const conversation = await db_1.default.conversation.create({ data: {} });
    const conversationId = conversation.id;
    const askQuestion = () => {
        rl.question('> ', async (input) => {
            if (input.toLowerCase() === 'exit') {
                process.stdout.write('Consolidating memories...');
                await (0, consolidate_1.consolidateConversation)(conversationId);
                console.log(' Goodbye!');
                rl.close();
                return;
            }
            try {
                await db_1.default.message.create({
                    data: { role: 'user', content: input, conversationId }
                });
                const history = await db_1.default.message.findMany({
                    where: { conversationId },
                    orderBy: { createdAt: 'asc' }
                });
                const chatHistory = history.map(m => ({
                    role: m.role,
                    content: m.content
                }));
                // Semantic Search across Facts and Memories
                console.log('Searching memory...');
                const queryEmbedding = await (0, ai_1.getEmbedding)(input);
                const allFacts = await db_1.default.fact.findMany();
                const allMemories = await db_1.default.memory.findMany();
                const entries = [
                    ...allFacts.map(f => ({ content: f.content, embedding: f.embedding, type: 'Fact' })),
                    ...allMemories.map(m => ({ content: m.content, embedding: m.embedding, type: 'Memory' }))
                ];
                const ranked = entries
                    .map(entry => ({
                    ...entry,
                    similarity: entry.embedding
                        ? (0, ai_1.cosineSimilarity)(queryEmbedding, JSON.parse(entry.embedding))
                        : 0
                }))
                    .filter(f => f.similarity > 0.45)
                    .sort((a, b) => b.similarity - a.similarity)
                    .slice(0, 7);
                const context = ranked.map(f => `[${f.type}] ${f.content}`).join('\n');
                console.log('Thinking...');
                const response = await (0, ai_1.chat)(input, context, chatHistory.slice(0, -1));
                console.log(`\nAssistant: ${response}\n`);
                await db_1.default.message.create({
                    data: { role: 'assistant', content: response, conversationId }
                });
            }
            catch (error) {
                console.error('Error:', error);
            }
            askQuestion();
        });
    };
    askQuestion();
}
main();
