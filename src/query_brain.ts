import prisma from './db';
import { chat } from './ai';

/**
 * Connects the Prisma memory to the Ollama Brain.
 * Searches Fact and Memory tables for keywords and feeds context to llama3.
 */
export async function queryBrain(question: string) {
    console.log(`Querying brain for: "${question}"`);

    // 1. Keyword-based search across Fact table
    // Extract keywords (simple split for now)
    const keywords = question.toLowerCase()
        .replace(/[?.,!]/g, '')
        .split(' ')
        .filter(w => w.length > 3);

    const factMatches = await prisma.fact.findMany({
        where: {
            OR: keywords.map(kw => ({
                content: { contains: kw }
            }))
        }
    });

    // 2. Format context
    const factsList = factMatches.map(f => `* ${f.content}`).join('\n');
    const displayFacts = factsList ? factsList : 'No matching facts found.';

    console.log(`Found ${factMatches.length} facts for context.`);

    // 3. Craft strict context-aware prompt & feed to Ollama
    const promptWithContext = `Context from your memory:\n${displayFacts}\n\nNow answer the user: ${question}`;

    // Pass undefined for context history since we are embedding it natively in the user prompt as requested
    const response = await chat(promptWithContext);

    return response;
}

// CLI execution for testing
if (require.main === module) {
    const q = process.argv.slice(2).join(' ') || 'What do you know?';
    queryBrain(q).then(ans => {
        console.log(`\nAI Answer:\n${ans}`);
        process.exit(0);
    });
}
