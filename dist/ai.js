"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.chat = chat;
exports.extractFacts = extractFacts;
exports.getEmbedding = getEmbedding;
exports.cosineSimilarity = cosineSimilarity;
const ollama_1 = __importDefault(require("ollama"));
const dotenv_1 = __importDefault(require("dotenv"));
dotenv_1.default.config();
const model = process.env.OLLAMA_MODEL || 'llama3.2:latest';
const embedModel = process.env.OLLAMA_EMBED_MODEL || 'nomic-embed-text';
async function chat(prompt, context, history = []) {
    const messages = [...history];
    if (context) {
        messages.push({
            role: 'system',
            content: `Context of relevant facts:\n${context}`
        });
    }
    messages.push({ role: 'user', content: prompt });
    const response = await ollama_1.default.chat({
        model: model,
        messages: messages,
    });
    return response.message.content;
}
async function extractFacts(text) {
    const prompt = `Extract key facts, decisions, and deadlines from the following text as a list of independent statements.
  Only return the facts, one per line. Do not include any other text or formatting.
  
  Text:
  ${text}`;
    const response = await ollama_1.default.chat({
        model: model,
        messages: [{ role: 'user', content: prompt }],
    });
    return response.message.content.split('\n').filter(line => line.trim().length > 0);
}
async function getEmbedding(text) {
    const response = await ollama_1.default.embed({
        model: embedModel,
        input: text,
    });
    return response.embeddings[0]; // Returns number[]
}
function cosineSimilarity(vecA, vecB) {
    const dotProduct = vecA.reduce((sum, a, i) => sum + a * vecB[i], 0);
    const magnitudeA = Math.sqrt(vecA.reduce((sum, a) => sum + a * a, 0));
    const magnitudeB = Math.sqrt(vecB.reduce((sum, b) => sum + b * b, 0));
    return dotProduct / (magnitudeA * magnitudeB);
}
