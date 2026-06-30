function extractJson(text) {
  let start = text.indexOf('{');
  if (start === -1) return null;

  let count = 0;

  for (let i = start; i < text.length; i++) {
    if (text[i] === '{') count++;
    if (text[i] === '}') count--;

    if (count === 0) {
      return text.slice(start, i + 1);
    }
  }

  return null;
}

function parseGeneratedJsonString(generatedText) {
  try {
    const jsonString = extractJson(generatedText);

    if (!jsonString) {
      throw new Error('No se pudo extraer JSON');
    }

    return JSON.parse(jsonString);
  } catch (error) {
    console.error('Error al parsear el JSON LLM:', error);
    console.log('Texto recibido:', generatedText);
    return null;
  }
}

module.exports = {
  parseGeneratedJsonString
};
