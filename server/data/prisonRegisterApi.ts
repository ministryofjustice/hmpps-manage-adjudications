import { asSystem, RestClient } from '@ministryofjustice/hmpps-rest-client'

import logger from '../../logger'
import config from '../config'
import { Agency } from './PrisonLocationResult'

export interface PrisonName {
  prisonId: string
  prisonName: string
}

export class PrisonRegisterApi extends RestClient {
  constructor(systemToken: string) {
    super('Prison Register API', config.apis.prisonRegister, logger, {
      getToken: async () => systemToken,
    })
  }

  /** Look up agency details of any type, active or not (can be a prison, a PECS region, etc) */
  async getAgency(agencyId: string): Promise<Agency> {
    return this.get<Agency>(
      {
        path: `/api/agencies/${encodeURIComponent(agencyId)}`,
      },
      asSystem(),
    )
  }

  /** The names of all prisons, including those that have closed */
  async getPrisonNames(): Promise<PrisonName[]> {
    return this.get<PrisonName[]>({ path: '/prisons/names' }, asSystem())
  }
}
