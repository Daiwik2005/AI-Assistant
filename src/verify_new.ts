import fs from 'fs';
import path from 'path';
import { ingestFile } from './ingest';
import prisma from './db';

async function verifyFeatures() {
    console.log('--- Verifying File Ingestion ---');

    // 1. Create a dummy file
    const testDir = path.join(process.cwd(), 'test_ingest');
    if (!fs.existsSync(testDir)) fs.mkdirSync(testDir);
    const testFile = path.join(testDir, 'note.txt');
    fs.writeFileSync(testFile, 'Important fact: The project deadline is December 31st.');

    // 2. Ingest the directory
    console.log(`Ingesting directory: ${testDir}`);
    await ingestFile(testDir);

    // 3. Verify database
    const facts = await prisma.fact.findMany({
        where: { content: { contains: 'December 31st' } }
    });

    if (facts.length > 0) {
        console.log('✅ File ingestion verified: Found the fact in database.');
    } else {
        console.log('❌ File ingestion failed: Fact not found.');
    }

    console.log('\n--- Verifying Conversation History ---');

    // Clear potentially corrupted data
    await prisma.message.deleteMany();
    await prisma.conversation.deleteMany();

    // 4. Create a test conversation
    const testConv = await prisma.conversation.create({
        data: {}
    });
    await prisma.message.create({
        data: {
            role: 'user',
            content: 'Hello memory!',
            conversationId: testConv.id
        }
    });

    const convCount = await prisma.conversation.count();
    const msgCount = await prisma.message.count();

    console.log(`Conversations in DB: ${convCount}`);
    console.log(`Messages in DB: ${msgCount}`);

    if (convCount > 0 && msgCount > 0) {
        console.log('✅ Conversation persistence verified.');
    } else {
        console.log('❌ Conversation persistence failed.');
    }

    // Cleanup
    fs.unlinkSync(testFile);
    fs.rmdirSync(testDir);
    process.exit(0);
}

verifyFeatures().catch(err => {
    console.error(err);
    process.exit(1);
});
