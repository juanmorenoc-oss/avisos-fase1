function parseGeneratedJsonString(generatedText) {
    try {
      const cleaned = generatedText
        .replace(/^```json\s*/i, '') 
        .replace(/```$/, '')         
        .trim();
  
      return JSON.parse(cleaned);
    } catch (error) {
      console.error('Error al parsear el JSON LLM:', error);
      return null;
    }
  }
  
  module.exports = {
    parseGeneratedJsonString
  };
  