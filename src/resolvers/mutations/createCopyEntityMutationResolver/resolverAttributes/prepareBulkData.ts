import type { TangibleEntityConfig } from '../../../../tsTypes';
import type { PrepareBulkData, PreparedData } from '../../../tsTypes';

import fromMongoToGqlDataArg from '../../../types/fromMongoToGqlDataArg';
import processCreateInputData from '../../processCreateInputData';
import processDeleteData from '../../processDeleteData';
import processDeleteDataPrepareArgs from '../../processDeleteDataPrepareArgs';
import getCommonManyData from '../../createCopyManyEntitiesMutationResolver/resolverAttributes/getCommonData';
import unpairSourceAndTarget from '../../createCopyManyEntitiesMutationResolver/resolverAttributes/unpairSourceAndTarget';
import getCommonData from './getCommonData';

const prepareBulkData: PrepareBulkData = async (
  resolverCreatorArg,
  resolverArg,
  prevPreparedData,
  session,
) => {
  const { entityConfig } = resolverCreatorArg as { entityConfig: TangibleEntityConfig };
  const {
    args: { data: additionalData },
  } = resolverArg;
  const { core } = prevPreparedData;

  // shared by "copyX" & "copyManyXs"
  const unpaired = unpairSourceAndTarget(resolverArg.args);

  const getMains = unpaired ? getCommonManyData : getCommonData;

  const additionalDataArr: Array<any> = unpaired
    ? unpaired.data
    : additionalData
      ? [additionalData]
      : [{}];

  const mains = await getMains(resolverCreatorArg, resolverArg, session);

  const previousEntities = mains.map((previousEntity) => ({
    ...fromMongoToGqlDataArg(previousEntity, entityConfig),
    _id: previousEntity._id,
  }));

  if (previousEntities[0]._id) {
    const { duplexFields } = entityConfig;
    const duplexFieldsProjection = duplexFields
      ? duplexFields.reduce(
          (prev, { name: name2 }) => {
            prev[name2] = 1;
            return prev;
          },
          { _id: 1 },
        )
      : {};

    let coreForDeletions = core;

    const pairEntities = (entities: Array<any>) =>
      entities.reduce<Array<any>>((prev, entity, i) => {
        if (!(i % 2)) {
          prev.push([entity]);
        } else {
          prev[prev.length - 1].push(entity);
        }
        return prev;
      }, []);

    const pairedPreviouseEntities = pairEntities(previousEntities);

    const pairedStoredEntities = pairEntities(mains);

    // as in "updateEntity": the input data tells which duplex fields change ("{ connect: null }"
    // of a cleared field too), and the previous target as Mongo stores it gives the ids that
    // processDeleteData pulls from the opposite side; the data of fromMongoToGqlDataArg has
    // "{ connect: ids }" there instead of the ids
    pairedPreviouseEntities.forEach(([, data]: [any, any], i) => {
      const [storedPreviousEntity] = pairedStoredEntities[i];

      coreForDeletions =
        Object.keys(duplexFieldsProjection).length > 0
          ? processDeleteData(
              processDeleteDataPrepareArgs(
                { ...data, ...additionalDataArr[i] },
                storedPreviousEntity,
                entityConfig,
              ),
              coreForDeletions,
              entityConfig,
            )
          : coreForDeletions;
    });

    let preparedData: PreparedData = { ...prevPreparedData, core: coreForDeletions, mains: [] };

    pairedPreviouseEntities.forEach(([previousEntity, data]: [any, any], i) => {
      preparedData = processCreateInputData(
        { ...data, id: previousEntity._id, ...additionalDataArr[i] },
        preparedData,
        entityConfig,
        'update',
      );
    });

    return preparedData;
  }

  let preparedData: PreparedData = prevPreparedData;

  previousEntities.forEach((dataItem, i) => {
    preparedData = processCreateInputData(
      { ...dataItem, ...additionalDataArr[i] },
      preparedData,
      entityConfig,
      'create',
    );
  });

  return preparedData;
};

export default prepareBulkData;
