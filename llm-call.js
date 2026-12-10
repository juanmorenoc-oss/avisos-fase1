const axios = require('axios');
const { readFileSync } = require('node:fs');
const path = require('node:path');

const prompt = readFileSync(path.join(__dirname, 'prompts', 'ava-avisos.txt'), 'utf8').trim();

// Flujo anterior de llm-repository, pendiente de borrar.
// const { getIdToken } = require('./googleToken');
//
// async function LLMCall(payloadLLM) {
//     const url = process.env.API_LLM_URL ?? '';
//     const basicString = `${process.env.BASIC_CREDENTIAL_USERNAME}:${process.env.BASIC_CREDENTIAL_PASSWORD}`;
//
//     try {
//         const idToken = await getIdToken(url);
//         const response = await axios.post(url, payloadLLM, {
//             headers: {
//                 'Content-Type': 'application/json',
//                 Authorization: `Bearer ${idToken}`,
//                 old_basic_auth: `Basic ${Buffer.from(basicString).toString('base64')}`, // A usar a partir de martes 05/05
//             },
//             validateStatus: () => true,
//         });
//
//         if (response.status !== 200) {
//             throw new Error(`LLM API error ${response.status}: ${JSON.stringify(response.data)}`);
//         }
//
//         //TODO: BORRAR
//         console.log('STATUS:', response.status);
//         console.log('DATA:', response.data);
//
//         return response.data;
//     } catch (err) {
//         console.error('ERROR REAL:', {
//             message: err.message,
//             status: err.response?.status,
//             data: err.response?.data,
//             headers: err.response?.headers,
//         });
//         // console.error('Error en LLMCall:', error.response ? error.response.data : error.message);
//         throw new Error('Error al llamar a la API LLM');
//     }
// }

async function LLMCall({ text, question }) {
    const token = process.env.LITELLM_TOKEN;
    if (!token) throw new Error('Falta configurar LITELLM_TOKEN');

    let response;
    try {
        response = await axios.post('https://ai-gw.cloud.masorange.es/v1/chat/completions', {
            model: 'gemini-3.5-flash-lite',
            temperature: 0,
            top_p: 0.95,
            max_tokens: 65536,
            response_format: { type: 'json_object' },
            messages: [
                { role: 'system', content: prompt },
                { role: 'user', content: JSON.stringify({ consulta: text, avisos_csv: question }) }
            ]
        }, {
            headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }
        });
    } catch (error) {
        const status = error.response?.status;
        throw new Error(status ? `LiteLLM devolvió HTTP ${status}` : 'Error de conexión con LiteLLM');
    }

    const generatedText = response.data?.choices?.[0]?.message?.content;
    if (typeof generatedText !== 'string' || !generatedText.trim()) {
        throw new Error('LiteLLM devolvió una respuesta sin contenido');
    }
    const value = JSON.parse(generatedText);
    if (!value || Array.isArray(value) || typeof value !== 'object') {
        throw new Error('LiteLLM debe devolver un objeto JSON para AVA_AVISOS');
    }
    return { generatedText };
}

module.exports = { LLMCall };