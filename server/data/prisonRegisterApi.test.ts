import nock from 'nock'

import config from '../config'
import { PrisonRegisterApi } from './prisonRegisterApi'
import { moorland } from './testData/prisonRegister'

describe('prisonRegisterApi', () => {
  const systemToken = 'token'
  let fakeApiClient: nock.Scope
  let apiClient: PrisonRegisterApi

  beforeEach(() => {
    fakeApiClient = nock(config.apis.prisonRegister.url)
    apiClient = new PrisonRegisterApi(systemToken)
  })

  afterEach(() => {
    jest.resetAllMocks()
    nock.cleanAll()
  })

  describe('getAgency', () => {
    const { agencyId: prisonId } = moorland

    it('returns a prison', async () => {
      fakeApiClient
        .get(`/api/agencies/${prisonId}`)
        .matchHeader('authorization', `Bearer ${systemToken}`)
        .reply(200, moorland)

      const response = await apiClient.getAgency(prisonId)
      expect(response).toEqual(moorland)
    })

    it('throws when it receives another error', async () => {
      fakeApiClient
        .get(`/api/agencies/${prisonId}`)
        .matchHeader('authorization', `Bearer ${systemToken}`)
        .thrice()
        .reply(500)

      await expect(apiClient.getAgency(prisonId)).rejects.toThrow('Internal Server Error')
    })
  })

  describe('getPrisonNames', () => {
    it('returns the names of all prisons', async () => {
      const prisonNames = [{ prisonId: 'MDI', prisonName: 'Moorland (HMP & YOI)' }]
      fakeApiClient.get('/prisons/names').reply(200, prisonNames)

      expect(await apiClient.getPrisonNames()).toEqual(prisonNames)
    })
  })
})
