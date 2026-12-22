import nock from 'nock'

import config from '../config'
import TestData from '../routes/testutils/testData'
import { PersonLocationApi } from './personLocationApi'

const testData = new TestData()

describe('personLocationApi', () => {
  const systemToken = 'token'
  let fakeApiClient: nock.Scope
  let apiClient: PersonLocationApi

  beforeEach(() => {
    fakeApiClient = nock(config.apis.personLocation.url)
    apiClient = new PersonLocationApi(systemToken)
  })

  afterEach(() => {
    nock.cleanAll()
  })

  describe('getPeriodsInCustody', () => {
    it('returns the periods in custody', async () => {
      const periods = [testData.periodInCustody(['MDI', '2030-11-01T10:00:00'], ['LEI', '2030-11-19T15:35:17'])]
      fakeApiClient
        .get('/integrations/people/A1234AA/timeline')
        .matchHeader('authorization', `Bearer ${systemToken}`)
        .reply(200, { periods })

      expect(await apiClient.getPeriodsInCustody('A1234AA')).toEqual(periods)
    })

    it('throws without trying again when it receives an error', async () => {
      fakeApiClient.get('/integrations/people/A1234AA/timeline').once().reply(500)

      await expect(apiClient.getPeriodsInCustody('A1234AA')).rejects.toThrow('Internal Server Error')
    })
  })
})
