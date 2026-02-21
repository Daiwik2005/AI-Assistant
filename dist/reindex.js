"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const db_1 = __importDefault(require("./db"));
const ai_1 = require("./ai");
async function reindex() {
    console.log('Re-indexing facts and memories...');
    const facts = await db_1.default.fact.findMany({
        where: { embedding: null }
    });
    console.log(`Found ${facts.length} facts to index.`);
    for (const fact of facts) {
        console.log(`Indexing fact: ${fact.content.substring(0, 30)}...`);
        const embedding = await (0, ai_1.getEmbedding)(fact.content);
        await db_1.default.fact.update({
            where: { id: fact.id },
            data: { embedding: JSON.stringify(embedding) }
        });
    }
    const memories = await db_1.default.memory.findMany({
        where: { embedding: null }
    });
    console.log(`Found ${memories.length} memories to index.`);
    for (const memory of memories) {
        console.log(`Indexing memory: ${memory.content.substring(0, 30)}...`);
        const embedding = await (0, ai_1.getEmbedding)(memory.content);
        await db_1.default.memory.update({
            where: { id: memory.id },
            data: { embedding: JSON.stringify(embedding) }
        });
    }
    console.log('Re-indexing complete.');
    process.exit(0);
}
reindex().catch(err => {
    console.error(err);
    process.exit(1);
});
