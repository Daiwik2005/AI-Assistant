"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.extractAndSaveFacts = extractAndSaveFacts;
const db_1 = __importDefault(require("../db"));
const ollama_1 = __importDefault(require("ollama"));
const dotenv_1 = __importDefault(require("dotenv"));
const ai_1 = require("../ai");
dotenv_1.default.config();
const model = process.env.OLLAMA_MODEL || 'llama3.2:latest';
/**
 * Parses raw text, extracts important facts using Ollama, and saves them to the Prisma Fact table.
 * @param text The raw text to extract facts from
 */
async function extractAndSaveFacts(text) {
    if (!text || text.trim().length === 0)
        return;
    try {
        const systemPrompt = "You are a memory extractor. Extract only important facts, deadlines, or preferences from this text. Respond in a brief list of standalone statements. Do not include introductory text, conversational fluff, or numbering.";
        const response = await ollama_1.default.chat({
            model: model,
            messages: [
                { role: 'system', content: systemPrompt },
                { role: 'user', content: text }
            ]
        });
        const rawList = response.message.content;
        // Split by newlines, filter empty lines, remove any markdown list hyphens/asterisks
        const statements = rawList
            .split('\n')
            .map(line => line.replace(/^[\s\-\*0-9\.]+\s*/, '').trim())
            .filter(line => line.length > 0);
        for (const statement of statements) {
            // Optional: Generate embedding here if you'd like to use semantic search alongside keyword search later, 
            // but the user only specifically requests keyword search for this step.
            const embedding = await (0, ai_1.getEmbedding)(statement);
            await db_1.default.fact.create({
                data: {
                    content: statement,
                    source: 'Automated Worker',
                    embedding: JSON.stringify(embedding)
                }
            });
            console.log(`✅ New Fact Learned: ${statement}`);
        }
    }
    catch (error) {
        console.error('Failed to extract and save facts:', error);
    }
}
