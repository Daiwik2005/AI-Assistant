import ollama from 'ollama';
import dotenv from 'dotenv';

dotenv.config();

const model = process.env.OLLAMA_MODEL || 'llama3.2:latest';
const embedModel = process.env.OLLAMA_EMBED_MODEL || 'nomic-embed-text';

export interface ChatMessage {
    role: 'user' | 'assistant' | 'system';
    content: string;
}

export async function chat(prompt: string, context?: string, history: ChatMessage[] = []) {
    const messages: ChatMessage[] = [...history];

    if (context) {
        messages.push({
            role: 'system',
            content: `Context of relevant facts:\n${context}`
        });
    }

    messages.push({ role: 'user', content: prompt });

    const response = await ollama.chat({
        model: model,
        messages: messages,
    });

    return response.message.content;
}

export async function extractFacts(text: string) {
    const prompt = `Extract key facts, decisions, and deadlines from the following text as a list of independent statements.
  Only return the facts, one per line. Do not include any other text or formatting.
  
  Text:
  ${text}`;

    const response = await ollama.chat({
        model: model,
        messages: [{ role: 'user', content: prompt }],
    });

    return response.message.content.split('\n').filter(line => line.trim().length > 0);
}

export async function getEmbedding(text: string) {
    const response = await ollama.embed({
        model: embedModel,
        input: text,
    });
    return response.embeddings[0]; // Returns number[]
}

export function cosineSimilarity(vecA: number[], vecB: number[]) {
    const dotProduct = vecA.reduce((sum, a, i) => sum + a * vecB[i]!, 0);
    const magnitudeA = Math.sqrt(vecA.reduce((sum, a) => sum + a * a, 0));
    const magnitudeB = Math.sqrt(vecB.reduce((sum, b) => sum + b * b, 0));
    return dotProduct / (magnitudeA * magnitudeB);
}
