const express = require('express');
const bodyParser = require('body-parser');
const dotenv = require('dotenv');
const os = require('os');
const multer = require('multer');
const { errorResponse } = require('./responseHelper');

// Cargar variables de entorno
dotenv.config();

const app = express();

// Solo para endpoints JSON normales
app.use(bodyParser.json());

// Cargar acciones
const { orquestadorPetition } = require('./actions/orquestadorPetition');
const { indexadorPetition } = require('./actions/indexadorPetition');
const { getOrquestadorResult } = require('./actions/getOrquestadorResult');

const actions = {
  'orquestador-petition': orquestadorPetition,
  'indexador-petition': indexadorPetition,
  'get-orquestador-result': getOrquestadorResult,
};

// Multer solo para archivos (5 MB máx.)
const upload = multer({
  dest: os.tmpdir(),
  limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB
});

// Endpoint principal
app.post('/router-gcp', async (req, res) => {
  const contentType = req.headers['content-type'] || '';
  const isMultipart = contentType.includes('multipart/form-data');

  if (isMultipart) {
    // Solo aceptamos archivos para indexador-petition
    upload.single('file')(req, res, async (err) => {
      const action = req.body.action;

      if (err) {
        return res.status(400).json(errorResponse(null, 'Error procesando archivo.', 400, err));
      }

      if (action !== 'indexador-petition') {
        return res.status(400).json(errorResponse(null, `'${action}' no permite archivos.`, 400));
      }

      try {
        await actions[action](req, res);
      } catch (err) {
        console.error('Error en acción:', err);
        return res.status(500).json(errorResponse(null, 'Error interno.', 500, {
          detalles: err.message || err
        }));
      }
    });
  } else {
    // Peticiones normales en JSON
    const action = req.body.action;

    if (!action || !actions[action]) {
      return res.status(400).json(errorResponse(null, `action '${action}' no reconocida o no especificada.`, 400));
    }

    try {
      await actions[action](req, res);
    } catch (err) {
      console.error('Error general:', err);
      return res.status(500).json(errorResponse(null, 'Error interno.', 500, {
        detalles: err.message || err
      }));
    }
  }
});

// Puerto configurable
const PORT = process.env.PORT || 8080;
app.listen(PORT, () => {
  console.log(`🚀 App corriendo en http://localhost:${PORT}`);
});
