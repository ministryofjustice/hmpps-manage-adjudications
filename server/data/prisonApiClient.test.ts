import nock from 'nock'
import config from '../config'
import PrisonApiClient from './prisonApiClient'

jest.mock('../../logger')

describe('prisonApiClient', () => {
  let fakePrisonApi: nock.Scope
  let client: PrisonApiClient

  const token = 'token-1'

  beforeEach(() => {
    fakePrisonApi = nock(config.apis.prison.url)
    client = new PrisonApiClient(token)
  })

  afterEach(() => {
    nock.cleanAll()
  })

  describe('getPrisonerImage', () => {
    it('should return image data from api', async () => {
      fakePrisonApi
        .get(`/api/bookings/offenderNo/A1234AA/image/data`)
        .matchHeader('authorization', `Bearer ${token}`)
        .reply(200, 'image data', { 'Content-Type': 'image/jpeg' })

      const response = await client.getPrisonerImage('A1234AA')

      expect(response.read()).toEqual(Buffer.from('image data'))
    })
  })

  describe('getPreferredLanguage', () => {
    it('returns only the preferred spoken language', async () => {
      fakePrisonApi
        .get('/api/offenders/A1234AA')
        .matchHeader('authorization', `Bearer ${token}`)
        .reply(200, { offenderNo: 'A1234AA', firstName: 'JOHN', language: 'Polish' })

      expect(await client.getPreferredLanguage('A1234AA')).toEqual('Polish')
    })

    it('returns nothing when no language is recorded', async () => {
      fakePrisonApi.get('/api/offenders/A1234AA').reply(200, { offenderNo: 'A1234AA' })

      expect(await client.getPreferredLanguage('A1234AA')).toBeUndefined()
    })
  })

  describe('getSecondaryLanguages', () => {
    it('should return data from api', async () => {
      const result = [
        {
          code: 'SPA',
          description: 'Spanish',
          canRead: true,
          canWrite: false,
          canSpeak: true,
        },
        {
          code: 'GER',
          description: 'German',
          canRead: true,
          canWrite: false,
          canSpeak: false,
        },
      ]

      fakePrisonApi
        .get('/api/bookings/123/secondary-languages')
        .matchHeader('authorization', `Bearer ${token}`)
        .reply(200, result)

      const output = await client.getSecondaryLanguages(123)
      expect(output).toEqual(result)
    })
  })
})
