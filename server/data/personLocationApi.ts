import { asSystem, RestClient } from '@ministryofjustice/hmpps-rest-client'

import logger from '../../logger'
import config from '../config'

export interface TimelineStay {
  prison: { code: string }
  arrival: { at: string; reason: string }
  /** Not present if the person is still at this prison */
  departure?: { at: string; reason: string }
}

/** A period in custody, with the prisons stayed at in chronological order */
export interface TimelinePeriod {
  commencedAt: string
  /** Not present if the person is still in custody */
  concludedAt?: string
  stays: TimelineStay[]
}

export class PersonLocationApi extends RestClient {
  constructor(systemToken: string) {
    super('Person Location API', config.apis.personLocation, logger, {
      getToken: async () => systemToken,
    })
  }

  /**
   * All of a prisoner's periods in custody in chronological order. Empty if there are none.
   * Not retried, as pages work without this and should not be held up
   */
  async getPeriodsInCustody(prisonerNumber: string): Promise<TimelinePeriod[]> {
    const { periods } = await this.get<{ periods: TimelinePeriod[] }>(
      { path: `/integrations/people/${encodeURIComponent(prisonerNumber)}/timeline`, retries: 0 },
      asSystem(),
    )
    return periods
  }
}
