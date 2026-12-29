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

  describe('getPrisoners', () => {
    const path =
      '/prisoner-search/prisoner-numbers?responseFields=prisonerNumber,firstName,lastName,prisonId,cellLocation'
    const prisoner = (prisonerNumber: string) => ({
      prisonerNumber,
      firstName: 'JOHN',
      lastName: 'SMITH',
      prisonId: 'MDI',
      cellLocation: '1-2-015',
    })

    it('looks up the prisoners in one request and maps them to the shape the pages use', async () => {
      fakePrisonerSearchApi
        .post(path, { prisonerNumbers: ['A1234AA', 'B1234BB'] })
        .matchHeader('authorization', `Bearer ${token}`)
        .reply(200, [prisoner('A1234AA'), prisoner('B1234BB')])

      expect(await client.getPrisoners(['A1234AA', 'B1234BB', 'A1234AA'])).toEqual([
        {
          offenderNo: 'A1234AA',
          firstName: 'JOHN',
          lastName: 'SMITH',
          assignedLivingUnitDesc: 'MDI-1-2-015',
          agencyId: 'MDI',
        },
        {
          offenderNo: 'B1234BB',
          firstName: 'JOHN',
          lastName: 'SMITH',
          assignedLivingUnitDesc: 'MDI-1-2-015',
          agencyId: 'MDI',
        },
      ])
    })

    it('splits more than 1,000 prisoners across requests', async () => {
      const prisonerNumbers = Array.from({ length: 1001 }, (_, i) => `A${String(i).padStart(4, '0')}AA`)
      fakePrisonerSearchApi
        .post(path, { prisonerNumbers: prisonerNumbers.slice(0, 1000) })
        .reply(200, [prisoner(prisonerNumbers[0])])
        .post(path, { prisonerNumbers: prisonerNumbers.slice(1000) })
        .reply(200, [prisoner(prisonerNumbers[1000])])

      const prisoners = await client.getPrisoners(prisonerNumbers)

      expect(prisoners.map(({ offenderNo }) => offenderNo)).toEqual([prisonerNumbers[0], prisonerNumbers[1000]])
      expect(fakePrisonerSearchApi.isDone()).toBe(true)
    })

    it('gives no cell for a prisoner who is not in a cell, such as one who has been released', async () => {
      fakePrisonerSearchApi
        .post(path)
        .reply(200, [{ prisonerNumber: 'A1234AA', firstName: 'JOHN', lastName: 'SMITH', prisonId: 'OUT' }])

      expect(await client.getPrisoners(['A1234AA'])).toEqual([
        {
          offenderNo: 'A1234AA',
          firstName: 'JOHN',
          lastName: 'SMITH',
          assignedLivingUnitDesc: undefined,
          agencyId: 'OUT',
        },
      ])
    })

    it('makes no request when there are no prisoners', async () => {
      expect(await client.getPrisoners([])).toEqual([])
    })
  })
})
