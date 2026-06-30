const { GoogleAuth } = require('google-auth-library');

async function getIdToken(targetUrl) {
    const targetAudience = new URL(targetUrl).origin;

    const base64 = process.env.GOOGLE_SERVICE_ACCOUNT;
    if (!base64) {
        throw new Error("La variable de entorno GOOGLE_SERVICE_ACCOUNT no está definida.");
    }

    const json = Buffer.from(base64, 'base64').toString('utf-8');
    const credentials = JSON.parse(json);

    const auth = new GoogleAuth({
        credentials,
    });

    const client = await auth.getIdTokenClient(targetAudience);
    const headers = await client.getRequestHeaders(targetAudience);

    const authHeader = headers.get('Authorization') || headers.get('authorization');
    
    if (!authHeader) {
        throw new Error("No se pudo obtener el token de autenticación.");
    }

    return authHeader.replace(/^Bearer\s+/i, '');
}

module.exports = { getIdToken };