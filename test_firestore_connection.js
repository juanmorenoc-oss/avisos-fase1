const { Firestore } = require('@google-cloud/firestore');
const firestore = new Firestore();

async function testWrite() {
  const testId = 'test_' + Date.now();

  try {
    await firestore.collection('ava_avisos_db').doc(testId).set({
      test: true,
      message: 'Hola desde la máquina local',
      timestamp: new Date()
    });

    console.log('✅ Documento guardado correctamente con ID:', testId);
  } catch (err) {
    console.error('❌ Error guardando en Firestore:', err.message);
  }
}

testWrite();
