import { asSystem, RestClient } from '@ministryofjustice/hmpps-rest-client'

import logger from '../../logger'
import config from '../config'
import { errorResponseStatusMatches } from '../utils/utils'
import { Agency } from './PrisonLocationResult'

export class PrisonRegisterApi extends RestClient {
  constructor(systemToken: string) {
    super('Prison Register API', config.apis.prisonRegister, logger, {
      getToken: async () => systemToken,
    })
  }

  /** Look up agency details of any type, active or not (can be a prison, a PECS region, etc) */
  async getAgency(agencyId: string): Promise<Agency | null> {
    try {
      return await this.get<Agency>(
        {
          path: `/api/agencies/${encodeURIComponent(agencyId)}`,
        },
        asSystem(),
      )
    } catch (error) {
      if (errorResponseStatusMatches(error, 404)) {
        // return null if not found
        return null
      }
      throw error
    }
  }
}
