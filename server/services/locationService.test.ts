import LocationService from './locationService'
import LocationsInsidePrisonApiClient from '../data/locationsInsidePrisonApiClient'
import HmppsAuthClient from '../data/hmppsAuthClient'
import TestData from '../routes/testutils/testData'

const getLocations = jest.fn()
const getAdjudicationLocations = jest.fn()
const getResidentialFirstLevel = jest.fn()
const testData = new TestData()

jest.mock('../data/hmppsAuthClient')
jest.mock('../data/locationsInsidePrisonApiClient', () => {
  return jest.fn().mockImplementation(() => {
    return { getLocations, getAdjudicationLocations, getResidentialFirstLevel }
  })
})

const hmppsAuthClient = new HmppsAuthClient(null) as jest.Mocked<HmppsAuthClient>

const token = 'some token'

describe('locationService', () => {
  let service: LocationService

  const user = testData.userFromUsername('user1')

  beforeEach(() => {
    hmppsAuthClient.getSystemClientToken.mockResolvedValue(token)

    service = new LocationService(hmppsAuthClient)
  })

  afterEach(() => {
    jest.clearAllMocks()
  })

  describe('getIncidentLocations', () => {
    it('should retrieve locations', async () => {
      getLocations.mockReturnValue([])

      const result = await service.getIncidentLocations('WRI', user)

      expect(result).toEqual([])
      expect(getLocations).toHaveBeenCalledWith('WRI')
    })
    it('should assign internalLocationCode as userDescription when userDescription value is absent', async () => {
      getLocations.mockReturnValue([
        {
          id: 'location-1',
          locationUuid: 'location-1',
          localName: 'Place 1',
          key: 'MDI-1',
          prisonId: 'MDI',
        },
        {
          id: 'location-2',
          locationUuid: 'location-2',
          localName: 'Other cell',
          key: 'MDI-2',
          prisonId: 'MDI',
        },
        {
          id: 'location-3',
          locationUuid: 'location-3',
          localName: "Prisoner's cell",
          key: 'MDI-3',
          prisonId: 'MDI',
        },
        {
          id: 'location-4',
          locationUuid: 'location-4',
          localName: undefined,
          key: 'MDI-4',
          prisonId: 'MDI',
        },
        {
          id: 'location-5',
          locationUuid: 'location-5',
          localName: 'Place 5',
          key: 'MDI-5',
          prisonId: 'MDI',
        },
      ])

      const result = await service.getIncidentLocations('MDI', user)

      expect(result).toEqual([
        {
          agencyId: 'MDI',
          locationUuid: 'location-3',
          locationPrefix: 'MDI-3',
          userDescription: "Prisoner's cell",
        },
        {
          agencyId: 'MDI',
          locationUuid: 'location-2',
          locationPrefix: 'MDI-2',
          userDescription: 'Other cell',
        },
        {
          agencyId: 'MDI',
          locationUuid: 'location-4',
          locationPrefix: 'MDI-4',
          userDescription: 'MDI-4',
        },
        {
          agencyId: 'MDI',
          locationUuid: 'location-1',
          locationPrefix: 'MDI-1',
          userDescription: 'Place 1',
        },
        {
          agencyId: 'MDI',
          locationUuid: 'location-5',
          locationPrefix: 'MDI-5',
          userDescription: 'Place 5',
        },
      ])
    })
    it('should sort retrieved locations with top 2 primary locations at the begining', async () => {
      getLocations.mockReturnValue([
        {
          id: 'location-2',
          locationUuid: 'location-2',
          localName: 'place 2',
          key: 'MDI-place-2',
          prisonId: 'MDI',
        },
        {
          id: 'location-6',
          locationUuid: 'location-6',
          localName: 'Other cell',
          key: 'MDI-some-cell',
          prisonId: 'MDI',
        },
        {
          id: 'location-3',
          locationUuid: 'location-3',
          localName: 'place 3',
          key: 'MDI-cell-3',
          prisonId: 'MDI',
        },
        {
          id: 'location-5',
          locationUuid: 'location-5',
          localName: "Prisoner's cell",
          key: 'MDI-cell-5',
          prisonId: 'MDI',
        },
        {
          id: 'location-1',
          locationUuid: 'location-1',
          localName: 'place 1',
          key: 'MDI-place-1',
          prisonId: 'MDI',
        },
        {
          id: 'location-4',
          locationUuid: 'location-4',
          localName: 'place 4',
          key: 'MDI-place-4',
          prisonId: 'MDI',
        },
      ])

      const result = await service.getIncidentLocations('WRI', user)

      expect(result).toEqual([
        {
          agencyId: 'MDI',
          locationUuid: 'location-5',
          locationPrefix: 'MDI-cell-5',
          userDescription: "Prisoner's cell",
        },
        {
          agencyId: 'MDI',
          locationUuid: 'location-6',
          locationPrefix: 'MDI-some-cell',
          userDescription: 'Other cell',
        },
        {
          agencyId: 'MDI',
          locationUuid: 'location-1',
          locationPrefix: 'MDI-place-1',
          userDescription: 'place 1',
        },
        {
          agencyId: 'MDI',
          locationUuid: 'location-2',
          locationPrefix: 'MDI-place-2',
          userDescription: 'place 2',
        },
        {
          agencyId: 'MDI',
          locationUuid: 'location-3',
          locationPrefix: 'MDI-cell-3',
          userDescription: 'place 3',
        },
        {
          agencyId: 'MDI',
          locationUuid: 'location-4',
          locationPrefix: 'MDI-place-4',
          userDescription: 'place 4',
        },
      ])
    })
    it('should sort retrieved locations with only 1 primary location at the begining', async () => {
      getLocations.mockReturnValue([
        {
          id: 'location-2',
          locationUuid: 'location-2',
          localName: 'place 2',
          key: 'MDI-place-2',
          prisonId: 'MDI',
        },
        {
          id: 'location-3',
          locationUuid: 'location-3',
          localName: 'place 3',
          key: 'MDI-cell-3',
          prisonId: 'MDI',
        },
        {
          id: 'location-5',
          locationUuid: 'location-5',
          localName: "Prisoner's cell",
          key: 'MDI-cell-5',
          prisonId: 'MDI',
        },
        {
          id: 'location-1',
          locationUuid: 'location-1',
          localName: 'place 1',
          key: 'MDI-place-1',
          prisonId: 'MDI',
        },
        {
          id: 'location-4',
          locationUuid: 'location-4',
          localName: 'place 4',
          key: 'MDI-place-4',
          prisonId: 'MDI',
        },
      ])

      const result = await service.getIncidentLocations('WRI', user)

      expect(result).toEqual([
        {
          agencyId: 'MDI',
          locationUuid: 'location-5',
          locationPrefix: 'MDI-cell-5',
          userDescription: "Prisoner's cell",
        },
        {
          agencyId: 'MDI',
          locationUuid: 'location-1',
          locationPrefix: 'MDI-place-1',
          userDescription: 'place 1',
        },
        {
          agencyId: 'MDI',
          locationUuid: 'location-2',
          locationPrefix: 'MDI-place-2',
          userDescription: 'place 2',
        },
        {
          agencyId: 'MDI',
          locationUuid: 'location-3',
          locationPrefix: 'MDI-cell-3',
          userDescription: 'place 3',
        },
        {
          agencyId: 'MDI',
          locationUuid: 'location-4',
          locationPrefix: 'MDI-place-4',
          userDescription: 'place 4',
        },
      ])
    })

    it('should sort retrieved locations with zero primary locations at the begining', async () => {
      getLocations.mockReturnValue([
        {
          id: 'location-1',
          locationUuid: 'location-1',
          localName: 'place 1',
          key: 'MDI-place-1',
          prisonId: 'MDI',
        },
        {
          id: 'location-2',
          locationUuid: 'location-2',
          localName: 'place 2',
          key: 'MDI-place-2',
          prisonId: 'MDI',
        },
        {
          id: 'location-3',
          locationUuid: 'location-3',
          localName: 'place 3',
          key: 'MDI-cell-3',
          prisonId: 'MDI',
        },
        {
          id: 'location-4',
          locationUuid: 'location-4',
          localName: 'place 4',
          key: 'MDI-place-4',
          prisonId: 'MDI',
        },
      ])

      const result = await service.getIncidentLocations('WRI', user)

      expect(result).toEqual([
        {
          agencyId: 'MDI',
          locationUuid: 'location-1',
          locationPrefix: 'MDI-place-1',
          userDescription: 'place 1',
        },
        {
          agencyId: 'MDI',
          locationUuid: 'location-2',
          locationPrefix: 'MDI-place-2',
          userDescription: 'place 2',
        },
        {
          agencyId: 'MDI',
          locationUuid: 'location-3',
          locationPrefix: 'MDI-cell-3',
          userDescription: 'place 3',
        },
        {
          agencyId: 'MDI',
          locationUuid: 'location-4',
          locationPrefix: 'MDI-place-4',
          userDescription: 'place 4',
        },
      ])
    })
    it('should sort retrieved locations with zero other locations', async () => {
      getLocations.mockReturnValue([
        { id: 'location-6', locationUuid: 'location-6', localName: 'Other cell' },
        { id: 'location-5', locationUuid: 'location-5', localName: "Prisoner's cell" },
      ])

      const result = await service.getIncidentLocations('WRI', user)

      expect(result).toEqual([
        {
          agencyId: undefined,
          locationUuid: 'location-5',
          locationPrefix: undefined,
          userDescription: "Prisoner's cell",
        },
        {
          agencyId: undefined,
          locationUuid: 'location-6',
          locationPrefix: undefined,
          userDescription: 'Other cell',
        },
      ])
    })

    it('should use token', async () => {
      await service.getIncidentLocations('WRI', user)

      expect(LocationsInsidePrisonApiClient).toHaveBeenCalledWith(token)
    })
  })
  describe('getHearingLocations', () => {
    it('should retrieve locations', async () => {
      getAdjudicationLocations.mockReturnValue([])

      const result = await service.getHearingLocations('MDI', user)

      expect(result).toEqual([])
      expect(getAdjudicationLocations).toHaveBeenCalledWith('MDI')
    })
    it('should assign internalLocationCode as userDescription when userDescription value is absent', async () => {
      getAdjudicationLocations.mockReturnValue([
        { id: 'location-2', key: 'ab', localName: undefined, prisonId: 'MDI' },
        { id: 'location-3', key: 'cd', localName: 'place 3', prisonId: 'MDI' },
        { id: 'location-1', key: 'ef', localName: 'place 1', prisonId: 'MDI' },
        { id: 'location-4', key: 'gh', localName: undefined, prisonId: 'MDI' },
      ])

      const result = await service.getHearingLocations('MDI', user)

      expect(result).toEqual([
        {
          agencyId: 'MDI',
          locationUuid: 'location-2',
          locationPrefix: 'ab',
          userDescription: 'ab',
        },
        {
          agencyId: 'MDI',
          locationUuid: 'location-4',
          locationPrefix: 'gh',
          userDescription: 'gh',
        },
        {
          agencyId: 'MDI',
          locationUuid: 'location-1',
          locationPrefix: 'ef',
          userDescription: 'place 1',
        },
        {
          agencyId: 'MDI',
          locationUuid: 'location-3',
          locationPrefix: 'cd',
          userDescription: 'place 3',
        },
      ])
    })
    it('should sort retrieved locations alphabetically by userDescription', async () => {
      getAdjudicationLocations.mockReturnValue([
        { id: 'location-2', key: 'ab', localName: 'place-2', prisonId: 'MDI' },
        { id: 'location-3', key: 'cd', localName: 'place 3', prisonId: 'MDI' },
        { id: 'location-1', key: 'ef', localName: 'place 1', prisonId: 'MDI' },
        { id: 'location-4', key: 'gh', localName: 'place-4', prisonId: 'MDI' },
      ])

      const result = await service.getHearingLocations('MDI', user)

      expect(result).toEqual([
        {
          agencyId: 'MDI',
          locationUuid: 'location-1',
          locationPrefix: 'ef',
          userDescription: 'place 1',
        },
        {
          agencyId: 'MDI',
          locationUuid: 'location-2',
          locationPrefix: 'ab',
          userDescription: 'place-2',
        },
        {
          agencyId: 'MDI',
          locationUuid: 'location-3',
          locationPrefix: 'cd',
          userDescription: 'place 3',
        },
        {
          agencyId: 'MDI',
          locationUuid: 'location-4',
          locationPrefix: 'gh',
          userDescription: 'place-4',
        },
      ])
    })
    it('should use token', async () => {
      await service.getIncidentLocations('WRI', user)

      expect(LocationsInsidePrisonApiClient).toHaveBeenCalledWith(token)
    })
  })

  describe('getLocationsForUser', () => {
    it('lists the wings of the user’s active caseload by name, with the prison in front of each prefix', async () => {
      getResidentialFirstLevel.mockResolvedValue([
        { locationId: 'wing-s', locationCode: 'S', localName: 'Saxon Wing' },
        { locationId: 'wing-a', locationCode: 'A', localName: 'Anglia Wing' },
        { locationId: 'wing-h', locationCode: 'H' },
        { locationId: 'wing-10', locationCode: '10', localName: 'Houseblock 10' },
        { locationId: 'wing-2', locationCode: '2', localName: 'Houseblock 2' },
      ])

      const result = await service.getLocationsForUser({ ...user, meta: { caseLoadId: 'GMI' } } as typeof user)

      expect(getResidentialFirstLevel).toHaveBeenCalledWith('GMI')
      expect(LocationsInsidePrisonApiClient).toHaveBeenCalledWith(token)
      expect(result).toEqual([
        { locationUuid: 'wing-a', locationPrefix: 'GMI-A', userDescription: 'Anglia Wing', agencyId: 'GMI' },
        { locationUuid: 'wing-h', locationPrefix: 'GMI-H', userDescription: 'H', agencyId: 'GMI' },
        { locationUuid: 'wing-2', locationPrefix: 'GMI-2', userDescription: 'Houseblock 2', agencyId: 'GMI' },
        { locationUuid: 'wing-10', locationPrefix: 'GMI-10', userDescription: 'Houseblock 10', agencyId: 'GMI' },
        { locationUuid: 'wing-s', locationPrefix: 'GMI-S', userDescription: 'Saxon Wing', agencyId: 'GMI' },
      ])
    })

    it('lists no wings for a user with no active caseload', async () => {
      const result = await service.getLocationsForUser({ ...user, meta: undefined, activeCaseLoadId: undefined })

      expect(result).toEqual([])
      expect(getResidentialFirstLevel).not.toHaveBeenCalled()
    })

    it('lists no wings for the Central Admin caseload, which is not a prison', async () => {
      const result = await service.getLocationsForUser({ ...user, meta: { caseLoadId: 'CADM_I' } } as typeof user)

      expect(result).toEqual([])
      expect(getResidentialFirstLevel).not.toHaveBeenCalled()
    })
  })
})
