// actions/indexadorPetition.js
const { Storage } = require('@google-cloud/storage');
const fs = require('fs');
const { successResponse, errorResponse } = require('../responseHelper');

const storage = new Storage();

async function indexadorPetition(req, res) {
  const env = req.headers['x-env'];
  const file = req.file;

  if (!file) {
    return res.status(400).json(errorResponse(null, 'No se ha recibido ningún archivo.', 400));
  }

  if (!env || !['pre', 'pro'].includes(env)) {
    return res.status(400).json(errorResponse(null, "Cabecera 'x-env' debe ser 'pre' o 'pro'.", 400));
  }

  const bucketName = env === 'pre'
    ? process.env.BUCKET_AVISOS_PRE
    : process.env.BUCKET_AVISOS_PRO;

  const fileName = file.originalname;

  try {
    await storage.bucket(bucketName).upload(file.path, {
      destination: fileName,
      contentType: 'text/csv',
    });

    fs.unlinkSync(file.path);

    return res.status(200).json(successResponse(null, {
      bucket: bucketName,
      file: fileName
    }, `Archivo CSV subido correctamente al entorno '${env}'.`));
  } catch (uploadErr) {
    console.error('Error subiendo a GCS:', uploadErr);
    return res.status(500).json(errorResponse(null, 'Error subiendo a Google Cloud Storage.', 500, uploadErr));
  }
}

module.exports = {
  indexadorPetition,
};
