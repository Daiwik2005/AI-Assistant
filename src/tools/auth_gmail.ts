import { google } from 'googleapis';
import fs from 'fs';
import path from 'path';
import readline from 'readline';

const SCOPES = ['https://www.googleapis.com/auth/gmail.modify'];
const TOKEN_PATH = path.join(process.cwd(), 'token.json');
const CREDENTIALS_PATH = path.join(process.cwd(), 'credentials.json');

async function authorize() {
    if (!fs.existsSync(CREDENTIALS_PATH)) {
        console.error('Error: credentials.json not found in the root directory.');
        return;
    }

    const content = fs.readFileSync(CREDENTIALS_PATH, 'utf-8');
    const keys = JSON.parse(content);
    const key = keys.installed || keys.web;
    const oAuth2Client = new google.auth.OAuth2(
        key.client_id,
        key.client_secret,
        // Typically urn:ietf:wg:oauth:2.0:oob or http://localhost can be used for local testing
        key.redirect_uris ? key.redirect_uris[0] : 'http://localhost'
    );

    const authUrl = oAuth2Client.generateAuthUrl({
        access_type: 'offline',
        prompt: 'consent',
        scope: SCOPES,
    });

    console.log('Authorize this app by visiting this url:\\n', authUrl);

    const rl = readline.createInterface({
        input: process.stdin,
        output: process.stdout,
    });

    rl.question('Enter the code from that page here: ', async (code) => {
        rl.close();
        try {
            const { tokens } = await oAuth2Client.getToken(code);
            oAuth2Client.setCredentials(tokens);
            // Save the token to disk for later program executions
            fs.writeFileSync(TOKEN_PATH, JSON.stringify(tokens));
            console.log('Token stored to', TOKEN_PATH);
            console.log('✅ Gmail integration authorized successfully! You can now start the server.');
        } catch (error) {
            console.error('Error retrieving access token', error);
        }
    });
}

authorize();
