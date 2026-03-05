const express = require('express');
const bodyParser = require('body-parser');
const dotenv = require('dotenv');
const { errorResponse } = require('./responseHelper');
const multer = require('multer');
const os = require('os');

// Cargar variables de entorno
dotenv.config();

const app = express();
app.use(bodyParser.json());

// Acciones disponibles
const { orquestadorPetition } = require('./actions/orquestadorPetition');
const { indexadorPetition } = require('./actions/indexadorPetition');
const { getOrquestadorResult } = require('./actions/getOrquestadorResult');

const actions = {
  'orquestador-petition': orquestadorPetition,
  'indexador-petition': indexadorPetition,
  'get-orquestador-result': getOrquestadorResult,
};


// Endpoint principal
app.post('/router-gcp', async (req, res) => {
  const { action } = req.body;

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
});

// Puerto configurable
const PORT = process.env.PORT || 8080;
app.listen(PORT, () => {
  console.log(`🚀 App corriendo en http://localhost:${PORT}`);
});