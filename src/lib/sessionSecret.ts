import crypto from 'node:crypto';

export const SESSION_SIGNING_SECRET =
  process.env['SESSION_SECRET'] && process.env['SESSION_SECRET'].trim().length >= 16
    ? process.env['SESSION_SECRET'].trim()
    : crypto.randomBytes(32).toString('hex');
