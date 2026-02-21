import { google } from 'googleapis';
import fs from 'fs';
import path from 'path';
import { extractAndSaveFacts } from '../services/extractor';

const TOKEN_PATH = path.join(process.cwd(), 'token.json');
const CREDENTIALS_PATH = path.join(process.cwd(), 'credentials.json');

async function getGmailClient() {
    if (!fs.existsSync(CREDENTIALS_PATH)) {
        console.warn('⚠️ Gmail Integration skipped. credentials.json file not found.');
        return null;
    }

    if (!fs.existsSync(TOKEN_PATH)) {
        console.warn('⚠️ Gmail token.json not found. Please run `npx tsx src/tools/auth_gmail.ts` to authorize.');
        return null;
    }

    try {
        const content = fs.readFileSync(CREDENTIALS_PATH, 'utf-8');
        const keys = JSON.parse(content);
        const key = keys.installed || keys.web;
        const oAuth2Client = new google.auth.OAuth2(
            key.client_id,
            key.client_secret,
            key.redirect_uris ? key.redirect_uris[0] : 'http://localhost'
        );

        const tokenContent = fs.readFileSync(TOKEN_PATH, 'utf-8');
        oAuth2Client.setCredentials(JSON.parse(tokenContent));

        return google.gmail({ version: 'v1', auth: oAuth2Client as any });
    } catch (error) {
        console.error('❌ Error initializing Gmail client:', error);
        return null;
    }
}

export const checkEmails = async () => {
    const gmail = await getGmailClient();
    if (!gmail) return;

    try {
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
                id: msg.id!,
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
            } else if (payload?.body?.data) {
                bodyData = Buffer.from(payload.body.data, 'base64url').toString('utf-8');
            }

            if (bodyData) {
                // Pass directly to the extractor
                console.log(`📬 [Gmail] Extracting facts from incoming email (ID: ${msg.id}).`);
                await extractAndSaveFacts(bodyData);

                // Mark as read removing the UNREAD label so it doesn't process again
                await gmail.users.messages.modify({
                    userId: 'me',
                    id: msg.id!,
                    requestBody: {
                        removeLabelIds: ['UNREAD'],
                    },
                });
            }
        }
    } catch (error) {
        console.error('❌ Failed to check Gmail inbox:', error);
    }
};

export const initGmailIntegration = () => {
    checkEmails();

    // Recursively check every 60 seconds
    setInterval(checkEmails, 60000);
};
