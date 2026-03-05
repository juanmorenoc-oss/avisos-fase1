// responseHelper.js
function successResponse(contextid, data,message = "Success", code = 200,orquestador_data = null ) {
    return {
      error: false,
      code,
      message,
      contextid,
      data,
      orquestador_data
    };
  }
  
  function errorResponse(contextid,message,code = 500, data = null, orquestador_data = null ) {
    return {
      error: true,
      code,
      message,
      contextid,
      data,
      orquestador_data
    };
  }
  
  function validateParam(param, paramName) {
    if (param === undefined || param === null || param === '') {
      throw {
        statusCode: 400,
        message: `Falta el parámetro '${paramName}' en el body.`
      };
    }
  }
  
  module.exports = {
    successResponse,
    errorResponse,
    validateParam
  };
  