import { App } from '@slack/bolt';
import { extractAndSaveFacts } from '../services/extractor';
import dotenv from 'dotenv';

dotenv.config();

const allowedChannels = process.env.ALLOWED_SLACK_CHANNELS
    ? process.env.ALLOWED_SLACK_CHANNELS.split(',')
    : [];

export const initSlackIntegration = async () => {
    if (!process.env.SLACK_BOT_TOKEN || !process.env.SLACK_APP_TOKEN) {
        console.warn('⚠️ Slack Integration skipped. SLACK_BOT_TOKEN or SLACK_APP_TOKEN is missing in .env.');
        return;
    }

    const app = new App({
        token: process.env.SLACK_BOT_TOKEN,
        appToken: process.env.SLACK_APP_TOKEN,
        socketMode: true,
    });

    // Listen for all messages in allowed channels
    app.message(async ({ message, say }: any) => {
        // ensure message has text and is in an allowed channel to reduce ingestion noise
        if (!message.text || message.bot_id) return;

        if (allowedChannels.length > 0 && !allowedChannels.includes(message.channel)) {
            // Ignore messages from non-whitelisted channels
            return;
        }

        console.log(`📡 [Slack] Captured new message in channel ${message.channel}. Pushing to Extractor...`);

        try {
            await extractAndSaveFacts(message.text);
        } catch (error) {
            console.error('Failed to extract facts from Slack message:', error);
        }
    });

    try {
        await app.start();
        console.log('⚡️ Slack integration is running in Socket Mode!');
    } catch (error) {
        console.error('❌ Failed to start Slack app:', error);
    }
};
