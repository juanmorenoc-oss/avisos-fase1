const axios = require('axios');
const { getIdToken } = require('./googleToken');

async function LLMCall(payloadLLM) {
    const url = process.env.API_LLM_URL ?? '';
    const basicString = `${process.env.BASIC_CREDENTIAL_USERNAME}:${process.env.BASIC_CREDENTIAL_PASSWORD}`;

    try {
        const idToken = await getIdToken(url);
        const response = await axios.post(url, payloadLLM, {
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${idToken}`,
                old_basic_auth: `Basic ${Buffer.from(basicString).toString('base64')}`, // A usar a partir de martes 05/05
            },
            validateStatus: () => true,
        });

        if (response.status !== 200) {
            throw new Error(`LLM API error ${response.status}: ${JSON.stringify(response.data)}`);
        }

        //TODO: BORRAR
        console.log('STATUS:', response.status);
        console.log('DATA:', response.data);

        return response.data;
    } catch (err) {
        console.error('ERROR REAL:', {
            message: err.message,
            status: err.response?.status,
            data: err.response?.data,
            headers: err.response?.headers,
        });
        // console.error('Error en LLMCall:', error.response ? error.response.data : error.message);
        throw new Error('Error al llamar a la API LLM');
    }
}

module.exports = {
    LLMCall
};