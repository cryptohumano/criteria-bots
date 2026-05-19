import { describe, expect, test } from 'bun:test';
import { resolveProspectionIntent } from './prospection-intent.ts';

describe('resolveProspectionIntent', () => {
  test('hola y qué tenemos → briefing', () => {
    expect(resolveProspectionIntent('hola, qué tenemos?')).toBe('briefing');
  });

  test('personas P1 → scan_p1_people', () => {
    expect(resolveProspectionIntent('Buscar personas de importancia del P1')).toBe(
      'scan_p1_people',
    );
  });

  test('osint p1 sin personas → briefing', () => {
    expect(resolveProspectionIntent('vamos por OSINT P1')).toBe('briefing');
    expect(resolveProspectionIntent('sí, arranca OSINT P1')).toBe('briefing');
  });

  test('cola de prospección no fuerza leads', () => {
    expect(
      resolveProspectionIntent(
        '¡Listos! La cola de prospección está vacía, ¡vamos por OSINT P1!',
      ),
    ).toBe('briefing');
  });

  test('qué leads → leads', () => {
    expect(resolveProspectionIntent('¿Qué leads tenemos?')).toBe('leads');
  });

  test('correos alta prioridad → leads (no fuentes)', () => {
    expect(resolveProspectionIntent('Dame los correos de los de alta prioridad')).toBe('leads');
  });

  test('correos importantes a revisar → leads', () => {
    expect(
      resolveProspectionIntent('qué correos tenemos que sea importante revisar?'),
    ).toBe('leads');
  });

  test('para qué producto → product_fit (no listar cola)', () => {
    expect(resolveProspectionIntent('Ok, para qué producto nos funcionan estos leads?')).toBe(
      'product_fit',
    );
  });

  test('qué correos de leads → leads', () => {
    expect(resolveProspectionIntent('qué correos de leads tenemos?')).toBe('leads');
  });

  test('analizar high y criterIA → product_fit', () => {
    expect(
      resolveProspectionIntent(
        'Ok, necesitamo analizar los high, a qué se dedican y cómo encaja criteria con ellos?',
      ),
    ).toBe('product_fit');
  });

  test('listos para criteria y alianzas → product_fit', () => {
    expect(
      resolveProspectionIntent(
        'qué leads tenemos listos para criteria? Y cómo encajan con el proyecto? Son para alianzas o ventas?',
      ),
    ).toBe('product_fit');
  });

  test('los de la UNAM → leads', () => {
    expect(resolveProspectionIntent('Los que sean de la unam')).toBe('leads');
  });

  test('borrador UNAM → draft', () => {
    expect(resolveProspectionIntent('borrador para los de la UNAM')).toBe('draft');
  });

  test('comillas en mensaje → mismo routing', () => {
    expect(resolveProspectionIntent('"Personas del P1"_')).toBe('scan_p1_people');
  });

  test('cuáles recomiendas → product_fit (recomendaciones)', () => {
    expect(resolveProspectionIntent('cuales recomiendas ir?')).toBe('product_fit');
  });

  test('borrador con typo l a UNAM → draft', () => {
    expect(resolveProspectionIntent('dame un borrador para los de l aUNAM')).toBe('draft');
  });
});
