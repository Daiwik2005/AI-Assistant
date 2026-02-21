"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const cors_1 = __importDefault(require("cors"));
const db_1 = __importDefault(require("./db"));
const ai_1 = require("./ai");
const ingest_1 = require("./ingest");
const consolidate_1 = require("./consolidate");
const query_brain_1 = require("./query_brain");
const extractor_1 = require("./services/extractor");
const slack_1 = require("./integrations/slack");
const gmail_1 = require("./integrations/gmail");
const app = (0, express_1.default)();
app.use((0, cors_1.default)());
app.use(express_1.default.json());
// RAG Bridge endpoint
app.post('/ask', async (req, res) => {
    const { question } = req.body;
    if (!question)
        return res.status(400).json({ error: 'Question is required' });
    try {
        const answer = await (0, query_brain_1.queryBrain)(question);
        res.json({ answer });
    }
    catch (error) {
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
        await (0, extractor_1.extractAndSaveFacts)(text);
        res.json({ success: true, message: 'Facts extracted and stored successfully.' });
    }
    catch (error) {
        console.error('Extraction error:', error);
        res.status(500).json({ error: 'Failed to process and ingest text' });
    }
});
// Chat endpoint
app.post('/api/chat', async (req, res) => {
    const { message, conversationId } = req.body;
    let cid = conversationId;
    if (!cid) {
        const conv = await db_1.default.conversation.create({ data: {} });
        cid = conv.id;
    }
    try {
        // 1. Save user message
        await db_1.default.message.create({
            data: { role: 'user', content: message, conversationId: cid }
        });
        // 2. Semantic Search
        const queryEmbedding = await (0, ai_1.getEmbedding)(message);
        const allFacts = await db_1.default.fact.findMany();
        const allMemories = await db_1.default.memory.findMany();
        const entries = [
            ...allFacts.map(f => ({ content: f.content, embedding: f.embedding, type: 'Fact' })),
            ...allMemories.map(m => ({ content: m.content, embedding: m.embedding, type: 'Memory' }))
        ];
        const ranked = entries
            .map(entry => ({
            ...entry,
            similarity: entry.embedding ? (0, ai_1.cosineSimilarity)(queryEmbedding, JSON.parse(entry.embedding)) : 0
        }))
            .filter(f => f.similarity > 0.45)
            .sort((a, b) => b.similarity - a.similarity)
            .slice(0, 5);
        const context = ranked.map(f => `[${f.type}] ${f.content}`).join('\n');
        // 3. Get History
        const history = await db_1.default.message.findMany({
            where: { conversationId: cid },
            orderBy: { createdAt: 'asc' },
            take: 20
        });
        const chatHistory = history.map(m => ({
            role: m.role,
            content: m.content
        }));
        // 4. Chat
        const response = await (0, ai_1.chat)(message, context, chatHistory.slice(0, -1));
        // 5. Save assistant message
        await db_1.default.message.create({
            data: { role: 'assistant', content: response, conversationId: cid }
        });
        res.json({ response, conversationId: cid, context: ranked });
    }
    catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Failed to chat' });
    }
});
// Ingest endpoints
app.post('/api/ingest', async (req, res) => {
    const { type, payload } = req.body;
    try {
        if (type === 'text')
            await (0, ingest_1.ingestText)(payload, 'Web UI');
        else if (type === 'url')
            await (0, ingest_1.ingestUrl)(payload);
        else if (type === 'file')
            await (0, ingest_1.ingestFile)(payload);
        res.json({ success: true });
    }
    catch (error) {
        res.status(500).json({ error: 'Ingestion failed' });
    }
});
// Get stats
app.get('/api/stats', async (req, res) => {
    const factCount = await db_1.default.fact.count();
    const memoryCount = await db_1.default.memory.count();
    const convCount = await db_1.default.conversation.count();
    res.json({ facts: factCount, memories: memoryCount, conversations: convCount });
});
// Consolidate
app.post('/api/consolidate', async (req, res) => {
    const { conversationId } = req.body;
    await (0, consolidate_1.consolidateConversation)(conversationId);
    res.json({ success: true });
});
// Start integration workers
(0, slack_1.initSlackIntegration)();
(0, gmail_1.initGmailIntegration)();
const PORT = 3001;
app.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));
