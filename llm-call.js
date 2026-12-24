const axios = require('axios');
const { performance } = require('node:perf_hooks');
// const { fechaMadrid, planTemporalDirecto, validarPlan, filtrarAvisos } = require('./utils');
const { ErrorAvisos, fechaMadrid, planTemporalDirecto, leerCsv, filtrarPeriodo,
    claveTitulo, buscarPorTitulo, construirValue, ordenarPorRelevancia } = require('./utils');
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

    if (!token) throw new ErrorAvisos('Falta configurar LITELLM_TOKEN', 'Configuración de avisos incompleta');
    if (!url) throw new ErrorAvisos('Falta configurar URL_LITELLM', 'Configuración de avisos incompleta');
    if (!model) throw new ErrorAvisos('Falta configurar LLM_MODEL', 'Configuración de avisos incompleta');

    // El ID largo y los valores originales se mantienen en el servidor.
    // Solo se acorta la medianoche exacta en la copia enviada al modelo.
    const filas = avisos.map(({ titulo, marca, lastmod }, i) =>
        [i + 1, titulo, marca, lastmod.replace(/ 00:00:00$/, '')]);
    let respuesta;
    try {
        respuesta = await axios.post(url, {
            model,
            temperature: 0,
            response_format: { type: 'json_object' },
            messages: [
                { role: 'system', content: `${PROMPT}\nHoy en Madrid: ${hoy}` },
                // { role: 'user', content: JSON.stringify({ consulta: texto }) }
                // { role: 'user', content: JSON.stringify({ consulta: texto, avisos }) }
                { role: 'user', content: JSON.stringify({ consulta: texto, avisos: filas }) }
            ]
        }, {
            headers: { Authorization: `Bearer ${token}` }
        });
    } catch (error) {
        const estado = error.response?.status;
        throw new ErrorAvisos(
            estado ? `LiteLLM devolvió HTTP ${estado}` : 'Error de conexión con LiteLLM',
            estado ? `Error al consultar avisos (HTTP ${estado})` : 'Error de conexión al consultar avisos'
        );
    }

    const contenido = respuesta.data?.choices?.[0]?.message?.content;
    if (typeof contenido !== 'string' || !contenido.trim()) throw new ErrorAvisos('LiteLLM devolvió una respuesta vacía');
    try {
        return JSON.parse(contenido);
    } catch {
        throw new ErrorAvisos('LiteLLM no devolvió JSON válido');
    }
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

// Versión de scoring que enviaba todos los avisos con sus identificadores.
// async function LLMCall({ text, question }) {
//     const hoy = fechaMadrid();
//     const filas = leerCsv(question)
//         .filter(fila => fila.id_contenido.trim() && fila.titulo.trim())
//         .map(({ id_contenido, titulo, lastmod, marca }) => ({ id_contenido, titulo, lastmod, marca }));
//     const periodo = planTemporalDirecto(text);
//     let ordenados;
//     if (periodo) {
//         ordenados = filtrarPeriodo(filas, periodo, hoy);
//     } else {
//         const consulta = claveTitulo(text);
//         // Antes solo se reconocía el título completo.
//         // const exactos = filas.filter(fila => consulta && claveTitulo(fila.titulo) === consulta);
//         // Una frase literal también puede ser el inicio o parte del título de varios avisos.
//         const frase = consulta.split(' ').length >= 2 && !planTemporalDirecto(consulta) && !/^\d{1,2} (?:de )?[a-z]+(?: (?:de )?\d{4})?$/.test(consulta);
//         const exactos = [];
//         const parciales = [];
//         for (const fila of filas) {
//             const titulo = claveTitulo(fila.titulo);
//             if (consulta && titulo === consulta) exactos.push(fila);
//             else if (frase && (' ' + titulo + ' ').includes(' ' + consulta + ' ')) parciales.push(fila);
//         }
//         if (exactos.length || parciales.length || !filas.length || !consulta) {
//             const porFecha = (a, b) => b.lastmod.localeCompare(a.lastmod)
//                 || a.id_contenido.localeCompare(b.id_contenido);
//             ordenados = [...exactos.sort(porFecha), ...parciales.sort(porFecha)];
//         } else {
//             const resultado = await callLiteLLM(text, hoy, filas);
//             ordenados = ordenarPorRelevancia(resultado, filas);
//         }
//     }
//     return { generatedText: JSON.stringify({ value: construirValue(ordenados) }) };
// }

async function LLMCall({ text, question, contextId }) {
    const inicio = performance.now();
    const hoy = fechaMadrid();
    const filas = leerCsv(question)
        .filter(fila => fila.id_contenido.trim() && fila.titulo.trim())
        .map(({ id_contenido, titulo, lastmod, marca }) => ({ id_contenido, titulo, lastmod, marca }));
    const periodo = planTemporalDirecto(text);
    let ordenados;
    if (periodo) {
        ordenados = filtrarPeriodo(filas, periodo, hoy);
    } else {
        const { locales, candidatos } = buscarPorTitulo(claveTitulo(text), filas);
        if (locales) {
            ordenados = locales;
        } else {
            const resultado = await callLiteLLM(text, hoy, candidatos);
            ordenados = ordenarPorRelevancia(resultado, candidatos);
        }
    }
    const value = construirValue(ordenados);
    console.info('[Avisos]', JSON.stringify({
        contextId,
        resultados: value.length,
        duracionMs: Math.round(performance.now() - inicio)
    }));
    return { generatedText: JSON.stringify({ value }) };
}

module.exports = { LLMCall, callLiteLLM };
