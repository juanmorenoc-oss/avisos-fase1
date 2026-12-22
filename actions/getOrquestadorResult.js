const { Firestore } = require('@google-cloud/firestore');
const { successResponse, errorResponse, validateParam } = require('../responseHelper');

// const firestore = new Firestore();
const firestore = new Firestore({ databaseId: 'ava-avisos' });

async function getOrquestadorResult(req, res) {
  try {
    const { id_avisos_gcp } = req.body;
    validateParam(id_avisos_gcp, 'id_avisos_gcp');

    const doc = await firestore.collection('ava_avisos_db').doc(id_avisos_gcp).get();

    if (!doc.exists) {
      return res.status(404).json(errorResponse(id_avisos_gcp, "ID no encontrado", 404));
    }

    const data = doc.data();

    if (data.error) {
      return res.status(500).json(errorResponse(id_avisos_gcp, "Error durante procesamiento previo", 500, {
        detalles: data.error
      }));
    }

    return res.status(200).json(successResponse(data.contextId, data.parsed_response, "OK", 200, data.orquestador_data));

  } catch (err) {
    console.error('Error al recuperar datos de Firestore:', err);
    return res.status(500).json(errorResponse(null, "Error interno", 500, {
      detalles: err.message
    }));
  }
}

module.exports = { getOrquestadorResult };

