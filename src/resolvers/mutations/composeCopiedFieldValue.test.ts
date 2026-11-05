import composeCopiedFieldValue from './composeCopiedFieldValue';

describe('composeCopiedFieldValue', () => {
  test('keeps a stored value', () => {
    expect(
      composeCopiedFieldValue(['a'], { name: 'tags', array: true, type: 'textFields' } as any),
    ).toEqual(['a']);
    expect(composeCopiedFieldValue('', { name: 'title', type: 'textFields' } as any)).toBe('');
    expect(composeCopiedFieldValue(0, { name: 'count', type: 'intFields' } as any)).toBe(0);
  });

  test('gives [] for a missing or null stored array field of each kind', () => {
    [
      'booleanFields',
      'dateTimeFields',
      'duplexFields',
      'embeddedFields',
      'enumFields',
      'floatFields',
      'geospatialFields',
      'intFields',
      'relationalFields',
      'textFields',
    ].forEach((type) => {
      expect(composeCopiedFieldValue(undefined, { name: 'f', array: true, type } as any)).toEqual(
        [],
      );
      expect(composeCopiedFieldValue(null, { name: 'f', array: true, type } as any)).toEqual([]);
    });
  });

  test('gives null for a missing field that is not an array, or that is not stored', () => {
    expect(
      composeCopiedFieldValue(undefined, { name: 'title', type: 'textFields' } as any),
    ).toBeNull();
    expect(
      composeCopiedFieldValue(undefined, {
        name: 'where',
        array: true,
        type: 'filterFields',
      } as any),
    ).toBeNull();
    expect(composeCopiedFieldValue(undefined, undefined)).toBeNull();
  });
});
