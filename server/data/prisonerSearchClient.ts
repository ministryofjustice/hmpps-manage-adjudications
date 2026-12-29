import { plainToClass } from 'class-transformer'
import config from '../config'
import RestClient from './restClient'
import PrisonerSearchResult from './prisonerSearchResult'
import PrisonerResult from './prisonerResult'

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
}
