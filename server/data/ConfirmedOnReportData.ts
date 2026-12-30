import { RESTRICTED } from '../utils/utils'
import { PunishmentDataWithSchedule } from './PunishmentResult'

export type ConfirmedOnReportData = {
  reportExpirationDateTime: string
  prisonerFirstName: string
  prisonerLastName: string
  prisonerNumber: string
  statement: string
  incidentAgencyName: string
  incidentLocationName: string
  reportingOfficer: string
  prisonerAgencyName: string
  prisonerLivingUnitName: string
  incidentDate: string
  prisonerNeurodiversities?: Array<string>
  createdDateTime: string
  isYouthOffender: boolean
  prisonName?: string
  nonParoleDate?: string
  bookingId?: number
}

export type PrisonerLanguagesData = {
  prisonerPreferredNonEnglishLanguage: string | null
  prisonerOtherLanguages: Array<string>
}

export type ConfirmedOnReportChangedData = {
  reportExpirationDateTime: string
  prisonerFirstName: string
  prisonerLastName: string
  prisonerNumber: string
  reporter?: string
}

export type DIS7Data = {
  reportExpirationDateTime: string
  prisonerFirstName: string
  prisonerLastName: string
  prisonerNumber: string
  statement: string
  incidentAgencyName: string
  incidentLocationName: string
  prisonerAgencyName: string
  prisonerLivingUnitName: string
  incidentDate: string
  createdDateTime: string
  isYouthOffender: boolean
  prisonName?: string
  adjudicatorType: string
  ccPunishmentAwarded: boolean
  adaGiven: boolean
  lastHearingDate: string
  adjudicatorName: string
  damagesAmount: number
  cautionGiven: boolean
  punishments: PunishmentDataWithSchedule[]
  suspendedPunishments: PunishmentDataWithSchedule[]
  suspendedPunishmentsPresent: boolean
  rehabActivitiesPresent: boolean
}

/** The prisoner's current prison and cell, as printed on the DIS forms */
export const getPrisonerLocationDescription = ({
  prisonerAgencyName,
  prisonerLivingUnitName,
}: Pick<ConfirmedOnReportData, 'prisonerAgencyName' | 'prisonerLivingUnitName'>): string =>
  prisonerAgencyName === RESTRICTED ? RESTRICTED : `${prisonerAgencyName} - ${prisonerLivingUnitName || 'Unknown'}`
