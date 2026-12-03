const { createHash, timingSafeEqual } = require('node:crypto');
const { readCookie } = require('./staff-session');
const token = req => createHash('sha256').update(`staff-form:${readCookie(req, 'srca_session')}`).digest('hex');
function valid(req) {
  const value = req.body?.formToken;
  return typeof value === 'string' && /^[a-f0-9]{64}$/.test(value)
    && timingSafeEqual(Buffer.from(value), Buffer.from(token(req)));
}
module.exports = { token, valid };
