import prisma from './db';
import ollama from 'ollama';
import dotenv from 'dotenv';
import { getEmbedding } from './ai';

dotenv.config();

const model = process.env.OLLAMA_MODEL || 'llama3.2:latest';

export async function consolidateConversation(conversationId: string) {
    console.log(`Consolidating conversation ${conversationId}...`);

    const messages = await prisma.message.findMany({
        where: { conversationId },
        orderBy: { createdAt: 'asc' }
    });

    if (messages.length === 0) return;

    const chatTranscript = messages
        .map(m => `${m.role.toUpperCase()}: ${m.content}`)
        .join('\n');

    const prompt = `Summarize the following conversation into a few key facts or context that should be remembered for future interactions with this user.
  Only return the summarized facts, one per line. Do not include any other text.
  
  Conversation:
  ${chatTranscript}`;

    const response = await ollama.chat({
        model: model,
        messages: [{ role: 'user', content: prompt }],
    });

    const memories = response.message.content.split('\n').filter(line => line.trim().length > 0);

    console.log(`Extracted ${memories.length} memories. Saving with embeddings...`);

    for (const memoryContent of memories) {
        const embedding = await getEmbedding(memoryContent);
        await prisma.memory.create({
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
    prisma.conversation.findMany({
        orderBy: { createdAt: 'desc' },
        take: 5
    }).then(async (convs) => {
        for (const conv of convs) {
            await consolidateConversation(conv.id);
        }
        process.exit(0);
    });
}
