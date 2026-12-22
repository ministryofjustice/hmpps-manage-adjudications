import { Expose } from 'class-transformer'
import { Alert } from '../utils/alertHelper'

type CurrentIncentiveLevel = {
  code: string
  description: string
}
type CurrentIncentive = {
  level: CurrentIncentiveLevel
  dateTime: string
  nextReviewDate: string
}

export default class PrisonerSearchResult {
  @Expose()
  prisonerNumber: string

  @Expose()
  firstName: string

  @Expose()
  lastName: string

  @Expose()
  prisonId: string

  @Expose()
  prisonName: string

  @Expose()
  cellLocation: string

  @Expose()
  gender: string

  /** The latest NOMIS booking, as a string. Reports still record it until IR-2235 */
  @Expose()
  bookingId?: string

  @Expose()
  dateOfBirth?: string

  /** The prisoner's main language, as a description such as "English" */
  @Expose()
  language?: string

  @Expose()
  nonParoleDate?: string

  @Expose()
  currentIncentive?: CurrentIncentive

  @Expose()
  automaticReleaseDate?: string

  @Expose()
  conditionalReleaseDate?: string

  @Expose()
  sentenceStartDate?: string

  @Expose()
  alerts?: Alert[]
}
