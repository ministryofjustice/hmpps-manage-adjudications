import { SuperAgentRequest } from 'superagent'
import { stubFor } from './wiremock'

const stubPing = (status = 200): SuperAgentRequest =>
  stubFor({
    request: {
      method: 'GET',
      urlPattern: '/permissionsApi/health/ping',
    },
    response: {
      status,
      headers: { 'Content-Type': 'application/json;charset=UTF-8' },
      jsonBody: { status: 'UP' },
    },
  })

const stubCheckHighProfilePrisoners = ({
  prisonerNumbersToCheck,
  highProfilePrisoners = [],
  status = 200,
}: {
  prisonerNumbersToCheck?: string[]
  highProfilePrisoners?: string[]
  status?: number
} = {}): SuperAgentRequest =>
  stubFor({
    request: {
      method: 'POST',
      urlPattern: '/permissionsApi/api/high-profile-prisoners',
      ...(prisonerNumbersToCheck && { bodyPatterns: [{ equalToJson: { prisonerNumbersToCheck } }] }),
    },
    response: {
      status,
      headers: { 'Content-Type': 'application/json;charset=UTF-8' },
      jsonBody: { highProfilePrisoners },
    },
  })

export default {
  stubPing,
  stubCheckHighProfilePrisoners,
}
