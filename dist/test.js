"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const db_1 = __importDefault(require("./db"));
const ai_1 = require("./ai");
const ingest_1 = require("./ingest");
async function testSemantic() {
    console.log('--- Starting Semantic Search Test ---');
    // 1. Clear and Ingest specific fact
    await db_1.default.fact.deleteMany();
    const fact = "The secret password for the vault is 'Antigravity'.";
    console.log(`Ingesting: "${fact}"`);
    await (0, ingest_1.ingestText)(fact, 'Test');
    // 2. Query with non-overlapping words but similar meaning
    const question = "How do I open the secure storage?";
    console.log(`Question: "${question}"`);
    console.log('Searching memory semantically...');
    const queryEmbedding = await (0, ai_1.getEmbedding)(question);
    const allFacts = await db_1.default.fact.findMany();
    const rankedFacts = allFacts
        .map(f => ({
        ...f,
        similarity: f.embedding ? (0, ai_1.cosineSimilarity)(queryEmbedding, JSON.parse(f.embedding)) : 0
    }))
        .sort((a, b) => b.similarity - a.similarity);
    const bestMatch = rankedFacts[0];
    console.log(`Best match found with similarity ${bestMatch?.similarity.toFixed(4)}: "${bestMatch?.content}"`);
    if (bestMatch && bestMatch.similarity > 0.5) {
        console.log('✅ Semantic retrieval successful.');
        console.log('Thinking...');
        const context = bestMatch.content;
        const response = await (0, ai_1.chat)(question, context);
        console.log(`\nAssistant: ${response}\n`);
        if (response.includes('Antigravity')) {
            console.log('✅ Assistant correctly used semantic context.');
        }
        else {
            console.log('❌ Assistant failed to use context.');
        }
    }
    else {
        console.log('❌ Semantic retrieval failed.');
    }
    process.exit(0);
}
testSemantic().catch(err => {
    console.error(err);
    process.exit(1);
});
