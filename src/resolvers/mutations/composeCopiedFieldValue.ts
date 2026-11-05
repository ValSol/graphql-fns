import type { AnyField } from '../../tsTypes';

// the kinds of fields that a document stores; a filter field is a stringified "where", and an
// update unsets it by null; calculated fields and child fields are not stored
const STORED_ARRAY_FIELD_TYPES = [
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
];

// the value of a field of a document read with "lean", for the data of a "copy…" mutation: a field
// that the document lacks (it was stored before the field was added to the config) or holds as null
// is [] for a stored array field of the target and null for any other field; null of an array field
// would become "$unset" in an update, which processCreateInputData refuses
const composeCopiedFieldValue = (value: unknown, targetField?: AnyField) => {
  if (value !== undefined && value !== null) {
    return value;
  }

  const { array, type } = (targetField || {}) as { array?: boolean; type?: string };

  return array && type && STORED_ARRAY_FIELD_TYPES.includes(type) ? [] : null;
};

export default composeCopiedFieldValue;
