'use strict';

const ViralSegment = require('../../../src/domain/entities/ViralSegment');
const { ValidationError } = require('../../../src/domain/errors/DomainError');

describe('ViralSegment', () => {
  it('crea un segmento válido y redondea los tiempos', () => {
    const segment = new ViralSegment({ title: '  Gancho  ', startSeconds: '10.123', endSeconds: 40.456 });
    expect(segment.title).toBe('Gancho');
    expect(segment.startSeconds).toBe(10.12);
    expect(segment.endSeconds).toBe(40.46);
    expect(segment.durationSeconds).toBe(30.34);
    expect(Object.isFrozen(segment)).toBe(true);
  });

  it('usa un título por defecto', () => {
    expect(new ViralSegment({ startSeconds: 0, endSeconds: 20 }).title).toBe('Clip viral');
  });

  it.each([
    [{ startSeconds: 'abc', endSeconds: 10 }],
    [{ startSeconds: -1, endSeconds: 10 }],
    [{ startSeconds: 10, endSeconds: 10.5 }],
    [{ startSeconds: 30, endSeconds: 10 }],
  ])('rechaza tiempos inválidos %j', (input) => {
    expect(() => new ViralSegment(input)).toThrow(ValidationError);
  });

  it('acota el fin a la duración del video', () => {
    const segment = new ViralSegment({ startSeconds: 90, endSeconds: 130 });
    expect(segment.clampTo(100).endSeconds).toBe(100);
    expect(segment.clampTo(90.5)).toBeNull();
    expect(segment.clampTo(Number.NaN)).toBe(segment);
  });

  it('detecta solapamientos', () => {
    const a = new ViralSegment({ startSeconds: 0, endSeconds: 30 });
    const b = new ViralSegment({ startSeconds: 20, endSeconds: 50 });
    const c = new ViralSegment({ startSeconds: 30, endSeconds: 60 });
    expect(a.overlaps(b)).toBe(true);
    expect(a.overlaps(c)).toBe(false);
  });
});
