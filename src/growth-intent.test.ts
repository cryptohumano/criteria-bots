import { describe, expect, test } from 'bun:test';
import { resolveGrowthIntent } from './growth-intent.ts';

describe('resolveGrowthIntent', () => {
  test('post ghost yohualli → ghost', () => {
    expect(resolveGrowthIntent('Necesitoo un post de ghost sobre Yohualli')).toBe('ghost');
  });

  test('bitácora criteria sin palabra ghost → ghost', () => {
    expect(
      resolveGrowthIntent(
        'Necesito un borrador para ghost sobre la bitácora de fuentes de criteria',
      ),
    ).toBe('ghost');
  });

  test('borrador ghost bitácora editor → ghost', () => {
    expect(
      resolveGrowthIntent(
        'Necesito un borrador para ghost sobre la función de bitacora de fuentes del editor',
      ),
    ).toBe('ghost');
  });

  test('qué comandos → help', () => {
    expect(resolveGrowthIntent('qué comando tienes?')).toBe('help');
  });

  test('pack completo → pack', () => {
    expect(resolveGrowthIntent('Pack completo para todas las redes sobre APA')).toBe('pack');
  });

  test('solo linkedin → linkedin', () => {
    expect(resolveGrowthIntent('Post de LinkedIn sobre CriterIA')).toBe('linkedin');
  });

  test('pendientes cola → pending', () => {
    expect(resolveGrowthIntent('¿Qué hay pendiente de aprobar?')).toBe('pending');
  });
});
