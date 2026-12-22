const { Storage } = require('@google-cloud/storage');
const { Firestore } = require('@google-cloud/firestore');
const axios = require('axios');
const { v4: uuidv4 } = require('uuid');
const {
  successResponse,
  errorResponse,
  validateParam
} = require('../responseHelper');
const { parseGeneratedJsonString } = require('../utils');
const { LLMCall } = require('../llm-call');

const FILE_NAME_PRE = process.env.FILE_NAME_PRE;
const FILE_NAME_PRO = process.env.FILE_NAME_PRO;
const BUCKET_AVISOS_PRE = process.env.BUCKET_AVISOS_PRE;
const BUCKET_AVISOS_PRO = process.env.BUCKET_AVISOS_PRO;
const API_LLM_URL = process.env.API_LLM_URL;
const API_KEY = process.env.API_KEY;
const BASIC_CREDENTIAL_USERNAME = process.env.BASIC_CREDENTIAL_USERNAME;
const BASIC_CREDENTIAL_PASSWORD = process.env.BASIC_CREDENTIAL_PASSWORD;
const PETITIONER = process.env.PETITIONER;

const storage = new Storage();
// const firestore = new Firestore();
const firestore = new Firestore({ databaseId: 'ava-avisos' });

async function orquestadorPetition(req, res) {
  try {
    const keyFromRequest = req.headers['x-api-key'];
    if (!keyFromRequest || keyFromRequest !== API_KEY) {
      return res.status(403).json(errorResponse(null, "No autorizado. API Key inválida.", 403));
    }

    const envRaw = req.headers['x-env'] || 'PRO';
    const env = envRaw.toUpperCase();
    if (env !== 'PRO' && env !== 'PRE') {
      return res.status(400).json(errorResponse(null, `Entorno inválido: ${envRaw}`, 400));
    }

    const { payload } = req.body;

    if (!payload || typeof payload !== 'object') {
      return res.status(400).json(errorResponse(null, "Falta o formato inválido en 'payload'", 400));
    }

    const inputText = payload.input;
    validateParam(inputText, 'input');

    const bucketName = env === 'PRO' ? BUCKET_AVISOS_PRO : BUCKET_AVISOS_PRE;
    const fileName = env === 'PRO' ? FILE_NAME_PRO : FILE_NAME_PRE;

    const contextId = uuidv4();
    const id_avisos_gcp = uuidv4();

    // ✅ Respuesta inmediata
    res.status(202).json(successResponse(contextId, { id_avisos_gcp }, "Petición en proceso"));

    // 🧠 Background processing
    (async () => {
      try {
        const file = storage.bucket(bucketName).file(fileName);
        const [contents] = await file.download();
        const csvContent = contents.toString('utf-8');

        const payloadLLM = {
          action: "AVA_AVISOS",
          petitioner: PETITIONER,
          contextId,
          text: inputText,
          question: csvContent
        };

        const response = await LLMCall(payloadLLM);

        const rawGeneratedText = response.generatedText || response.generatedtext;
        const parsedResponse = parseGeneratedJsonString(rawGeneratedText);

        await firestore.collection('ava_avisos_db').doc(id_avisos_gcp).set({
          id_avisos_gcp,
          contextId,
          parsed_response: parsedResponse,
          orquestador_data: payload,
          timestamp: new Date()
        });

      } catch (error) {
        console.error('Error async en orquestador:', error);
        await firestore.collection('ava_avisos_db').doc(id_avisos_gcp).set({
          id_avisos_gcp,
          contextId,
          orquestador_data: payload,
          error: error.message,
          timestamp: new Date()
        });
      }
    })().catch(error => {
      // La petición ya recibió 202. También puede fallar la escritura del error.
      console.error('No se pudo guardar el error en Firestore', {
        id_avisos_gcp, code: error.code, message: error.message
      });
    });

  } catch (error) {
    console.error('Error sincrónico en orquestadorPetition:', error);
    return res.status(500).json(errorResponse(null, "Error interno en la función.", 500, {
      detalles: error.message
    }));
  }
}

module.exports = { orquestadorPetition };