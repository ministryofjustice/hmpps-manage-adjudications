import type { SuperAgentRequest } from 'superagent'

import { stubFor } from './wiremock'
import { Agency } from '../../server/data/PrisonLocationResult'

/**
 * Stub getting details for an agency
 */
const stubPrisonRegisterMockAgency = ({
  agencyId,
  response,
}: {
  agencyId: string
  response: Agency
}): SuperAgentRequest =>
  stubFor({
    request: {
      method: 'GET',
      urlPath: `/prisonRegisterApi/api/agencies/${agencyId}`,
    },
    response: {
      status: 200,
      headers: { 'Content-Type': 'application/json;charset=UTF-8' },
      jsonBody: response,
    },
  })

/**
 * Health check
 */
const stubPrisonRegisterApiPing = (): SuperAgentRequest =>
  stubFor({
    request: {
      method: 'GET',
      urlPath: '/prisonRegisterApi/health/ping',
    },
    response: {
      status: 200,
    },
  })

export default {
  stubPrisonRegisterMockAgency,
  stubPrisonRegisterApiPing,
}
