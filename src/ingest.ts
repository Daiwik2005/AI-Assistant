import fs from 'fs';
import path from 'path';
import prisma from './db';
import { extractFacts, getEmbedding } from './ai';

export async function ingestText(text: string, source?: string) {
    console.log(`Extracting facts from ${source || 'text'}...`);
    const facts = await extractFacts(text);

    console.log(`Extracted ${facts.length} facts. Generating embeddings and saving...`);

    const savedFacts = [];
    for (const fact of facts) {
        const embedding = await getEmbedding(fact);
        const saved = await prisma.fact.create({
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

export async function ingestFile(filePath: string) {
    if (!fs.existsSync(filePath)) {
        console.error(`File not found: ${filePath}`);
        return;
    }

    const stats = fs.statSync(filePath);

    if (stats.isDirectory()) {
        const files = fs.readdirSync(filePath);
        for (const file of files) {
            await ingestFile(path.join(filePath, file));
        }
    } else if (stats.isFile()) {
        const ext = path.extname(filePath).toLowerCase();
        if (ext === '.txt' || ext === '.md') {
            console.log(`Ingesting file: ${filePath}`);
            const content = fs.readFileSync(filePath, 'utf-8');
            await ingestText(content, filePath);
        }
    }
}

export async function ingestUrl(url: string) {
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
    } catch (error) {
        console.error(`Failed to ingest URL ${url}:`, error);
    }
}

// Allow running from command line
if (require.main === module) {
    const input = process.argv.slice(2).join(' ');
    if (!input) {
        console.error('Please provide text, a file path, or a URL to ingest.');
    } else {
        if (input.startsWith('http')) {
            ingestUrl(input).then(() => process.exit(0));
        } else if (fs.existsSync(input)) {
            ingestFile(input).then(() => process.exit(0));
        } else {
            ingestText(input, 'CLI').then(() => process.exit(0));
        }
    }
}
