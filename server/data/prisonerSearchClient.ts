import { plainToClass } from 'class-transformer'
import config from '../config'
import RestClient from './restClient'
import PrisonerSearchResult from './prisonerSearchResult'
import PrisonerResult from './prisonerResult'
import PrisonerSimpleResult from './prisonerSimpleResult'

export interface PrisonerSearchByPrisonerNumber {
  prisonerIdentifier: string
  prisonIds?: string[]
  includeAliases?: boolean
}

export interface PrisonerSearchByName {
  firstName: string
  lastName: string
  prisonIds?: string[]
  includeAliases?: boolean
}

type PrisonerSearchRequest = PrisonerSearchByPrisonerNumber | PrisonerSearchByName

export const toPrisonerResult = (prisoner: PrisonerSearchResult): PrisonerResult => ({
  offenderNo: prisoner.prisonerNumber,
  firstName: prisoner.firstName,
  lastName: prisoner.lastName,
  agencyId: prisoner.prisonId,
  assignedLivingUnit: {
    agencyId: prisoner.prisonId,
    agencyName: prisoner.prisonName,
    description: prisoner.cellLocation,
  },
  bookingId: prisoner.bookingId ? Number(prisoner.bookingId) : undefined,
  dateOfBirth: prisoner.dateOfBirth,
  physicalAttributes: { gender: prisoner.gender },
  // The date set by hand in NOMIS if there is one, otherwise the calculated date. Prison API gave only the calculated date
  sentenceDetail: { nonParoleDate: prisoner.nonParoleDate },
})

export const toPrisonerSimpleResult = (prisoner: PrisonerSearchResult): PrisonerSimpleResult => ({
  offenderNo: prisoner.prisonerNumber,
  firstName: prisoner.firstName,
  lastName: prisoner.lastName,
  // Prison API gave the cell with the prison in front, as the wing filters expect (MDI-1-2-015, MDI-RECP)
  assignedLivingUnitDesc:
    prisoner.prisonId && prisoner.cellLocation ? `${prisoner.prisonId}-${prisoner.cellLocation}` : undefined,
  agencyId: prisoner.prisonId,
})

/** The only fields toPrisonerSimpleResult uses, so that Prisoner Search does not send the whole record */
const prisonerSimpleResultFields = ['prisonerNumber', 'firstName', 'lastName', 'prisonId', 'cellLocation']

/** Prisoner Search takes at most this many prisoner numbers in one request */
const prisonerNumbersPerRequest = 1000

export default class PrisonerSearchClient {
  restClient: RestClient

  constructor(token: string) {
    this.restClient = new RestClient('Prisoner Search', config.apis.prisonerSearch, token)
  }

  async search(searchRequest: PrisonerSearchRequest): Promise<PrisonerSearchResult[]> {
    const results = await this.restClient.post<PrisonerSearchResult[]>({
      path: `/prisoner-search/match-prisoners`,
      data: {
        includeAliases: false,
        ...searchRequest,
      },
    })

    return results.map(result => plainToClass(PrisonerSearchResult, result, { excludeExtraneousValues: true }))
  }

  async getPrisonerDetails(prisonerNumber: string): Promise<PrisonerSearchResult> {
    return this.restClient.get<PrisonerSearchResult>({
      path: `/prisoner/${prisonerNumber}`,
    })
  }

  async getPrisoner(prisonerNumber: string): Promise<PrisonerResult> {
    return toPrisonerResult(await this.getPrisonerDetails(prisonerNumber))
  }

  /** The prisoners with these numbers, in no particular order. Numbers that are not found are left out */
  async getPrisoners(prisonerNumbers: string[]): Promise<PrisonerSimpleResult[]> {
    const uniquePrisonerNumbers = Array.from(new Set(prisonerNumbers))
    const requests = []
    for (let start = 0; start < uniquePrisonerNumbers.length; start += prisonerNumbersPerRequest) {
      requests.push(
        this.restClient.post<PrisonerSearchResult[]>({
          path: `/prisoner-search/prisoner-numbers?responseFields=${prisonerSimpleResultFields.join(',')}`,
          data: { prisonerNumbers: uniquePrisonerNumbers.slice(start, start + prisonerNumbersPerRequest) },
        }),
      )
    }
    return (await Promise.all(requests)).flat().map(toPrisonerSimpleResult)
  }
}
