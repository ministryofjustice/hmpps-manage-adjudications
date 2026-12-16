import type { PermissionsService } from '@ministryofjustice/hmpps-prison-permissions-lib'
import config from '../config'
import logger from '../../logger'
import type { User } from '../data/hmppsManageUsersClient'

export const RESTRICTED = 'Restricted'

interface PrisonerWithPrison {
  prisonerNumber: string
  prisonId?: string
}

// Same rule as isHighProfilePrisonerMiddleware in hmpps-prison-permissions-lib: a prisoner who is being
// transferred (TRN) or has left prison (OUT) is not treated as being outside the user's caseloads.
const isInPrisonOutsideCaseloads = ({ prisonId }: PrisonerWithPrison, user: User): boolean =>
  Boolean(prisonId) &&
  !['TRN', 'OUT'].includes(prisonId) &&
  !user.caseLoads?.some(caseLoad => caseLoad.caseLoadId === prisonId)

export default class HighProfilePrisonerService {
  constructor(private readonly permissionsService: PermissionsService) {}

  /**
   * Returns the numbers of the given prisoners whose location, prison and photo must be hidden from the user:
   * high-profile prisoners held in a prison outside the user's caseloads.
   *
   * If the check fails, every prisoner outside the user's caseloads is treated as restricted, so that a
   * fault cannot reveal where a high-profile prisoner is held.
   */
  async getRestrictedPrisonerNumbers(prisoners: PrisonerWithPrison[], user: User): Promise<Set<string>> {
    if (!config.features.highProfilePrisonersEnabled) return new Set()

    const prisonerNumbers = prisoners
      .filter(prisoner => isInPrisonOutsideCaseloads(prisoner, user))
      .map(prisoner => prisoner.prisonerNumber)
    if (!prisonerNumbers.length) return new Set()

    try {
      return await this.permissionsService.checkHighProfilePrisonerStatuses(prisonerNumbers)
    } catch (error) {
      logger.error(error, 'High-profile prisoner check failed: hiding details of all prisoners outside caseloads')
      return new Set(prisonerNumbers)
    }
  }

  /** Whether the location, prison and photo of one prisoner must be hidden from the user */
  async isRestricted(prisoner: PrisonerWithPrison, user: User): Promise<boolean> {
    return (await this.getRestrictedPrisonerNumbers([prisoner], user)).size > 0
  }
}
