"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ingestText = ingestText;
exports.ingestFile = ingestFile;
exports.ingestUrl = ingestUrl;
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const db_1 = __importDefault(require("./db"));
const ai_1 = require("./ai");
async function ingestText(text, source) {
    console.log(`Extracting facts from ${source || 'text'}...`);
    const facts = await (0, ai_1.extractFacts)(text);
    console.log(`Extracted ${facts.length} facts. Generating embeddings and saving...`);
    const savedFacts = [];
    for (const fact of facts) {
        const embedding = await (0, ai_1.getEmbedding)(fact);
        const saved = await db_1.default.fact.create({
            data: {
                content: fact,
                source: source,
                embedding: JSON.stringify(embedding)
            }
        });
        savedFacts.push(saved);
    }
    console.log('Facts saved successfully.');
    return savedFacts;
}
async function ingestFile(filePath) {
    if (!fs_1.default.existsSync(filePath)) {
        console.error(`File not found: ${filePath}`);
        return;
    }
    const stats = fs_1.default.statSync(filePath);
    if (stats.isDirectory()) {
        const files = fs_1.default.readdirSync(filePath);
        for (const file of files) {
            await ingestFile(path_1.default.join(filePath, file));
        }
    }
    else if (stats.isFile()) {
        const ext = path_1.default.extname(filePath).toLowerCase();
        if (ext === '.txt' || ext === '.md') {
            console.log(`Ingesting file: ${filePath}`);
            const content = fs_1.default.readFileSync(filePath, 'utf-8');
            await ingestText(content, filePath);
        }
    }
}
async function ingestUrl(url) {
    console.log(`Ingesting URL: ${url}`);
    try {
        const response = await fetch(url);
        const html = await response.text();
        // Simple HTML to text (strip tags, handle basic structure)
        // Replace <script>, <style> and tags with space
        let text = html
            .replace(/<script\b[^>]*>([\s\S]*?)<\/script>/gim, "")
            .replace(/<style\b[^>]*>([\s\S]*?)<\/style>/gim, "")
            .replace(/<[^>]+>/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
        // Limit text size to avoid blowing up context
        text = text.substring(0, 10000);
        await ingestText(text, url);
    }
    catch (error) {
        console.error(`Failed to ingest URL ${url}:`, error);
    }
}
// Allow running from command line
if (require.main === module) {
    const input = process.argv.slice(2).join(' ');
    if (!input) {
        console.error('Please provide text, a file path, or a URL to ingest.');
    }
    else {
        if (input.startsWith('http')) {
            ingestUrl(input).then(() => process.exit(0));
        }
        else if (fs_1.default.existsSync(input)) {
            ingestFile(input).then(() => process.exit(0));
        }
        else {
            ingestText(input, 'CLI').then(() => process.exit(0));
        }
    }
}
