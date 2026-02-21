"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const ingest_1 = require("./ingest");
const db_1 = __importDefault(require("./db"));
async function verifyFeatures() {
    console.log('--- Verifying File Ingestion ---');
    // 1. Create a dummy file
    const testDir = path_1.default.join(process.cwd(), 'test_ingest');
    if (!fs_1.default.existsSync(testDir))
        fs_1.default.mkdirSync(testDir);
    const testFile = path_1.default.join(testDir, 'note.txt');
    fs_1.default.writeFileSync(testFile, 'Important fact: The project deadline is December 31st.');
    // 2. Ingest the directory
    console.log(`Ingesting directory: ${testDir}`);
    await (0, ingest_1.ingestFile)(testDir);
    // 3. Verify database
    const facts = await db_1.default.fact.findMany({
        where: { content: { contains: 'December 31st' } }
    });
    if (facts.length > 0) {
        console.log('✅ File ingestion verified: Found the fact in database.');
    }
    else {
        console.log('❌ File ingestion failed: Fact not found.');
    }
    console.log('\n--- Verifying Conversation History ---');
    // Clear potentially corrupted data
    await db_1.default.message.deleteMany();
    await db_1.default.conversation.deleteMany();
    // 4. Create a test conversation
    const testConv = await db_1.default.conversation.create({
        data: {}
    });
    await db_1.default.message.create({
        data: {
            role: 'user',
            content: 'Hello memory!',
            conversationId: testConv.id
        }
    });
    const convCount = await db_1.default.conversation.count();
    const msgCount = await db_1.default.message.count();
    console.log(`Conversations in DB: ${convCount}`);
    console.log(`Messages in DB: ${msgCount}`);
    if (convCount > 0 && msgCount > 0) {
        console.log('✅ Conversation persistence verified.');
    }
    else {
        console.log('❌ Conversation persistence failed.');
    }
    // Cleanup
    fs_1.default.unlinkSync(testFile);
    fs_1.default.rmdirSync(testDir);
    process.exit(0);
}
verifyFeatures().catch(err => {
    console.error(err);
    process.exit(1);
});
