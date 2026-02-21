"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.initSlackIntegration = void 0;
const bolt_1 = require("@slack/bolt");
const extractor_1 = require("../services/extractor");
const dotenv_1 = __importDefault(require("dotenv"));
dotenv_1.default.config();
const allowedChannels = process.env.ALLOWED_SLACK_CHANNELS
    ? process.env.ALLOWED_SLACK_CHANNELS.split(',')
    : [];
const initSlackIntegration = async () => {
    if (!process.env.SLACK_BOT_TOKEN || !process.env.SLACK_APP_TOKEN) {
        console.warn('⚠️ Slack Integration skipped. SLACK_BOT_TOKEN or SLACK_APP_TOKEN is missing in .env.');
        return;
    }
    const app = new bolt_1.App({
        token: process.env.SLACK_BOT_TOKEN,
        appToken: process.env.SLACK_APP_TOKEN,
        socketMode: true,
    });
    // Listen for all messages in allowed channels
    app.message(async ({ message, say }) => {
        // ensure message has text and is in an allowed channel to reduce ingestion noise
        if (!message.text || message.bot_id)
            return;
        if (allowedChannels.length > 0 && !allowedChannels.includes(message.channel)) {
            // Ignore messages from non-whitelisted channels
            return;
        }
        console.log(`📡 [Slack] Captured new message in channel ${message.channel}. Pushing to Extractor...`);
        try {
            await (0, extractor_1.extractAndSaveFacts)(message.text);
        }
        catch (error) {
            console.error('Failed to extract facts from Slack message:', error);
        }
    });
    try {
        await app.start();
        console.log('⚡️ Slack integration is running in Socket Mode!');
    }
    catch (error) {
        console.error('❌ Failed to start Slack app:', error);
    }
};
exports.initSlackIntegration = initSlackIntegration;
