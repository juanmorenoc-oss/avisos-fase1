const { Firestore } = require('@google-cloud/firestore');
const firestore = new Firestore();

async function listDocs() {
  try {
    const snapshot = await firestore.collection('ava_avisos_db').get();

    if (snapshot.empty) {
      console.log('⚠️ No se encontraron documentos en ava_orquestador.');
      return;
    }

    console.log(`📄 Documentos encontrados: ${snapshot.size}`);
    snapshot.forEach(doc => {
      console.log('🧾 ID:', doc.id);
      console.log('📦 Datos:', doc.data());
      console.log('--------------------------');
    });

  } catch (err) {
    console.error('❌ Error leyendo documentos:', err.message);
  }
}

listDocs();
