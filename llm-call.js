const axios = require('axios');
// const { fechaMadrid, planTemporalDirecto, validarPlan, filtrarAvisos } = require('./utils');
const { fechaMadrid, planTemporalDirecto, leerCsv, filtrarPeriodo,
    claveTitulo, construirValue, ordenarPorRelevancia } = require('./utils');
const PROMPT = require('./prompts/ava-avisos');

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

async function callLiteLLM(texto, hoy, avisos) {
    const token = process.env.LITELLM_TOKEN;
    const url = process.env.URL_LITELLM;
    const model = process.env.LLM_MODEL;

    if (!token) throw new Error("Falta configurar LITELLM_TOKEN");
    if (!url) throw new Error("Falta configurar URL_LITELLM");
    if (!model) throw new Error("Falta configurar LLM_MODEL");

    let respuesta;
    try {
        respuesta = await axios.post(url, {
            model: model,
            temperature: 0,
            response_format: { type: 'json_object' },
            messages: [
                { role: 'system', content: `${PROMPT}\nFecha de referencia en Madrid: ${hoy}` },
                // { role: 'user', content: JSON.stringify({ consulta: texto }) }
                { role: 'user', content: JSON.stringify({ consulta: texto, avisos }) }
            ]
        }, {
            headers: { Authorization: `Bearer ${token}` }
        });
    } catch (error) {
        const estado = error.response?.status;
        throw new Error(estado ? `LiteLLM devolvió HTTP ${estado}` : 'Error de conexión con LiteLLM');
    }

    const contenido = respuesta.data?.choices?.[0]?.message?.content;
    if (!contenido?.trim()) throw new Error('LiteLLM devolvió una respuesta vacía');
    return JSON.parse(contenido);
}

// Flujo anterior basado en el plan de LiteLLM.
// async function LLMCall({ text, question }) {
//     const hoy = fechaMadrid();
//     const plan = planTemporalDirecto(text) ?? await callLiteLLM(text, hoy);
//     validarPlan(plan);
//
//     const avisos = filtrarAvisos(question, plan, hoy);
//     return { generatedText: JSON.stringify({ value: avisos }) };
// }

async function LLMCall({ text, question }) {
    const hoy = fechaMadrid();
    const filas = leerCsv(question)
        .filter(fila => fila.id_contenido.trim() && fila.titulo.trim())
        .map(({ id_contenido, titulo, lastmod, marca }) => ({ id_contenido, titulo, lastmod, marca }));
    const periodo = planTemporalDirecto(text);
    let ordenados;
    if (periodo) {
        ordenados = filtrarPeriodo(filas, periodo, hoy);
    } else {
        const consulta = claveTitulo(text);
        // Antes solo se reconocía el título completo.
        // const exactos = filas.filter(fila => consulta && claveTitulo(fila.titulo) === consulta);
        // Una frase literal también puede ser el inicio o parte del título de varios avisos.
        const frase = consulta.split(' ').length >= 2 && !planTemporalDirecto(consulta) && !/^\d{1,2} (?:de )?[a-z]+(?: (?:de )?\d{4})?$/.test(consulta);
        const exactos = [];
        const parciales = [];
        for (const fila of filas) {
            const titulo = claveTitulo(fila.titulo);
            if (consulta && titulo === consulta) exactos.push(fila);
            else if (frase && (' ' + titulo + ' ').includes(' ' + consulta + ' ')) parciales.push(fila);
        }
        if (exactos.length || parciales.length || !filas.length || !consulta) {
            const porFecha = (a, b) => b.lastmod.localeCompare(a.lastmod)
                || a.id_contenido.localeCompare(b.id_contenido);
            ordenados = [...exactos.sort(porFecha), ...parciales.sort(porFecha)];
        } else {
            const resultado = await callLiteLLM(text, hoy, filas);
            ordenados = ordenarPorRelevancia(resultado, filas);
        }
    }
    return { generatedText: JSON.stringify({ value: construirValue(ordenados) }) };
}

module.exports = { LLMCall, callLiteLLM };
