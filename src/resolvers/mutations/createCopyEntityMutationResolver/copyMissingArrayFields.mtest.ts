import mongoose from 'mongoose';

import type { GeneralConfig, EntityConfig } from '../../../tsTypes';

import mongoOptions from '../../../test/mongo-options';
import createEntitySchema from '../../../mongooseModels/createEntitySchema';
import pubsub from '../../utils/pubsub';
import createCreateEntityMutationResolver from '../createCreateEntityMutationResolver';
import createCopyManyEntitiesMutationResolver from '../createCopyManyEntitiesMutationResolver';
import createCopyEntityMutationResolver from './index';

mongoose.set('strictQuery', false);

let mongooseConn;

beforeAll(async () => {
  const dbURI = 'mongodb://127.0.0.1:27017/jest-copy-missing-array-fields';
  mongooseConn = await mongoose.connect(dbURI, mongoOptions);
  await mongooseConn.connection.db.dropDatabase();
});

afterAll(async () => {
  await mongooseConn.connection.close();
  await mongoose.disconnect();
});

// the array fields of every kind that a document can lack, when it was stored before the field was
// added to the config
const ARRAY_FIELD_NAMES = ['streetIds', 'numbers', 'colors', 'notes', 'points', 'labels', 'tags'];

describe('copyEntity and copyManyEntities of a source without array fields in its document', () => {
  const serversideConfig = { transactions: true };

  const thingConfig = {} as EntityConfig;
  const thingBackupConfig = {} as EntityConfig;
  const tagConfig = {} as EntityConfig;
  const labelConfig = {} as EntityConfig;
  const noteConfig = {} as EntityConfig;
  const ownerConfig = {} as EntityConfig;

  Object.assign(noteConfig, {
    name: 'Note',
    type: 'embedded',
    textFields: [{ name: 'text', type: 'textFields' }],
  });

  Object.assign(labelConfig, {
    name: 'Label',
    type: 'tangible',
    textFields: [{ name: 'title', type: 'textFields' }],
  });

  Object.assign(tagConfig, {
    name: 'Tag',
    type: 'tangible',
    textFields: [{ name: 'title', type: 'textFields' }],
    duplexFields: [
      {
        name: 'things',
        oppositeName: 'tags',
        config: thingConfig,
        array: true,
        type: 'duplexFields',
      },
      {
        name: 'thingBackups',
        oppositeName: 'tags',
        config: thingBackupConfig,
        array: true,
        type: 'duplexFields',
      },
    ],
  });

  Object.assign(ownerConfig, {
    name: 'Owner',
    type: 'tangible',
    textFields: [{ name: 'title', type: 'textFields' }],
    duplexFields: [
      {
        name: 'things',
        oppositeName: 'owner',
        config: thingConfig,
        array: true,
        type: 'duplexFields',
      },
      {
        name: 'thingBackups',
        oppositeName: 'owner',
        config: thingBackupConfig,
        array: true,
        type: 'duplexFields',
      },
    ],
  });

  const composeArrayFields = (oppositeName: string) => ({
    textFields: [
      { name: 'title', type: 'textFields' },
      { name: 'streetIds', array: true, type: 'textFields' },
    ],
    intFields: [{ name: 'numbers', array: true, type: 'intFields' }],
    enumFields: [{ name: 'colors', array: true, enumName: 'Colors', type: 'enumFields' }],
    embeddedFields: [{ name: 'notes', array: true, config: noteConfig, type: 'embeddedFields' }],
    geospatialFields: [
      { name: 'points', array: true, geospatialType: 'Point', type: 'geospatialFields' },
    ],
    relationalFields: [
      { name: 'labels', array: true, config: labelConfig, type: 'relationalFields' },
    ],
    tagsDuplexField: {
      name: 'tags',
      oppositeName,
      config: tagConfig,
      array: true,
      type: 'duplexFields',
    },
    // a duplex field that is not an array, to check that clearing it frees the opposite side
    ownerDuplexField: {
      name: 'owner',
      oppositeName,
      config: ownerConfig,
      type: 'duplexFields',
    },
  });

  const {
    tagsDuplexField: thingTags,
    ownerDuplexField: thingOwner,
    ...thingArrayFields
  } = composeArrayFields('things');

  Object.assign(thingConfig, {
    name: 'Thing',
    type: 'tangible',
    ...thingArrayFields,
    duplexFields: [
      thingTags,
      thingOwner,
      {
        name: 'backup',
        oppositeName: 'original',
        config: thingBackupConfig,
        type: 'duplexFields',
      },
    ],
  });

  const {
    tagsDuplexField: backupTags,
    ownerDuplexField: backupOwner,
    ...backupArrayFields
  } = composeArrayFields('thingBackups');

  Object.assign(thingBackupConfig, {
    name: 'ThingBackup',
    type: 'tangible',
    ...backupArrayFields,
    duplexFields: [
      backupTags,
      backupOwner,
      {
        name: 'original',
        oppositeName: 'backup',
        config: thingConfig,
        type: 'duplexFields',
      },
    ],
  });

  const generalConfig: GeneralConfig = {
    allEntityConfigs: {
      Thing: thingConfig,
      ThingBackup: thingBackupConfig,
      Tag: tagConfig,
      Label: labelConfig,
      Note: noteConfig,
      Owner: ownerConfig,
    },
    enums: { Colors: ['red', 'green'] },
  };

  const filters = { involvedFilters: { inputOutputFilterAndLimit: [[]] } };

  let Thing;
  let ThingBackup;
  let Tag;
  let Owner;

  const createThing = createCreateEntityMutationResolver(
    thingConfig,
    generalConfig,
    serversideConfig,
  );

  const createTag = createCreateEntityMutationResolver(tagConfig, generalConfig, serversideConfig);

  const createOwner = createCreateEntityMutationResolver(
    ownerConfig,
    generalConfig,
    serversideConfig,
  );

  const createLabel = createCreateEntityMutationResolver(
    labelConfig,
    generalConfig,
    serversideConfig,
  );

  const copyThingBackup = createCopyEntityMutationResolver(
    thingBackupConfig,
    generalConfig,
    serversideConfig,
  );

  const copyManyThingBackups = createCopyManyEntitiesMutationResolver(
    thingBackupConfig,
    generalConfig,
    serversideConfig,
  );

  if (
    !createThing ||
    !createTag ||
    !createLabel ||
    !createOwner ||
    !copyThingBackup ||
    !copyManyThingBackups
  ) {
    throw new TypeError('Resolver have to be function!');
  }

  const copyBackup = (id: string) =>
    copyThingBackup(
      null,
      {
        whereKeyToSource: { original: { id } },
        options: { original: { fieldsForbiddenToCopy: ['backup'] } },
      },
      { mongooseConn, pubsub },
      null,
      filters,
    );

  const copyManyBackups = (ids: string[]) =>
    copyManyThingBackups(
      null,
      {
        sourceAndTargetAndData: ids.map((id) => ({ whereKeyToSource: { original: { id } } })),
        options: { original: { fieldsForbiddenToCopy: ['backup'] } },
      },
      { mongooseConn, pubsub },
      null,
      filters,
    );

  const toObjectId = (id) => new mongoose.Types.ObjectId(String(id));

  // removes the fields from the stored document, past the mongoose defaults
  const unsetInDocument = (Model, id, fieldNames: string[]) =>
    Model.collection.updateOne(
      { _id: toObjectId(id) },
      { $unset: Object.fromEntries(fieldNames.map((fieldName) => [fieldName, 1])) },
    );

  // stores null in the fields, past the mongoose defaults
  const setNullInDocument = (Model, id, fieldNames: string[]) =>
    Model.collection.updateOne(
      { _id: toObjectId(id) },
      { $set: Object.fromEntries(fieldNames.map((fieldName) => [fieldName, null])) },
    );

  // half of the array fields are missing and half are stored as null
  const MISSING_FIELD_NAMES = ARRAY_FIELD_NAMES.slice(0, 4);
  const NULL_FIELD_NAMES = ARRAY_FIELD_NAMES.slice(4);

  const clearInDocument = async (Model, id) => {
    await unsetInDocument(Model, id, MISSING_FIELD_NAMES);
    await setNullInDocument(Model, id, NULL_FIELD_NAMES);
  };

  const findStored = (Model, id) => Model.collection.findOne({ _id: toObjectId(id) });

  const expectEmptyArrays = (storedBackup) =>
    ARRAY_FIELD_NAMES.forEach((fieldName) =>
      expect([fieldName, storedBackup[fieldName]]).toEqual([fieldName, []]),
    );

  const createWithTitle = (resolver, title: string) =>
    resolver(null, { data: { title } }, { mongooseConn, pubsub }, null, filters);

  const createFilledThing = (title: string, labelId, tagId, ownerId) =>
    createThing(
      null,
      {
        data: {
          title,
          streetIds: ['s1'],
          numbers: [1],
          colors: ['red'],
          notes: [{ text: 'note' }],
          points: [{ lng: 30.5, lat: 50.4 }],
          labels: { connect: [labelId] },
          tags: { connect: [tagId] },
          owner: { connect: ownerId },
        },
      },
      { mongooseConn, pubsub },
      null,
      filters,
    );

  beforeAll(async () => {
    Thing = mongooseConn.model('Thing_Thing', createEntitySchema(thingConfig));
    ThingBackup = mongooseConn.model('ThingBackup_Thing', createEntitySchema(thingBackupConfig));
    Tag = mongooseConn.model('Tag_Thing', createEntitySchema(tagConfig));
    Owner = mongooseConn.model('Owner_Thing', createEntitySchema(ownerConfig));

    await Promise.all(
      [
        Thing,
        ThingBackup,
        Tag,
        Owner,
        mongooseConn.model('Label_Thing', createEntitySchema(labelConfig)),
      ].map((Model) => Model.createCollection()),
    );
  });

  test('update: a target that exists gets [] for each array field the source lacks', async () => {
    const tag = await createWithTitle(createTag, 'Tag');
    const label = await createWithTitle(createLabel, 'Label');
    const owner = await createWithTitle(createOwner, 'Owner');

    const thing = await createFilledThing('Thing', label.id, tag.id, owner.id);

    // the first copy creates the backup with all the values
    const createdBackup = await copyBackup(thing.id);

    const storedBackup = await findStored(ThingBackup, createdBackup._id || createdBackup.id);

    expect(storedBackup.streetIds).toEqual(['s1']);
    expect(storedBackup.tags.map(String)).toEqual([String(tag.id)]);
    expect(String(storedBackup.owner)).toBe(String(owner.id));
    expect((await findStored(Tag, tag.id)).thingBackups.map(String)).toEqual([
      String(storedBackup._id),
    ]);
    expect((await findStored(Owner, owner.id)).thingBackups.map(String)).toEqual([
      String(storedBackup._id),
    ]);

    await clearInDocument(Thing, thing.id);
    await unsetInDocument(Thing, thing.id, ['owner']);

    // the second copy updates the backup
    await copyBackup(thing.id);

    const updatedBackup = await findStored(ThingBackup, storedBackup._id);

    expectEmptyArrays(updatedBackup);

    expect(updatedBackup.title).toBe('Thing');
    expect(updatedBackup).not.toHaveProperty('owner');

    // the opposite sides of the duplex fields no longer have the backup
    expect((await findStored(Tag, tag.id)).thingBackups).toEqual([]);
    expect((await findStored(Owner, owner.id)).thingBackups).toEqual([]);
  });

  test('create: a new target gets [] for each array field the source lacks', async () => {
    const thing = await createWithTitle(createThing, 'Thing 2');

    await clearInDocument(Thing, thing.id);

    const backup = await copyBackup(thing.id);

    const storedBackup = await findStored(ThingBackup, backup._id || backup.id);

    expectEmptyArrays(storedBackup);

    expect(storedBackup.title).toBe('Thing 2');
  });

  test('a scalar field the source lacks is removed from the target, as before', async () => {
    const thing = await createWithTitle(createThing, 'Thing 3');

    const backup = await copyBackup(thing.id);

    await unsetInDocument(Thing, thing.id, ['title']);

    await copyBackup(thing.id);

    const storedBackup = await findStored(ThingBackup, backup._id || backup.id);

    expect(storedBackup).not.toHaveProperty('title');
  });

  test('copyManyEntities: the filled targets get [] for each array field the sources lack', async () => {
    const tag = await createWithTitle(createTag, 'Tag 2');
    const label = await createWithTitle(createLabel, 'Label 2');
    const owner = await createWithTitle(createOwner, 'Owner 2');

    const things = [
      await createFilledThing('Thing 4', label.id, tag.id, owner.id),
      await createFilledThing('Thing 5', label.id, tag.id, owner.id),
    ];

    const ids = things.map(({ id }) => id);

    // the first copy creates the backups with all the values
    const createdBackups = await copyManyBackups(ids);

    const createdStoredBackups = await Promise.all(
      createdBackups.map((backup) => findStored(ThingBackup, backup._id || backup.id)),
    );

    expect(createdStoredBackups.map(({ title, streetIds }) => [title, streetIds])).toEqual([
      ['Thing 4', ['s1']],
      ['Thing 5', ['s1']],
    ]);

    await Promise.all(ids.map((id) => clearInDocument(Thing, id)));

    // the second copy updates the backups
    await copyManyBackups(ids);

    const storedBackups = await Promise.all(
      createdStoredBackups.map(({ _id }) => findStored(ThingBackup, _id)),
    );

    storedBackups.forEach(expectEmptyArrays);

    expect(storedBackups.map(({ title }) => title)).toEqual(['Thing 4', 'Thing 5']);
    expect((await findStored(Tag, tag.id)).thingBackups).toEqual([]);
  });
});
