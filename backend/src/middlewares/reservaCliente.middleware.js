import jwt from 'jsonwebtoken';

const ACCESS_LINK_PURPOSE = 'reservas-access-link';
const SESSION_PURPOSE = 'reservas-client-session';
const ACCESS_LINK_TTL = '15m';
const SESSION_TTL = '30m';
const REQUEST_WINDOW_MS = 60_000;
const accessRequestsByIp = new Map();

const obtenerSecreto = () => {
  if (!process.env.JWT_SECRET_KEY) {
    throw new Error('JWT_SECRET_KEY no está configurado');
  }
  return process.env.JWT_SECRET_KEY;
};

const emailValido = email => typeof email === 'string'
  && email.length <= 254
  && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

const errorToken = () => Object.assign(new Error('Enlace de acceso inválido o vencido'), { status: 401 });

export const crearTokenAccesoReservas = email => jwt.sign(
  { email, purpose: ACCESS_LINK_PURPOSE },
  obtenerSecreto(),
  { expiresIn: ACCESS_LINK_TTL }
);

export const canjearTokenAccesoReservas = token => {
  const secret = obtenerSecreto();
  let payload;
  try {
    payload = jwt.verify(token, secret);
  } catch {
    throw errorToken();
  }
  if (payload.purpose !== ACCESS_LINK_PURPOSE || !emailValido(payload.email)) {
    throw errorToken();
  }
  return jwt.sign(
    { email: payload.email.toLowerCase(), purpose: SESSION_PURPOSE },
    secret,
    { expiresIn: SESSION_TTL }
  );
};

export const verificarSesionReservasCliente = (req, res, next) => {
  const authorization = req.headers.authorization || '';
  const token = authorization.startsWith('Bearer ') ? authorization.slice(7) : '';
  if (!token) {
    return res.status(401).json({ success: false, mensaje: 'Se requiere verificar el email para consultar las reservas.' });
  }

  const secret = obtenerSecreto();
  try {
    const payload = jwt.verify(token, secret);
    if (payload.purpose !== SESSION_PURPOSE || !emailValido(payload.email)) {
      return res.status(403).json({ success: false, mensaje: 'Acceso de cliente no válido.' });
    }
    req.reservaCliente = { email: payload.email.toLowerCase() };
    return next();
  } catch {
    return res.status(401).json({ success: false, mensaje: 'El acceso venció. Solicitá un nuevo enlace.' });
  }
};

export const limitarSolicitudesAccesoReservas = (req, res, next) => {
  const now = Date.now();
  for (const [ip, requestedAt] of accessRequestsByIp) {
    const activeRequests = requestedAt.filter(timestamp => now - timestamp < REQUEST_WINDOW_MS);
    if (activeRequests.length) accessRequestsByIp.set(ip, activeRequests);
    else accessRequestsByIp.delete(ip);
  }

  const ip = req.ip || req.socket?.remoteAddress || 'unknown';
  const activeRequests = accessRequestsByIp.get(ip) || [];
  if (activeRequests.length >= 3) {
    return res.status(429).json({ success: false, mensaje: 'Esperá un minuto antes de solicitar otro enlace.' });
  }

  if (accessRequestsByIp.size >= 10_000 && !accessRequestsByIp.has(ip)) {
    accessRequestsByIp.delete(accessRequestsByIp.keys().next().value);
  }
  accessRequestsByIp.set(ip, [...activeRequests, now]);
  return next();
};
