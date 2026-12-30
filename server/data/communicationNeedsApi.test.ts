import nock from 'nock'

import config from '../config'
import { CommunicationNeedsApi } from './communicationNeedsApi'

describe('communicationNeedsApi', () => {
  const systemToken = 'token'
  let fakeApiClient: nock.Scope
  let apiClient: CommunicationNeedsApi

  beforeEach(() => {
    fakeApiClient = nock(config.apis.communicationNeeds.url)
    apiClient = new CommunicationNeedsApi(systemToken)
  })

  afterEach(() => {
    nock.cleanAll()
  })

  describe('getLanguages', () => {
    const language = (code: string, description: string) => ({ id: `LANG_${code}`, code, description })

    it('returns the preferred spoken language and the other languages by description', async () => {
      fakeApiClient
        .get('/v1/prisoner/A1234AA/communication-needs')
        .matchHeader('authorization', `Bearer ${systemToken}`)
        .reply(200, {
          prisonerNumber: 'A1234AA',
          languagePreferences: {
            preferredSpokenLanguage: language('FRE', 'French'),
            preferredWrittenLanguage: language('ENG', 'English'),
            interpreterRequired: true,
          },
          secondaryLanguages: [
            { language: language('SPA', 'Spanish'), canRead: true, canWrite: false, canSpeak: true },
            { language: language('GER', 'German'), canRead: false, canWrite: false, canSpeak: true },
          ],
        })

      expect(await apiClient.getLanguages('A1234AA')).toEqual({
        preferredSpokenLanguage: 'French',
        secondaryLanguages: ['Spanish', 'German'],
      })
    })

    it('returns no languages when none are recorded', async () => {
      fakeApiClient
        .get('/v1/prisoner/A1234AA/communication-needs')
        .reply(200, { prisonerNumber: 'A1234AA', languagePreferences: {}, secondaryLanguages: [] })

      expect(await apiClient.getLanguages('A1234AA')).toEqual({
        preferredSpokenLanguage: undefined,
        secondaryLanguages: [],
      })
    })

    it('leaves out values that are not recorded', async () => {
      fakeApiClient.get('/v1/prisoner/A1234AA/communication-needs').reply(200, {
        prisonerNumber: 'A1234AA',
        languagePreferences: null,
        secondaryLanguages: [null, { language: null }, { language: language('SPA', 'Spanish') }],
      })

      expect(await apiClient.getLanguages('A1234AA')).toEqual({
        preferredSpokenLanguage: undefined,
        secondaryLanguages: ['Spanish'],
      })
    })

    it('returns no languages when the prisoner has no record', async () => {
      fakeApiClient.get('/v1/prisoner/A1234AA/communication-needs').reply(404)

      expect(await apiClient.getLanguages('A1234AA')).toEqual({ secondaryLanguages: [] })
    })

    it('passes on other errors', async () => {
      fakeApiClient.get('/v1/prisoner/A1234AA/communication-needs').times(3).reply(500)

      await expect(apiClient.getLanguages('A1234AA')).rejects.toMatchObject({ responseStatus: 500 })
    })
  })
})
