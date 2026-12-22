import { Expose } from 'class-transformer'

type AssignedLivingUnit = {
  agencyId: string
  locationId?: number
  description: string
  agencyName: string
}

type PhysicalAttributes = {
  gender: string
}

type SentenceDetail = {
  nonParoleDate: string
}

// The prisoner as the rest of the service uses it. The shape is Prison API's; the data comes from Prisoner Search
// (see toPrisonerResult in prisonerSearchClient.ts)
export default class PrisonerResult {
  @Expose()
  offenderNo: string

  @Expose()
  firstName: string

  @Expose()
  lastName: string

  @Expose()
  assignedLivingUnit: AssignedLivingUnit

  @Expose()
  assignedLivingUnitDesc?: string

  @Expose()
  categoryCode?: string

  @Expose()
  language: string

  @Expose()
  dateOfBirth: string

  @Expose()
  bookingId: number

  @Expose()
  physicalAttributes: PhysicalAttributes

  @Expose()
  agencyId: string

  @Expose()
  sentenceDetail?: SentenceDetail
}
