import { redactSensitive } from './unexpected-error.filter';

describe('redactSensitive', () => {
  it('redacta contraseñas y tokens de un body de login/reset', () => {
    expect(
      redactSensitive({
        email: 'alumno@unq.edu.ar',
        password: 'Secreta123',
        token: 'abc',
      }),
    ).toEqual({
      email: 'alumno@unq.edu.ar',
      password: '[redactado]',
      token: '[redactado]',
    });
  });

  it('redacta claves sensibles sin importar mayúsculas ni anidamiento', () => {
    expect(
      redactSensitive({
        currentPassword: 'a',
        newPassword: 'b',
        nested: { inviteToken: 'c', items: [{ apiKey: 'd', name: 'ok' }] },
      }),
    ).toEqual({
      currentPassword: '[redactado]',
      newPassword: '[redactado]',
      nested: {
        inviteToken: '[redactado]',
        items: [{ apiKey: '[redactado]', name: 'ok' }],
      },
    });
  });

  it('deja intactos los valores que no son objetos', () => {
    expect(redactSensitive('texto')).toBe('texto');
    expect(redactSensitive(42)).toBe(42);
    expect(redactSensitive(null)).toBeNull();
  });
});
