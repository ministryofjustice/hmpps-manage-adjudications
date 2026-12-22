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

// WireMock picks the highest priority (lowest number), then the newest stub. A bare "this prisoner exists" answer
// must not replace a prisoner's full details from stubGetPrisonerDetails (default priority 5), but a not-found must
const stubSearchPrisonerDetails = ({ prisonerNumber, status = 200 }): SuperAgentRequest =>
  stubFor({
    priority: status === 200 ? 9 : 5,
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
    // the lowest, so any stub for a named prisoner wins
    priority: 10,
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
// The permissions guard reads the same record, so the prisoner is in MDI unless the spec says otherwise.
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

type BatchPrisonerDetails = {
  offenderNo: string
  firstName?: string
  lastName?: string
  assignedLivingUnitDesc?: string
  agencyId?: string
}

// The specs give prisoners in Prison API's shape, where the cell has the prison in front (MDI-1-001). Prisoner Search
// gives the prison and the cell separately, so this splits them to answer the Prisoner Search bulk lookup
const toPrisonerSearchPrisoner = ({
  offenderNo,
  firstName,
  lastName,
  assignedLivingUnitDesc,
  agencyId,
}: BatchPrisonerDetails) => {
  const prisonId = agencyId ?? assignedLivingUnitDesc?.split('-')[0]
  const cellLocation = assignedLivingUnitDesc?.startsWith(`${prisonId}-`)
    ? assignedLivingUnitDesc.slice(prisonId.length + 1)
    : assignedLivingUnitDesc
  return { prisonerNumber: offenderNo, firstName, lastName, prisonId, cellLocation }
}

const stubGetBatchPrisonerDetails = (response: BatchPrisonerDetails[] = []): SuperAgentRequest =>
  stubFor({
    request: { method: 'POST', urlPath: '/search/prisoner-search/prisoner-numbers' },
    response: {
      status: 200,
      headers: { 'Content-Type': 'application/json;charset=UTF-8' },
      jsonBody: response.map(toPrisonerSearchPrisoner),
    },
  })

const stubGetPrisonerDetails = ({
  prisonerNumber,
  response = {},
}: {
  prisonerNumber: string
  response: PrisonerDetails
}): Promise<unknown> =>
  Promise.all([
    // the DIS forms still read the preferred spoken language from Prison API (IR-2097)
    stubFor({
      request: { method: 'GET', url: `/prisonApi/api/offenders/${prisonerNumber}` },
      response: {
        status: 200,
        headers: { 'Content-Type': 'application/json;charset=UTF-8' },
        jsonBody: { offenderNo: response.offenderNo ?? prisonerNumber, language: response.language },
      },
    }),
    stubFor({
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
          gender: response.physicalAttributes?.gender,
          prisonId: response.agencyId ?? response.assignedLivingUnit?.agencyId ?? 'MDI',
          prisonName: response.assignedLivingUnit?.agencyName,
          cellLocation: response.assignedLivingUnit?.description,
          nonParoleDate: response.sentenceDetail?.nonParoleDate,
          restrictedPatient: false,
        },
      },
    }),
  ])

export default {
  stubPing,
  stubSearch,
  stubSearchPrisonerDetails,
  stubGetPrisonerPermissionDetails,
  stubGetPrisonerDetails,
  stubGetBatchPrisonerDetails,
}
