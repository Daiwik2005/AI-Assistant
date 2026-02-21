"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.initGmailIntegration = exports.checkEmails = void 0;
const googleapis_1 = require("googleapis");
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const extractor_1 = require("../services/extractor");
const checkEmails = async () => {
    const credsPath = path_1.default.join(process.cwd(), 'credentials.json');
    if (!fs_1.default.existsSync(credsPath)) {
        console.warn('⚠️ Gmail Integration skipped. credentials.json file not found in root directory.');
        return;
    }
    try {
        const auth = new googleapis_1.google.auth.GoogleAuth({
            keyFile: credsPath,
            scopes: ['https://www.googleapis.com/auth/gmail.modify'],
        });
        const authClient = await auth.getClient();
        const gmail = googleapis_1.google.gmail({ version: 'v1', auth: authClient });
        // Fetch latest 5 unread messages
        const res = await gmail.users.messages.list({
            userId: 'me',
            q: 'is:unread',
            maxResults: 5,
        });
        const messages = res.data.messages;
        if (!messages || messages.length === 0) {
            return;
        }
        console.log(`📬 [Gmail] Found ${messages.length} unread new email(s).`);
        for (const msg of messages) {
            const messageDetails = await gmail.users.messages.get({
                userId: 'me',
                id: msg.id,
                format: 'full',
            });
            const emailData = messageDetails.data;
            const payload = emailData.payload;
            let bodyData = '';
            // Simple body extraction. Often emails have multipart text/html or plain text
            if (payload?.parts) {
                const textPart = payload.parts.find(part => part.mimeType === 'text/plain');
                if (textPart && textPart.body?.data) {
                    bodyData = Buffer.from(textPart.body.data, 'base64url').toString('utf-8');
                }
            }
            else if (payload?.body?.data) {
                bodyData = Buffer.from(payload.body.data, 'base64url').toString('utf-8');
            }
            if (bodyData) {
                // Pass directly to the extractor
                console.log(`📬 [Gmail] Extracting facts from incoming email (ID: ${msg.id}).`);
                await (0, extractor_1.extractAndSaveFacts)(bodyData);
                // Mark as read removing the UNREAD label so it doesn't process again
                await gmail.users.messages.modify({
                    userId: 'me',
                    id: msg.id,
                    requestBody: {
                        removeLabelIds: ['UNREAD'],
                    },
                });
            }
        }
    }
    catch (error) {
        console.error('❌ Failed to check Gmail inbox:', error);
    }
};
exports.checkEmails = checkEmails;
const initGmailIntegration = () => {
    (0, exports.checkEmails)();
    // Recursively check every 60 seconds
    setInterval(exports.checkEmails, 60000);
};
exports.initGmailIntegration = initGmailIntegration;
