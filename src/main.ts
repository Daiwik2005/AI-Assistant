import readline from 'readline';
import prisma from './db';
import { chat, ChatMessage, getEmbedding, cosineSimilarity } from './ai';
import { consolidateConversation } from './consolidate';

const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
});

async function main() {
    console.log('Local Memory Assistant (Phase 2 - Advanced)');
    console.log('Type your question or "exit" to quit.');

    const conversation = await prisma.conversation.create({ data: {} });
    const conversationId = conversation.id;

    const askQuestion = () => {
        rl.question('> ', async (input) => {
            if (input.toLowerCase() === 'exit') {
                process.stdout.write('Consolidating memories...');
                await consolidateConversation(conversationId);
                console.log(' Goodbye!');
                rl.close();
                return;
            }

            try {
                await prisma.message.create({
                    data: { role: 'user', content: input, conversationId }
                });

                const history = await prisma.message.findMany({
                    where: { conversationId },
                    orderBy: { createdAt: 'asc' }
                });

                const chatHistory: ChatMessage[] = history.map(m => ({
                    role: m.role as 'user' | 'assistant',
                    content: m.content
                }));

                // Semantic Search across Facts and Memories
                console.log('Searching memory...');
                const queryEmbedding = await getEmbedding(input);

                const allFacts = await prisma.fact.findMany();
                const allMemories = await prisma.memory.findMany();

                const entries = [
                    ...allFacts.map(f => ({ content: f.content, embedding: f.embedding, type: 'Fact' })),
                    ...allMemories.map(m => ({ content: m.content, embedding: m.embedding, type: 'Memory' }))
                ];

                const ranked = entries
                    .map(entry => ({
                        ...entry,
                        similarity: entry.embedding
                            ? cosineSimilarity(queryEmbedding, JSON.parse(entry.embedding))
                            : 0
                    }))
                    .filter(f => f.similarity > 0.45)
                    .sort((a, b) => b.similarity - a.similarity)
                    .slice(0, 7);

                const context = ranked.map(f => `[${f.type}] ${f.content}`).join('\n');

                console.log('Thinking...');
                const response = await chat(input, context, chatHistory.slice(0, -1));

                console.log(`\nAssistant: ${response}\n`);

                await prisma.message.create({
                    data: { role: 'assistant', content: response, conversationId }
                });

            } catch (error) {
                console.error('Error:', error);
            }

            askQuestion();
        });
    };

    askQuestion();
}

main();
