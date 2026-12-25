import * as crypto from 'crypto';

/**
 * Token de un solo uso para los links de invitación y de reset. El `token` va
 * en el mail; en la base se guarda solo el `hash`, así que leer la tabla user
 * (un dump, un endpoint que filtre de más) no alcanza para usar un link.
 */
export function generateToken(): { token: string; hash: string } {
  const token = crypto.randomBytes(32).toString('hex');
  return { token, hash: hashToken(token) };
}

export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}
