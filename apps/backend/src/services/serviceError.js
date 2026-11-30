const { httpError } = require('../middlewares/errorHandler');

const PUBLIC_MESSAGES = {
  400: 'La solicitud no es válida.',
  401: 'No se pudo autenticar la solicitud.',
  403: 'No tienes permiso para realizar esta operación.',
  404: 'No se encontró el recurso solicitado.',
  409: 'No se pudo completar la operación en el estado actual.',
};

const GENERIC_SERVER_MESSAGE = 'Ocurrió un error del servidor. Intenta más tarde.';

function createServiceError(internalMessage, statusCode = 500, code = 'SERVICE_ERROR') {
  const validStatusCode = Number.isInteger(statusCode) && statusCode >= 400 && statusCode <= 599
    ? statusCode
    : 500;
  const publicMessage = validStatusCode >= 500
    ? GENERIC_SERVER_MESSAGE
    : PUBLIC_MESSAGES[validStatusCode] || 'No se pudo procesar la solicitud.';
  const error = httpError(validStatusCode, publicMessage);
  error.code = code;
  error.internalMessage = internalMessage;
  return error;
}

module.exports = { createServiceError };
