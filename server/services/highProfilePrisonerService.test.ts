import type { PermissionsService } from '@ministryofjustice/hmpps-prison-permissions-lib'
import HighProfilePrisonerService from './highProfilePrisonerService'
import config from '../config'
import type { PrisonCaseLoad, User } from '../data/hmppsManageUsersClient'

const checkHighProfilePrisonerStatuses = jest.fn()
const permissionsService = { checkHighProfilePrisonerStatuses } as unknown as PermissionsService

const caseLoad = (caseLoadId: string) => ({ caseLoadId }) as PrisonCaseLoad
const user = { username: 'user1', caseLoads: [caseLoad('MDI'), caseLoad('LEI')] } as User

const inActiveCaseload = { prisonerNumber: 'A1111AA', prisonId: 'MDI' }
const inOtherCaseload = { prisonerNumber: 'A2222AA', prisonId: 'LEI' }
const outsideCaseloads = { prisonerNumber: 'A3333AA', prisonId: 'BXI' }
const alsoOutsideCaseloads = { prisonerNumber: 'A4444AA', prisonId: 'WWI' }
const beingTransferred = { prisonerNumber: 'A5555AA', prisonId: 'TRN' }
const released = { prisonerNumber: 'A6666AA', prisonId: 'OUT' }
const withoutPrison = { prisonerNumber: 'A7777AA' }

describe('HighProfilePrisonerService', () => {
  const service = new HighProfilePrisonerService(permissionsService)
  const wasEnabled = config.features.highProfilePrisonersEnabled

  beforeEach(() => {
    config.features.highProfilePrisonersEnabled = true
    checkHighProfilePrisonerStatuses.mockResolvedValue(new Set())
  })

  afterEach(() => {
    config.features.highProfilePrisonersEnabled = wasEnabled
    jest.resetAllMocks()
  })

  it('returns only the high-profile prisoners held outside the user’s caseloads', async () => {
    checkHighProfilePrisonerStatuses.mockResolvedValue(new Set(['A3333AA']))

    const result = await service.getRestrictedPrisonerNumbers([outsideCaseloads, alsoOutsideCaseloads], user)

    expect(result).toEqual(new Set(['A3333AA']))
  })

  it('only checks prisoners held in a prison outside the user’s caseloads', async () => {
    await service.getRestrictedPrisonerNumbers(
      [inActiveCaseload, inOtherCaseload, outsideCaseloads, beingTransferred, released, withoutPrison],
      user,
    )

    expect(checkHighProfilePrisonerStatuses).toHaveBeenCalledTimes(1)
    expect(checkHighProfilePrisonerStatuses).toHaveBeenCalledWith(['A3333AA'])
  })

  it('does not call the Permissions API when every prisoner is in the user’s caseloads', async () => {
    const result = await service.getRestrictedPrisonerNumbers([inActiveCaseload, inOtherCaseload], user)

    expect(result).toEqual(new Set())
    expect(checkHighProfilePrisonerStatuses).not.toHaveBeenCalled()
  })

  it('checks every prisoner held in a prison when the user’s caseloads are not known', async () => {
    await service.getRestrictedPrisonerNumbers([inActiveCaseload, outsideCaseloads], { username: 'user1' } as User)

    expect(checkHighProfilePrisonerStatuses).toHaveBeenCalledWith(['A1111AA', 'A3333AA'])
  })

  it('restricts every prisoner outside the user’s caseloads when the check fails', async () => {
    checkHighProfilePrisonerStatuses.mockRejectedValue(new Error('Permissions API unavailable'))

    const result = await service.getRestrictedPrisonerNumbers(
      [inActiveCaseload, outsideCaseloads, alsoOutsideCaseloads, released],
      user,
    )

    expect(result).toEqual(new Set(['A3333AA', 'A4444AA']))
  })

  it('restricts nobody while the check is switched off', async () => {
    config.features.highProfilePrisonersEnabled = false

    const result = await service.getRestrictedPrisonerNumbers([outsideCaseloads], user)

    expect(result).toEqual(new Set())
    expect(checkHighProfilePrisonerStatuses).not.toHaveBeenCalled()
  })

  describe('isRestricted', () => {
    it('is true for a high-profile prisoner outside the user’s caseloads', async () => {
      checkHighProfilePrisonerStatuses.mockResolvedValue(new Set(['A3333AA']))

      expect(await service.isRestricted(outsideCaseloads, user)).toBe(true)
      expect(checkHighProfilePrisonerStatuses).toHaveBeenCalledWith(['A3333AA'])
    })

    it('is false for any other prisoner outside the user’s caseloads', async () => {
      expect(await service.isRestricted(outsideCaseloads, user)).toBe(false)
    })

    it('is true for a prisoner outside the user’s caseloads when the check fails', async () => {
      checkHighProfilePrisonerStatuses.mockRejectedValue(new Error('Permissions API unavailable'))

      expect(await service.isRestricted(outsideCaseloads, user)).toBe(true)
    })
  })
})
