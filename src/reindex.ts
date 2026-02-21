import prisma from './db';
import { getEmbedding } from './ai';

async function reindex() {
    console.log('Re-indexing facts and memories...');

    const facts = await prisma.fact.findMany({
        where: { embedding: null }
    });

    console.log(`Found ${facts.length} facts to index.`);

    for (const fact of facts) {
        console.log(`Indexing fact: ${fact.content.substring(0, 30)}...`);
        const embedding = await getEmbedding(fact.content);
        await prisma.fact.update({
            where: { id: fact.id },
            data: { embedding: JSON.stringify(embedding) }
        });
    }

    const memories = await prisma.memory.findMany({
        where: { embedding: null }
    });

    console.log(`Found ${memories.length} memories to index.`);

    for (const memory of memories) {
        console.log(`Indexing memory: ${memory.content.substring(0, 30)}...`);
        const embedding = await getEmbedding(memory.content);
        await prisma.memory.update({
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
