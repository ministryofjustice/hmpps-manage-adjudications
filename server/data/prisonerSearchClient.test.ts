import nock from 'nock'
import config from '../config'
import PrisonSearchClient from './prisonerSearchClient'

describe('prisonerSearchClient', () => {
  let fakePrisonerSearchApi: nock.Scope
  let client: PrisonSearchClient

  const token = 'token-1'

  beforeEach(() => {
    fakePrisonerSearchApi = nock(config.apis.prisonerSearch.url)
    client = new PrisonSearchClient(token)
  })

  afterEach(() => {
    nock.cleanAll()
  })

  describe('search', () => {
    it('search by prisoner identifier', async () => {
      const results: unknown[] = []
      fakePrisonerSearchApi
        .post(
          `/prisoner-search/match-prisoners`,
          '{"includeAliases":false,"prisonerIdentifier":"A1234AA","prisonIds":["PR1","PR2"]}',
        )
        .matchHeader('authorization', `Bearer ${token}`)
        .reply(200, results)

      const output = await client.search({ prisonerIdentifier: 'A1234AA', prisonIds: ['PR1', 'PR2'] })

      expect(output).toEqual(results)
    })

    it('search by prisoner name', async () => {
      const results: unknown[] = []
      fakePrisonerSearchApi
        .post(
          `/prisoner-search/match-prisoners`,
          '{"includeAliases":false,"firstName":"John","lastName":"Smith","prisonIds":["PR1","PR2"]}',
        )
        .matchHeader('authorization', `Bearer ${token}`)
        .reply(200, results)

      const output = await client.search({ firstName: 'John', lastName: 'Smith', prisonIds: ['PR1', 'PR2'] })

      expect(output).toEqual(results)
    })

    it('search including aliases', async () => {
      const results: unknown[] = []
      fakePrisonerSearchApi
        .post(`/prisoner-search/match-prisoners`, '{"includeAliases":true,"prisonerIdentifier":"A1234AA"}')
        .matchHeader('authorization', `Bearer ${token}`)
        .reply(200, results)

      const output = await client.search({ includeAliases: true, prisonerIdentifier: 'A1234AA' })

      expect(output).toEqual(results)
    })
  })

  describe('response', () => {
    it('parses response correctly', async () => {
      const response = [
        {
          something: 'to ignore',
          prisonerNumber: 'A1234AA',
          firstName: 'John',
          lastName: 'Smith',
          prisonId: 'LEI',
          prisonName: 'HMP Leeds',
          cellLocation: 'LEI-1-2',
        },
      ]

      fakePrisonerSearchApi
        .post(`/prisoner-search/match-prisoners`, '{"includeAliases":false,"prisonerIdentifier":"A1234AA"}')
        .matchHeader('authorization', `Bearer ${token}`)
        .reply(200, response)

      const output = await client.search({ prisonerIdentifier: 'A1234AA' })

      expect(output).toEqual([
        {
          prisonerNumber: 'A1234AA',
          firstName: 'John',
          lastName: 'Smith',
          prisonId: 'LEI',
          prisonName: 'HMP Leeds',
          cellLocation: 'LEI-1-2',
        },
      ])
    })
  })

  describe('get prisoner details', () => {
    it('returns for prisoner', async () => {
      const results = {
        prisonerNumber: 'A1234AA',
      }
      fakePrisonerSearchApi.get(`/prisoner/A1234AA`).matchHeader('authorization', `Bearer ${token}`).reply(200, results)

      const output = await client.getPrisonerDetails('A1234AA')

      expect(output).toEqual({
        prisonerNumber: 'A1234AA',
      })
    })
  })

  describe('getPrisoner', () => {
    it('returns the prisoner in the shape the service uses, keeping the booking ID', async () => {
      fakePrisonerSearchApi.get('/prisoner/A1234AA').matchHeader('authorization', `Bearer ${token}`).reply(200, {
        prisonerNumber: 'A1234AA',
        bookingId: '1201234',
        firstName: 'JOHN',
        lastName: 'SMITH',
        dateOfBirth: '2005-01-01',
        gender: 'Male',
        prisonId: 'MDI',
        prisonName: 'Moorland (HMP & YOI)',
        cellLocation: '1-2-015',
        nonParoleDate: '2030-03-04',
        category: 'C',
      })

      const prisoner = await client.getPrisoner('A1234AA')

      expect(prisoner).toEqual({
        offenderNo: 'A1234AA',
        bookingId: 1201234,
        firstName: 'JOHN',
        lastName: 'SMITH',
        dateOfBirth: '2005-01-01',
        physicalAttributes: { gender: 'Male' },
        agencyId: 'MDI',
        assignedLivingUnit: { agencyId: 'MDI', agencyName: 'Moorland (HMP & YOI)', description: '1-2-015' },
        sentenceDetail: { nonParoleDate: '2030-03-04' },
      })
    })

    it('uses the non-parole date Prisoner Search gives, which is the override when there is one', async () => {
      // Prisoner Search has already chosen between the two dates, so it does not send the calculated one as well
      fakePrisonerSearchApi
        .get('/prisoner/A1234AA')
        .reply(200, { prisonerNumber: 'A1234AA', nonParoleDate: '2031-05-06' })

      const prisoner = await client.getPrisoner('A1234AA')

      expect(prisoner.sentenceDetail.nonParoleDate).toEqual('2031-05-06')
    })

    it('leaves out the booking ID when Prisoner Search has none', async () => {
      fakePrisonerSearchApi.get('/prisoner/A1234AA').reply(200, { prisonerNumber: 'A1234AA', prisonId: 'OUT' })

      const prisoner = await client.getPrisoner('A1234AA')

      expect(prisoner.bookingId).toBeUndefined()
      expect(prisoner.agencyId).toEqual('OUT')
      expect(prisoner.assignedLivingUnit.description).toBeUndefined()
    })

    it('passes on an error, such as a prisoner that is not found', async () => {
      fakePrisonerSearchApi.get('/prisoner/A1234AA').reply(404)

      await expect(client.getPrisoner('A1234AA')).rejects.toMatchObject({ status: 404 })
    })
  })
})
