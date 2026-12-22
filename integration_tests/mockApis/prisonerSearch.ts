import { SuperAgentRequest } from 'superagent'
import { stubFor } from './wiremock'

const stubPing = (status = 200): SuperAgentRequest =>
  stubFor({
    request: {
      method: 'GET',
      urlPattern: '/search/health/ping',
    },
    response: {
      status,
      headers: { 'Content-Type': 'application/json;charset=UTF-8' },
      jsonBody: { status: 'UP' },
    },
  })

const stubSearch = ({ query, results }: Record<string, unknown>): SuperAgentRequest =>
  stubFor({
    request: {
      method: 'POST',
      urlPattern: '/search/prisoner-search/match-prisoners',
      ...((query && { bodyPatterns: [{ equalToJson: query }] }) || {}),
    },
    response: {
      status: 200,
      headers: {
        'Content-Type': 'application/json;charset=UTF-8',
      },
      jsonBody: results,
    },
  })

const stubSearchPrisonerDetails = ({ prisonerNumber, status = 200 }): SuperAgentRequest =>
  stubFor({
    request: {
      method: 'GET',
      urlPattern: `/search/prisoner/${prisonerNumber}`,
    },
    response: {
      status,
      headers: {
        'Content-Type': 'application/json;charset=UTF-8',
      },
      jsonBody: {
        prisonerNumber,
      },
    },
  })

// The hmpps-prison-permissions-lib guard looks up the prisoner in prisoner-search (GET /prisoner/{n})
// using a system token and only reads prisonId / restrictedPatient to decide access, so a catch-all
// stub returning a prisoner inside the user's caseload (MDI) is enough to let the guarded pages load.
const stubGetPrisonerPermissionDetails = ({ prisonId = 'MDI', restrictedPatient = false } = {}): SuperAgentRequest =>
  stubFor({
    request: {
      method: 'GET',
      urlPathPattern: '/search/prisoner/[A-Za-z0-9]+',
    },
    response: {
      status: 200,
      headers: { 'Content-Type': 'application/json;charset=UTF-8' },
      jsonBody: { prisonId, restrictedPatient },
    },
  })

// Specs describe the prisoner as Prison API did (offenderNo, assignedLivingUnit, physicalAttributes...), which is
// still the shape the service uses. This answers Prisoner Search's GET /prisoner/{n} with the same details.
// It takes priority over the catch-all above, and it also gives the permissions guard a prisoner in MDI unless
// the spec says otherwise.
type PrisonerDetails = {
  offenderNo?: string
  bookingId?: number
  firstName?: string
  lastName?: string
  dateOfBirth?: string
  language?: string
  agencyId?: string
  assignedLivingUnit?: { agencyId?: string; agencyName?: string; description?: string }
  physicalAttributes?: { gender?: string }
  sentenceDetail?: { nonParoleDate?: string }
}

const stubGetPrisonerDetails = ({
  prisonerNumber,
  response = {},
}: {
  prisonerNumber: string
  response: PrisonerDetails
}): SuperAgentRequest =>
  stubFor({
    priority: 1,
    request: {
      method: 'GET',
      urlPath: `/search/prisoner/${prisonerNumber}`,
    },
    response: {
      status: 200,
      headers: { 'Content-Type': 'application/json;charset=UTF-8' },
      jsonBody: {
        prisonerNumber: response.offenderNo ?? prisonerNumber,
        bookingId: response.bookingId === undefined ? undefined : String(response.bookingId),
        firstName: response.firstName,
        lastName: response.lastName,
        dateOfBirth: response.dateOfBirth,
        language: response.language,
        gender: response.physicalAttributes?.gender,
        prisonId: response.agencyId ?? response.assignedLivingUnit?.agencyId ?? 'MDI',
        prisonName: response.assignedLivingUnit?.agencyName,
        cellLocation: response.assignedLivingUnit?.description,
        nonParoleDate: response.sentenceDetail?.nonParoleDate,
        restrictedPatient: false,
      },
    },
  })

export default {
  stubPing,
  stubSearch,
  stubSearchPrisonerDetails,
  stubGetPrisonerPermissionDetails,
  stubGetPrisonerDetails,
}
