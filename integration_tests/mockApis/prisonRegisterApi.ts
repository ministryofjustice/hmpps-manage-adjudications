import type { SuperAgentRequest } from 'superagent'

import { stubFor } from './wiremock'
import { Agency } from '../../server/data/PrisonLocationResult'
import { PrisonName } from '../../server/data/prisonRegisterApi'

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
 * Stub getting the names of all prisons
 */
const stubPrisonRegisterPrisonNames = (prisonNames: PrisonName[]): SuperAgentRequest =>
  stubFor({
    request: {
      method: 'GET',
      urlPath: '/prisonRegisterApi/prisons/names',
    },
    response: {
      status: 200,
      headers: { 'Content-Type': 'application/json;charset=UTF-8' },
      jsonBody: prisonNames,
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
  stubPrisonRegisterPrisonNames,
  stubPrisonRegisterApiPing,
}
