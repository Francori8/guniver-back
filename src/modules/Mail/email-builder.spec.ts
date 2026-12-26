import { EmailBuilder, escapeHtml } from './email-builder';

describe('escapeHtml', () => {
  it('neutraliza etiquetas y comillas', () => {
    expect(escapeHtml('<a href="https://evil.test">Ver solicitudes</a>')).toBe(
      '&lt;a href=&quot;https://evil.test&quot;&gt;Ver solicitudes&lt;/a&gt;',
    );
    expect(escapeHtml("O'Brien & Cía")).toBe('O&#39;Brien &amp; Cía');
  });

  it('convierte null y undefined en string vacío', () => {
    expect(escapeHtml(undefined)).toBe('');
    expect(escapeHtml(null)).toBe('');
  });
});

describe('EmailBuilder.button', () => {
  it('escapa la URL y el texto del botón', () => {
    const { html } = new EmailBuilder()
      .button('Ir <ya>', 'https://guniverse.test/x?a=1&b="2"')
      .build();

    expect(html).toContain('href="https://guniverse.test/x?a=1&amp;b=&quot;2&quot;"');
    expect(html).toContain('>Ir &lt;ya&gt;</a>');
  });
});
