import express from 'express';
import cors from 'cors';
import prisma from './db';
import { chat, getEmbedding, cosineSimilarity } from './ai';
import { ingestText, ingestFile, ingestUrl } from './ingest';
import { consolidateConversation } from './consolidate';
import { queryBrain } from './query_brain';
import { extractAndSaveFacts } from './services/extractor';
import { initSlackIntegration } from './integrations/slack';
import { initGmailIntegration } from './integrations/gmail';

const app = express();
app.use(cors());
app.use(express.json());

// RAG Bridge endpoint
app.post('/ask', async (req, res) => {
    const { question } = req.body;
    if (!question) return res.status(400).json({ error: 'Question is required' });

    try {
        const answer = await queryBrain(question);
        res.json({ answer });
    } catch (error) {
        console.error('Error in /ask:', error);
        res.status(500).json({ error: 'Failed to process question' });
    }
});

// Automated Fact Ingestion Worker Endpoint
app.post('/ingest', async (req, res) => {
    const { text } = req.body;
    if (!text) {
        return res.status(400).json({ error: 'Text field is required' });
    }

    try {
        await extractAndSaveFacts(text);
        res.json({ success: true, message: 'Facts extracted and stored successfully.' });
    } catch (error) {
        console.error('Extraction error:', error);
        res.status(500).json({ error: 'Failed to process and ingest text' });
    }
});

// Chat endpoint
app.post('/api/chat', async (req, res) => {
    const { message, conversationId } = req.body;

    let cid = conversationId;
    if (!cid) {
        const conv = await prisma.conversation.create({ data: {} });
        cid = conv.id;
    }

    try {
        // 1. Save user message
        await prisma.message.create({
            data: { role: 'user', content: message, conversationId: cid }
        });

        // 2. Semantic Search
        const queryEmbedding = await getEmbedding(message);
        const allFacts = await prisma.fact.findMany();
        const allMemories = await prisma.memory.findMany();

        const entries = [
            ...allFacts.map(f => ({ content: f.content, embedding: f.embedding, type: 'Fact' })),
            ...allMemories.map(m => ({ content: m.content, embedding: m.embedding, type: 'Memory' }))
        ];

        const ranked = entries
            .map(entry => ({
                ...entry,
                similarity: entry.embedding ? cosineSimilarity(queryEmbedding, JSON.parse(entry.embedding)) : 0
            }))
            .filter(f => f.similarity > 0.45)
            .sort((a, b) => b.similarity - a.similarity)
            .slice(0, 5);

        const context = ranked.map(f => `[${f.type}] ${f.content}`).join('\n');

        // 3. Get History
        const history = await prisma.message.findMany({
            where: { conversationId: cid },
            orderBy: { createdAt: 'asc' },
            take: 20
        });

        const chatHistory = history.map(m => ({
            role: m.role as 'user' | 'assistant',
            content: m.content
        }));

        // 4. Chat
        const response = await chat(message, context, chatHistory.slice(0, -1));

        // 5. Save assistant message
        await prisma.message.create({
            data: { role: 'assistant', content: response, conversationId: cid }
        });

        res.json({ response, conversationId: cid, context: ranked });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Failed to chat' });
    }
});

// Ingest endpoints
app.post('/api/ingest', async (req, res) => {
    const { type, payload } = req.body;
    try {
        if (type === 'text') await ingestText(payload, 'Web UI');
        else if (type === 'url') await ingestUrl(payload);
        else if (type === 'file') await ingestFile(payload);
        res.json({ success: true });
    } catch (error) {
        res.status(500).json({ error: 'Ingestion failed' });
    }
});

// Get stats
app.get('/api/stats', async (req, res) => {
    const factCount = await prisma.fact.count();
    const memoryCount = await prisma.memory.count();
    const convCount = await prisma.conversation.count();
    res.json({ facts: factCount, memories: memoryCount, conversations: convCount });
});

// Consolidate
app.post('/api/consolidate', async (req, res) => {
    const { conversationId } = req.body;
    await consolidateConversation(conversationId);
    res.json({ success: true });
});

// Start integration workers
initSlackIntegration();
initGmailIntegration();

const PORT = 3001;
app.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));
