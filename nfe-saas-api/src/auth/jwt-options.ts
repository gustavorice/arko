import type { JwtSignOptions } from '@nestjs/jwt';

export const jwtExpiresIn = () =>
  (process.env.JWT_EXPIRES_IN || '8h') as JwtSignOptions['expiresIn'];
