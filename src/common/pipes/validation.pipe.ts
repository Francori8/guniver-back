import { ValidationPipe } from '@nestjs/common';

// whitelist descarta los campos sin decorador de class-validator: los services
// hacen assign(entity, dto), así que sin esto un body podía setear campos
// internos (ej. studentProfile de un Term, o isActive/inviteToken de un User).
// Compartido con los tests e2e para que validen exactamente esta config.
export function createValidationPipe(): ValidationPipe {
  return new ValidationPipe({
    transform: true,
    whitelist: true,
  });
}
