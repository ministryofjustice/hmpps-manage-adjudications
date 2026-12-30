import moment from 'moment'
import {
  ConfirmedOnReportChangedData,
  ConfirmedOnReportData,
  DIS7Data,
  PrisonerLanguagesData,
} from '../data/ConfirmedOnReportData'
import HmppsAuthClient from '../data/hmppsAuthClient'
import PrisonApiClient from '../data/prisonApiClient'
import PrisonerSearchClient from '../data/prisonerSearchClient'
import { CommunicationNeedsApi } from '../data/communicationNeedsApi'
import ManageAdjudicationsSystemTokensClient, {
  AgencyReportCounts,
  Dis5AdjudicationsAndMoneyPrintSupport,
} from '../data/manageAdjudicationsSystemTokensClient'
import { PersonLocationApi, TimelinePeriod } from '../data/personLocationApi'
import { PrisonName, PrisonRegisterApi } from '../data/prisonRegisterApi'
import CuriousApiService from './curiousApiService'
import {
  AdjudicationHistoryFilter,
  AwardedPunishmentsAndDamages,
  ConfirmIssueInfo,
  FormattedDisIssue,
  IssueStatus,
  ReportedAdjudication,
  ReportedAdjudicationDISFormFilter,
  ReportedAdjudicationEnhanced,
  ReportedAdjudicationEnhancedWithIssuingDetails,
  ReportedAdjudicationFilter,
  ReportedAdjudicationResult,
  ReportedAdjudicationsResult,
  ReportedAdjudicationStatus,
  reportedAdjudicationStatusDisplayName,
  ScheduledHearing,
} from '../data/ReportedAdjudicationResult'
import { ApiPageRequest, ApiPageResponse } from '../data/ApiData'
import {
  convertToTitleCase,
  formatLocation,
  formatName,
  formatReportingOfficer,
  formatTimestampTo,
  formatTimestampToDate,
  getDate,
  getEvidenceCategory,
  getFormattedOfficerName,
  getTime,
  hasAnyRole,
  NOT_IN_PRISON_NAMES,
  RESTRICTED,
} from '../utils/utils'
import { Location, LocationUuid } from '../data/PrisonLocationResult'
import {
  DamageDetails,
  DraftAdjudication,
  EvidenceDetails,
  PrisonerReport,
  WitnessDetails,
} from '../data/DraftAdjudicationResult'
import LocationService from './locationService'
import { ReviewStatus } from '../routes/adjudicationForReport/prisonerReport/prisonerReportReviewValidation'
import { PrisonerResultSummary } from './placeOnReportService'
import PrisonerResult from '../data/prisonerResult'
import PrisonerSimpleResult from '../data/prisonerSimpleResult'
import { alertFlagLabels, AlertFlags } from '../utils/alertHelper'
import AlertApiClient, { Alert } from '../data/alertApiClient'
import {
  HearingDetails,
  HearingDetailsHistory,
  HearingOutcomeCode,
  OutcomeCode,
  OutcomeDetailsHistory,
  OutcomeHistory,
  ReferralOutcomeCode,
} from '../data/HearingAndOutcomeResult'
import adjudicationUrls from '../utils/urlGenerator'
import HmppsManageUsersClient, { User } from '../data/hmppsManageUsersClient'
import ManageAdjudicationsUserTokensClient from '../data/manageAdjudicationsUserTokensClient'
import {
  AwardedPunishmentsAndDamagesFilter,
  TransferredAdjudicationFilter,
  selectedAgenciesIn,
} from '../utils/adjudicationFilterHelper'
import { PunishmentType } from '../data/PunishmentResult'
import { EstablishmentInformation } from '../@types/template'
import { AdjudicationHistoryBookingType } from '../data/AdjudicationHistoryData'
import UserService from './userService'
import HighProfilePrisonerService, { isPrisonOutsideCaseloads } from './highProfilePrisonerService'
import logger from '../../logger'

function getNonEnglishLanguage(primaryLanguage: string): string {
  if (!primaryLanguage || primaryLanguage === 'English') {
    return null
  }
  return primaryLanguage
}

export type ConvertedEvidence = {
  photoVideo: EvidenceDetails[]
  baggedAndTagged: EvidenceDetails[]
  other: EvidenceDetails[]
}

interface OffenderBannerInfo {
  movementDate: string
  toAgencyDescription: string
  prisonerName: string
  /** Where the prisoner is now, which may not be the prison they moved to */
  currentPrisonId?: string
}

export type PrisonsForHistory = {
  /** Every prison, for prison names and for searching all prisons */
  allPrisons: EstablishmentInformation[]
  /** Where the prisoner has been in their latest period in custody, to offer in the filter */
  prisonsInLatestPeriod: EstablishmentInformation[]
  /** False when Prison Register or Person Location could not be reached, so allPrisons may be missing some */
  complete: boolean
}

export default class ReportedAdjudicationsService {
  constructor(
    private readonly hmppsAuthClient: HmppsAuthClient,
    private readonly hmppsManageUsersClient: HmppsManageUsersClient,
    private readonly curiousApiService: CuriousApiService,
    private readonly locationService: LocationService,
    private readonly userService: UserService,
    // Optional only so that tests which mock this service need not pass it. The calls below are not
    // optional, so a restricted location can never be shown because this was left out
    private readonly highProfilePrisonerService?: HighProfilePrisonerService,
  ) {}

  async getReportedAdjudicationDetails(
    chargeNumber: string,
    user: User,
    activeCaseLoadId: string = user.meta.caseLoadId,
  ): Promise<ReportedAdjudicationResult> {
    const token = await this.hmppsAuthClient.getSystemClientToken(user.username)
    return new ManageAdjudicationsSystemTokensClient(token, user, activeCaseLoadId).getReportedAdjudication(
      chargeNumber,
    )
  }

  async getReviewDetails(reportedAdjudication: ReportedAdjudication, user: User) {
    if (reportedAdjudication.status === ReportedAdjudicationStatus.AWAITING_REVIEW)
      return { reviewStatus: reportedAdjudicationStatusDisplayName(reportedAdjudication.status) }

    const reviewingOfficer =
      reportedAdjudication.reviewedByUserId &&
      (await this.hmppsManageUsersClient.getUserFromUsername(reportedAdjudication.reviewedByUserId, user.token))

    const getReasonTitle = (status: ReportedAdjudicationStatus) => {
      switch (status) {
        case ReportedAdjudicationStatus.RETURNED:
          return 'Reason for return'
        case ReportedAdjudicationStatus.REJECTED:
          return 'Reason for rejection'
        default:
          return null
      }
    }

    const getReasonValue = (reason: string) => {
      switch (reason) {
        // rejected
        case 'unsuitable':
          return 'Not suitable for an adjudication'
        case 'alternative':
          return 'Should be dealt with in another way'
        case 'expired':
          return 'More than 48 hours have elapsed since the incident'
        // returned
        case 'details':
          return 'Incorrect incident details'
        case 'statement':
          return 'Incorrect or insufficient information in statement'
        case 'offence':
          return 'Incorrect offence chosen'
        default:
          return null
      }
    }

    const reviewSummary = [
      {
        label: 'Last reviewed by',
        value: getFormattedOfficerName(reviewingOfficer?.name),
      },
    ]
    if (reportedAdjudication.status === 'RETURNED' || reportedAdjudication.status === 'REJECTED')
      reviewSummary.push(
        {
          label: getReasonTitle(reportedAdjudication.status),
          value: getReasonValue(reportedAdjudication.statusReason),
        },
        {
          label: 'Details',
          value: reportedAdjudication.statusDetails,
        },
      )
    return {
      reviewSummary,
      reviewStatus: reportedAdjudicationStatusDisplayName(reportedAdjudication.status),
    }
  }

  async getDetailsForDIS7(chargeNumber: string, user: User): Promise<DIS7Data> {
    const token = await this.hmppsAuthClient.getSystemClientToken(user.username)
    const { reportedAdjudication } = await new ManageAdjudicationsSystemTokensClient(
      token,
      user,
    ).getReportedAdjudication(chargeNumber)

    const prisoner = await new PrisonerSearchClient(token).getPrisoner(reportedAdjudication.prisonerNumber)
    const currentLocation = await this.getCurrentLocationForForms(prisoner, user)

    const location = await this.locationService.getIncidentLocation(
      reportedAdjudication.incidentDetails.locationUuid,
      user,
    )

    const agencyDescription = await this.locationService.getAgency(location.prisonId, user)

    const lastHearing = reportedAdjudication.hearings[reportedAdjudication.hearings.length - 1]

    const cautionGiven = reportedAdjudication.punishments.filter(
      punishment => punishment.type === PunishmentType.CAUTION,
    )

    const ccPunishmentAwarded = reportedAdjudication.punishments.filter(
      punishment => punishment.type === PunishmentType.CONFINEMENT,
    )

    const adaGiven = reportedAdjudication.punishments.filter(
      punishment =>
        punishment.type === PunishmentType.ADDITIONAL_DAYS || punishment.type === PunishmentType.PROSPECTIVE_DAYS,
    )

    const damages = reportedAdjudication.punishments.filter(
      punishment => punishment.type === PunishmentType.DAMAGES_OWED,
    )
    const activePunishments = reportedAdjudication.punishments.filter(
      punishment => !punishment.schedule?.suspendedUntil,
    )

    const activePunishmentsExcludingCautionAndDamages = activePunishments.filter(
      punishment => punishment.type !== PunishmentType.DAMAGES_OWED && punishment.type !== PunishmentType.CAUTION,
    )

    const suspendedPunishments = reportedAdjudication.punishments.filter(
      punishment => punishment.schedule?.suspendedUntil,
    )

    const rehabActivities = suspendedPunishments.filter(susPun => susPun.rehabilitativeActivities)

    const adjudicatorName = await this.getAdjudicatorName(lastHearing, user)

    return {
      reportExpirationDateTime: reportedAdjudication.incidentDetails.handoverDeadline,
      prisonerNumber: reportedAdjudication.prisonerNumber,
      prisonerFirstName: prisoner.firstName,
      prisonerLastName: prisoner.lastName,
      statement: reportedAdjudication.incidentStatement.statement,
      incidentLocationName: location.localName,
      incidentAgencyName: agencyDescription.description,
      ...currentLocation,
      incidentDate: reportedAdjudication.incidentDetails.dateTimeOfIncident,
      createdDateTime: reportedAdjudication.createdDateTime,
      isYouthOffender: reportedAdjudication.isYouthOffender,
      adjudicatorType: lastHearing.oicHearingType.includes('INAD') ? 'INAD' : 'GOV',
      cautionGiven: cautionGiven.length > 0,
      ccPunishmentAwarded: ccPunishmentAwarded.length > 0,
      adaGiven: adaGiven.length > 0,
      lastHearingDate: lastHearing.dateTimeOfHearing,
      adjudicatorName,
      damagesAmount: damages.length ? damages[0].damagesOwedAmount : null,
      punishments: activePunishmentsExcludingCautionAndDamages,
      suspendedPunishments,
      suspendedPunishmentsPresent: suspendedPunishments.length > 0,
      rehabActivitiesPresent: rehabActivities.length > 0,
    }
  }

  /** The prisoner's current prison and cell for the printed forms */
  private async getCurrentLocationForForms(
    prisoner: PrisonerResult,
    user: User,
  ): Promise<Pick<ConfirmedOnReportData, 'prisonerAgencyName' | 'prisonerLivingUnitName' | 'prisonName'>> {
    const restricted = await this.highProfilePrisonerService.isRestricted(
      { prisonerNumber: prisoner.offenderNo, prisonId: prisoner.agencyId },
      user,
    )
    if (restricted) {
      return { prisonerAgencyName: RESTRICTED, prisonerLivingUnitName: RESTRICTED, prisonName: RESTRICTED }
    }
    return {
      prisonerAgencyName: prisoner.assignedLivingUnit.agencyName,
      prisonerLivingUnitName: prisoner.assignedLivingUnit.description,
      prisonName: prisoner.agencyId,
    }
  }

  async getAdjudicatorName(lastHearing: HearingDetails, user: User) {
    if (lastHearing.oicHearingType.includes('INAD')) return lastHearing.outcome.adjudicator
    try {
      const adjudicatorUser = await this.hmppsManageUsersClient.getUserFromUsername(
        lastHearing.outcome.adjudicator,
        user.token,
      )
      return adjudicatorUser?.name
    } catch {
      return null
    }
  }

  async getConfirmationDetails(chargeNumber: string, user: User): Promise<ConfirmedOnReportData> {
    const token = await this.hmppsAuthClient.getSystemClientToken(user.username)
    const adjudicationData = await new ManageAdjudicationsSystemTokensClient(token, user).getReportedAdjudication(
      chargeNumber,
    )

    const prisoner = await new PrisonerSearchClient(token).getPrisoner(
      adjudicationData.reportedAdjudication.prisonerNumber,
    )
    const [prisonerNeurodiversities, currentLocation] = await Promise.all([
      this.curiousApiService.getNeurodiversitiesForReport(adjudicationData.reportedAdjudication.prisonerNumber, token),
      this.getCurrentLocationForForms(prisoner, user),
    ])

    const location = await this.locationService.getIncidentLocation(
      adjudicationData.reportedAdjudication.incidentDetails.locationUuid,
      user,
    )

    const agencyDescription = await this.locationService.getAgency(location.prisonId, user)

    const reporter = await this.hmppsManageUsersClient.getUserFromUsername(
      adjudicationData.reportedAdjudication.createdByUserId,
      user.token,
    )

    return {
      reportExpirationDateTime: adjudicationData.reportedAdjudication.incidentDetails.handoverDeadline,
      prisonerNumber: adjudicationData.reportedAdjudication.prisonerNumber,
      prisonerFirstName: prisoner.firstName,
      prisonerLastName: prisoner.lastName,
      prisonerNeurodiversities,
      statement: adjudicationData.reportedAdjudication.incidentStatement.statement,
      incidentLocationName: location.localName,
      incidentAgencyName: agencyDescription.description,
      reportingOfficer: getFormattedOfficerName(reporter?.name),
      ...currentLocation,
      incidentDate: adjudicationData.reportedAdjudication.incidentDetails.dateTimeOfIncident,
      createdDateTime: adjudicationData.reportedAdjudication.createdDateTime,
      isYouthOffender: adjudicationData.reportedAdjudication.isYouthOffender,
      nonParoleDate: prisoner.sentenceDetail.nonParoleDate,
      bookingId: prisoner.bookingId,
    }
  }

  /**
   * The languages shown on the page for printing the DIS 1 and 2. Kept out of getConfirmationDetails because the
   * other forms use that too, and they should still print when the languages cannot be read
   */
  async getPrisonerLanguages(prisonerNumber: string, user: User): Promise<PrisonerLanguagesData> {
    const token = await this.hmppsAuthClient.getSystemClientToken(user.username)
    const { preferredSpokenLanguage, secondaryLanguages } = await new CommunicationNeedsApi(token).getLanguages(
      prisonerNumber,
    )
    return {
      prisonerPreferredNonEnglishLanguage: getNonEnglishLanguage(preferredSpokenLanguage),
      prisonerOtherLanguages: secondaryLanguages,
    }
  }

  async getSimpleConfirmationDetails(chargeNumber: string, user: User): Promise<ConfirmedOnReportChangedData> {
    const token = await this.hmppsAuthClient.getSystemClientToken(user.username)
    const adjudicationData = await new ManageAdjudicationsSystemTokensClient(token, user).getReportedAdjudication(
      chargeNumber,
    )

    const prisoner = await new PrisonerSearchClient(token).getPrisoner(
      adjudicationData.reportedAdjudication.prisonerNumber,
    )
    const reporter = await this.hmppsManageUsersClient.getUserFromUsername(
      adjudicationData.reportedAdjudication.createdByUserId,
      user.token,
    )

    return {
      reportExpirationDateTime: adjudicationData.reportedAdjudication.incidentDetails.handoverDeadline,
      prisonerNumber: adjudicationData.reportedAdjudication.prisonerNumber,
      prisonerFirstName: prisoner.firstName,
      prisonerLastName: prisoner.lastName,
      reporter: reporter?.name,
    }
  }

  async getYourCompletedAdjudications(
    user: User,
    filter: ReportedAdjudicationFilter,
    pageRequest: ApiPageRequest,
  ): Promise<ApiPageResponse<ReportedAdjudicationEnhanced>> {
    const token = await this.hmppsAuthClient.getSystemClientToken(user.username)
    const pageResponse = await new ManageAdjudicationsSystemTokensClient(token, user).getYourCompletedAdjudications(
      filter,
      pageRequest,
    )

    const prisonerDetails = new Map(
      (await new PrisonerSearchClient(token).getPrisoners(pageResponse.content.map(_ => _.prisonerNumber))).map(
        prisonerDetail => [prisonerDetail.offenderNo, prisonerDetail],
      ),
    )

    return this.mapData(pageResponse, reportedAdjudication => {
      const enhancedAdjudication = this.enhanceReportedAdjudication(
        reportedAdjudication,
        prisonerDetails.get(reportedAdjudication.prisonerNumber),
        null,
      )
      return {
        ...enhancedAdjudication,
        isReporterVersion: true,
      }
    })
  }

  async getAllCompletedAdjudications(
    user: User,
    filter: ReportedAdjudicationFilter,
    pageRequest: ApiPageRequest,
  ): Promise<ApiPageResponse<ReportedAdjudicationEnhanced>> {
    const token = await this.hmppsAuthClient.getSystemClientToken(user.username)
    const pageResponse = await new ManageAdjudicationsUserTokensClient(user).getAllCompletedAdjudications(
      filter,
      pageRequest,
    )
    const prisonerDetails = new Map(
      (await new PrisonerSearchClient(token).getPrisoners(pageResponse.content.map(_ => _.prisonerNumber))).map(
        prisonerDetail => [prisonerDetail.offenderNo, prisonerDetail],
      ),
    )

    const usernamesInPage = new Set(pageResponse.content.map(adj => adj.createdByUserId))
    const reporterNamesAndUsernames =
      (await Promise.all(
        [...usernamesInPage].map(username => this.hmppsManageUsersClient.getUserFromUsername(username, user.token)),
      )) || []
    const reporterNameByUsernameMap = new Map(
      reporterNamesAndUsernames.filter((u): u is User => u !== null).map(u => [u.username, u.name]),
    )

    const agencyNameByIdMap = await this.getAgencyNames(
      pageResponse.content.map(adj => adj.originatingAgencyId),
      user,
    )

    return this.mapData(pageResponse, reportedAdjudication => {
      const enhancedAdjudication = this.enhanceReportedAdjudication(
        reportedAdjudication,
        prisonerDetails.get(reportedAdjudication.prisonerNumber),
        reporterNameByUsernameMap.get(reportedAdjudication.createdByUserId),
        agencyNameByIdMap.get(reportedAdjudication.originatingAgencyId),
        null,
      )
      return {
        ...enhancedAdjudication,
      }
    })
  }

  async getTransferredAdjudicationReports(
    user: User,
    filter: TransferredAdjudicationFilter,
    pageRequest: ApiPageRequest,
  ): Promise<ApiPageResponse<ReportedAdjudicationEnhanced>> {
    const token = await this.hmppsAuthClient.getSystemClientToken(user.username)
    const pageResponse = await new ManageAdjudicationsUserTokensClient(user).getTransferredAdjudications(
      filter,
      pageRequest,
    )

    const prisonerDetails = new Map(
      (await new PrisonerSearchClient(token).getPrisoners(pageResponse.content.map(_ => _.prisonerNumber))).map(
        prisonerDetail => [prisonerDetail.offenderNo, prisonerDetail],
      ),
    )

    const restrictedPrisonerNumbers = await this.highProfilePrisonerService.getRestrictedPrisonerNumbers(
      pageResponse.content.map(({ prisonerNumber, overrideAgencyId }) => ({
        prisonerNumber,
        prisonId: prisonerDetails.get(prisonerNumber)?.agencyId ?? overrideAgencyId,
      })),
      user,
    )
    const isDestinationRestricted = ({ prisonerNumber, overrideAgencyId }: ReportedAdjudication) =>
      restrictedPrisonerNumbers.has(prisonerNumber) && isPrisonOutsideCaseloads(overrideAgencyId, user)

    const agencyNameByIdMap = await this.getAgencyNames(
      pageResponse.content.flatMap(adj => [adj.originatingAgencyId, adj.overrideAgencyId]),
      user,
    )

    const usernamesInPage = new Set(pageResponse.content.map(adj => adj.createdByUserId))
    const reporterNamesAndUsernames =
      (await Promise.all(
        [...usernamesInPage].map(username => this.hmppsManageUsersClient.getUserFromUsername(username, user.token)),
      )) || []
    const reporterNameByUsernameMap = new Map(
      reporterNamesAndUsernames.filter((u): u is User => u !== null).map(u => [u.username, u.name]),
    )

    return this.mapData(pageResponse, reportedAdjudication => {
      const enhancedAdjudication = this.enhanceReportedAdjudication(
        reportedAdjudication,
        prisonerDetails.get(reportedAdjudication.prisonerNumber),
        reporterNameByUsernameMap.get(reportedAdjudication.createdByUserId),
        agencyNameByIdMap.get(reportedAdjudication.originatingAgencyId),
        isDestinationRestricted(reportedAdjudication)
          ? RESTRICTED
          : agencyNameByIdMap.get(reportedAdjudication.overrideAgencyId),
      )
      return {
        ...enhancedAdjudication,
      }
    })
  }

  /** Looks up the name of each prison once, keyed by prison code */
  private async getAgencyNames(agencyIds: string[], user: User): Promise<Map<string, string>> {
    const uniqueAgencyIds = [...new Set(agencyIds.filter(Boolean))]
    const agencyNames = await Promise.all(uniqueAgencyIds.map(agencyId => this.getAgencyName(agencyId, user)))
    return new Map(uniqueAgencyIds.map((agencyId, index) => [agencyId, agencyNames[index]]))
  }

  /** A code that Prison Register does not know is shown as it is, so that it does not fail the whole list */
  private async getAgencyName(agencyId: string, user: User): Promise<string> {
    if (NOT_IN_PRISON_NAMES[agencyId]) return NOT_IN_PRISON_NAMES[agencyId]
    try {
      return (await this.locationService.getAgency(agencyId, user)).description
    } catch (error) {
      if (error.responseStatus !== 404) throw error
      return agencyId
    }
  }

  async getIssueDataForAdjudications(
    user: User,
    filter: ReportedAdjudicationDISFormFilter,
    filterUsingHearingDate: boolean,
  ): Promise<ReportedAdjudicationsResult> {
    const token = await this.hmppsAuthClient.getSystemClientToken(user.username)
    if (filterUsingHearingDate) {
      return new ManageAdjudicationsSystemTokensClient(token, user).getReportedAdjudicationPrintData(filter)
    }
    return new ManageAdjudicationsSystemTokensClient(token, user).getReportedAdjudicationIssueData(filter)
  }

  async getAdjudicationDISFormData(
    user: User,
    filter: ReportedAdjudicationDISFormFilter,
    filterUsingHearingDate = false,
  ): Promise<ReportedAdjudicationEnhancedWithIssuingDetails[]> {
    const token = await this.hmppsAuthClient.getSystemClientToken(user.username)
    const response = await this.getIssueDataForAdjudications(user, filter, filterUsingHearingDate)
    const { reportedAdjudications } = response
    const prisonerNumbers = reportedAdjudications.map(_ => _.prisonerNumber)
    const prisonerDetails = await this.getPrisonersWithVisibleLocations(prisonerNumbers, token, user)

    const alertMap = filterUsingHearingDate ? await this.getAlerts(prisonerNumbers, user) : null

    const usernamesInPage = new Set(
      reportedAdjudications.filter(adj => adj.issuingOfficer).map(adj => adj.issuingOfficer),
    )
    const issuingOfficerNamesAndUsernames =
      (await Promise.all(
        [...usernamesInPage].map(username => this.hmppsManageUsersClient.getUserFromUsername(username, user.token)),
      )) || []
    const issuingOfficerNameByUsernameMap = new Map(
      issuingOfficerNamesAndUsernames.filter((u): u is User => u !== null).map(u => [u.username, u.name]),
    )

    return reportedAdjudications.map(reportedAdjudication => {
      return this.enhanceAdjudicationWithIssuingDetails(
        reportedAdjudication,
        prisonerDetails.get(reportedAdjudication.prisonerNumber),
        issuingOfficerNameByUsernameMap,
        filterUsingHearingDate ? alertMap.get(reportedAdjudication.prisonerNumber) : null,
      )
    })
  }

  /** Looks up prisoners by number, replacing the current location of any who are restricted */
  private async getPrisonersWithVisibleLocations(
    prisonerNumbers: string[],
    token: string,
    user: User,
  ): Promise<Map<string, PrisonerSimpleResult>> {
    const prisoners = await new PrisonerSearchClient(token).getPrisoners(prisonerNumbers)
    const restrictedPrisonerNumbers = await this.highProfilePrisonerService.getRestrictedPrisonerNumbers(
      prisoners.map(({ offenderNo, agencyId }) => ({ prisonerNumber: offenderNo, prisonId: agencyId })),
      user,
    )
    return new Map(
      prisoners.map(prisoner => [
        prisoner.offenderNo,
        restrictedPrisonerNumbers.has(prisoner.offenderNo)
          ? { ...prisoner, assignedLivingUnitDesc: RESTRICTED }
          : prisoner,
      ]),
    )
  }

  async getAlerts(prisonerNumbers: string[], user: User): Promise<Map<string, Alert[]>> {
    const token = await this.hmppsAuthClient.getSystemClientToken(user.username)
    const alertsForEachPrisoner = await Promise.all(
      prisonerNumbers.map(prn => new AlertApiClient(token).getAlertsForPrisoner(prn)),
    )
    return new Map(alertsForEachPrisoner.map(a => [a.prisonerNumber, a.alerts]))
  }

  async updateAdjudicationStatus(
    chargeNumber: string,
    status: ReviewStatus,
    reason: string,
    details: string,
    user: User,
  ): Promise<ReportedAdjudicationResult> {
    return new ManageAdjudicationsUserTokensClient(user).updateAdjudicationStatus(chargeNumber, {
      status,
      statusReason: reason,
      statusDetails: details,
    })
  }

  async updateDamageDetails(
    chargeNumber: string,
    damages: DamageDetails[],
    user: User,
  ): Promise<ReportedAdjudicationResult> {
    const token = await this.hmppsAuthClient.getSystemClientToken(user.username)
    return new ManageAdjudicationsSystemTokensClient(token, user).updateDamageDetails(chargeNumber, damages)
  }

  async updateEvidenceDetails(
    chargeNumber: string,
    evidence: EvidenceDetails[],
    user: User,
  ): Promise<ReportedAdjudicationResult> {
    const token = await this.hmppsAuthClient.getSystemClientToken(user.username)
    return new ManageAdjudicationsSystemTokensClient(token, user).updateEvidenceDetails(chargeNumber, evidence)
  }

  async convertEvidenceToTableFormat(evidence: EvidenceDetails[]): Promise<ConvertedEvidence> {
    const photoVideo = getEvidenceCategory(evidence, false, false)
    const baggedAndTagged = getEvidenceCategory(evidence, true, false)
    const other = getEvidenceCategory(evidence, false, true)
    return {
      photoVideo,
      baggedAndTagged,
      other,
    }
  }

  async updateWitnessDetails(
    chargeNumber: string,
    witnesses: WitnessDetails[],
    user: User,
  ): Promise<ReportedAdjudicationResult> {
    const token = await this.hmppsAuthClient.getSystemClientToken(user.username)
    return new ManageAdjudicationsSystemTokensClient(token, user).updateWitnessDetails(chargeNumber, witnesses)
  }

  private getPrisonerDisplayNames(prisonerResult: PrisonerSimpleResult) {
    if (!prisonerResult)
      return {
        displayName: 'Unknown',
        friendlyName: 'Unknown',
      }
    const displayName =
      (prisonerResult && convertToTitleCase(`${prisonerResult.lastName}, ${prisonerResult.firstName}`)) || ''
    const friendlyName =
      (prisonerResult && convertToTitleCase(`${prisonerResult.firstName} ${prisonerResult.lastName}`)) || ''
    return {
      displayName,
      friendlyName,
    }
  }

  async getTransferAgencyDetails(reportedAdjudication: ReportedAdjudication, user: User) {
    const [originatingAgencyName, overrideAgencyName] = await Promise.all([
      (await this.locationService.getAgency(reportedAdjudication.originatingAgencyId, user))?.description,
      (await this.locationService.getAgency(reportedAdjudication.overrideAgencyId, user))?.description,
    ])
    return {
      originatingAgencyName,
      overrideAgencyName,
    }
  }

  enhanceReportedAdjudication(
    reportedAdjudication: ReportedAdjudication,
    prisonerResult: PrisonerSimpleResult,
    reporterName: string,
    originatingAgencyName?: string,
    overrideAgencyName?: string,
  ): ReportedAdjudicationEnhanced {
    const prisonerNames = this.getPrisonerDisplayNames(prisonerResult)
    const { displayName, friendlyName } = prisonerNames
    const reportingOfficer = (reporterName && convertToTitleCase(reporterName)) || ''

    const latestSheduledHearingDate =
      reportedAdjudication.status === ReportedAdjudicationStatus.SCHEDULED
        ? reportedAdjudication.hearings[reportedAdjudication.hearings.length - 1].dateTimeOfHearing
        : null

    return {
      ...reportedAdjudication,
      displayName,
      friendlyName,
      reportingOfficer,
      originatingAgencyName: originatingAgencyName || null,
      overrideAgencyName: overrideAgencyName || null,
      dateTimeOfIncident: reportedAdjudication.incidentDetails.dateTimeOfIncident,
      formattedDateTimeOfIncident: formatTimestampToDate(
        reportedAdjudication.incidentDetails.dateTimeOfIncident,
        'D MMMM YYYY - HH:mm',
      ),
      dateTimeOfDiscovery: reportedAdjudication.incidentDetails.dateTimeOfDiscovery,
      formattedDateTimeOfDiscovery: formatTimestampToDate(
        reportedAdjudication.incidentDetails.dateTimeOfDiscovery,
        'D MMMM YYYY - HH:mm',
      ),
      statusDisplayName: reportedAdjudicationStatusDisplayName(reportedAdjudication.status),
      formattedDateTimeOfScheduledHearing:
        formatTimestampToDate(latestSheduledHearingDate, 'D MMMM YYYY - HH:mm') || ' - ',
    }
  }

  async handleDisIssueHistoryFormatting(reportedAdjudication: ReportedAdjudication, user: User) {
    const usernamesInPage = new Set<string>()

    const addUsername = (maybeUsername?: string) => {
      const username = maybeUsername?.trim()
      if (username) usernamesInPage.add(username)
    }

    // Top-level issuing officer
    if (reportedAdjudication.issuingOfficer) {
      addUsername(reportedAdjudication.issuingOfficer)
    }

    // DIS issue history issuing officers
    reportedAdjudication.disIssueHistory?.forEach(dis => addUsername(dis.issuingOfficer))

    const issuingOfficerNamesAndUsernames =
      (await Promise.all(
        [...usernamesInPage].map(username => this.hmppsManageUsersClient.getUserFromUsername(username, user.token)),
      )) || []

    const issuingOfficerNameByUsernameMap = new Map(
      issuingOfficerNamesAndUsernames.filter((u): u is User => u !== null).map(u => [u.username, u.name]),
    )

    const issuingOfficerName = issuingOfficerNameByUsernameMap.get(reportedAdjudication.issuingOfficer)
    const issuingOfficer = getFormattedOfficerName(issuingOfficerName && convertToTitleCase(issuingOfficerName)) || ''

    const disIssueHistory = await this.formatDisIssueHistory(reportedAdjudication, issuingOfficerNameByUsernameMap)
    return [
      {
        issuingOfficer,
        formattedDateTimeOfIssue: formatTimestampToDate(reportedAdjudication.dateTimeOfIssue, 'D MMMM YYYY - HH:mm'),
        disIssueHistory,
      },
    ]
  }

  formatDisIssueHistory(
    adjudicationInfo: ReportedAdjudication | ConfirmIssueInfo,
    issuingOfficerNameByUsernameMap: Map<string, string>,
  ) {
    const formattedDisIssueHistory: FormattedDisIssue[] = []
    adjudicationInfo.disIssueHistory.map(disIssue => {
      const disIssueOfficerName = issuingOfficerNameByUsernameMap.get(disIssue.issuingOfficer)
      return formattedDisIssueHistory.push({
        issuingOfficer: getFormattedOfficerName(disIssueOfficerName && convertToTitleCase(disIssueOfficerName)) || '',
        formattedDateTimeOfIssue: formatTimestampToDate(disIssue.dateTimeOfIssue, 'D MMMM YYYY - HH:mm'),
      })
    })
    return formattedDisIssueHistory
  }

  enhanceAdjudicationWithIssuingDetails(
    adjudicationInfo: ReportedAdjudication | ConfirmIssueInfo,
    prisonerResult: PrisonerSimpleResult,
    issuingOfficerNameByUsernameMap: Map<string, string>,
    prisonersAlerts: Alert[] = [],
  ): ReportedAdjudicationEnhancedWithIssuingDetails {
    const issuingOfficerName = issuingOfficerNameByUsernameMap.get(adjudicationInfo.issuingOfficer)
    const prisonerNames = this.getPrisonerDisplayNames(prisonerResult)
    const { displayName, friendlyName } = prisonerNames
    const issuingOfficer = getFormattedOfficerName(issuingOfficerName && convertToTitleCase(issuingOfficerName)) || ''
    const prisonerLocation = formatLocation(prisonerResult?.assignedLivingUnitDesc) || 'Unknown'
    const formsAlreadyIssued = !!adjudicationInfo?.dateTimeOfIssue
    const firstHearingDateTime = adjudicationInfo.dateTimeOfFirstHearing

    let relevantAlerts: AlertFlags[] = null
    if (prisonersAlerts) {
      const alertCodesPresent = new Set(prisonersAlerts.map(alert => alert.alertCode))
      relevantAlerts = alertFlagLabels.filter(alertFlag =>
        alertFlag.alertCodes.some(alert => [...alertCodesPresent].includes(alert)),
      )
    }

    const formattedDisIssueHistory = this.formatDisIssueHistory(adjudicationInfo, issuingOfficerNameByUsernameMap)

    const dateTimeOfDiscovery =
      (adjudicationInfo as ReportedAdjudication).incidentDetails?.dateTimeOfDiscovery ||
      (adjudicationInfo as ConfirmIssueInfo).dateTimeOfDiscovery

    return {
      ...adjudicationInfo,
      displayName,
      friendlyName,
      issuingOfficer,
      formattedDateTimeOfIssue: formatTimestampToDate(adjudicationInfo.dateTimeOfIssue, 'D MMMM YYYY - HH:mm'),
      prisonerLocation,
      dateTimeOfDiscovery,
      formattedDateTimeOfDiscovery: formatTimestampToDate(dateTimeOfDiscovery, 'D MMMM YYYY - HH:mm'),
      formsAlreadyIssued,
      dateTimeOfFirstHearing: firstHearingDateTime,
      formattedDateTimeOfFirstHearing: formatTimestampToDate(firstHearingDateTime, 'D MMMM YYYY - HH:mm'),
      issueStatus: formsAlreadyIssued ? IssueStatus.ISSUED : IssueStatus.NOT_ISSUED,
      relevantAlerts,
      formattedDisIssueHistory,
    }
  }

  async createDraftFromCompleteAdjudication(user: User, chargeNumber: string): Promise<number> {
    const token = await this.hmppsAuthClient.getSystemClientToken(user.username)
    const newDraftAdjudicationData = await new ManageAdjudicationsSystemTokensClient(
      token,
      user,
    ).createDraftFromCompleteAdjudication(chargeNumber)
    return newDraftAdjudicationData.draftAdjudication.id
  }

  async getPrisonerReport(
    user: User,
    adjudication: DraftAdjudication & ReportedAdjudication,
    draftRequired?: boolean,
    createdDateTime?: string,
  ): Promise<PrisonerReport> {
    const userId = adjudication.startedByUserId ? adjudication.startedByUserId : adjudication.createdByUserId
    const reporter = await this.hmppsManageUsersClient.getUserFromUsername(userId, user.token)

    const dateTime = adjudication.incidentDetails.dateTimeOfIncident
    const date = getDate(dateTime, 'D MMMM YYYY')
    const time = getTime(dateTime)

    const dateTimeDiscovery = adjudication.incidentDetails.dateTimeOfDiscovery
    const dateDiscovery = getDate(dateTimeDiscovery, 'D MMMM YYYY')
    const timeDiscovery = getTime(dateTimeDiscovery)

    const [location, agencyName] = await Promise.all([
      this.locationService.getIncidentLocation(adjudication.incidentDetails.locationUuid, user),
      this.locationService.getAgency(adjudication.originatingAgencyId, user),
    ])

    let changeReportingOfficerLink
    let changeReportingOfficerDataQa
    if (draftRequired && !adjudication.createdOnBehalfOfOfficer) {
      changeReportingOfficerLink = `${adjudicationUrls.createOnBehalfOf.urls.start(
        adjudication.chargeNumber,
      )}?referrer=${adjudicationUrls.prisonerReport.urls.review(
        adjudication.chargeNumber,
      )}&editSubmittedAdjudication=true`
      changeReportingOfficerDataQa = 'reporting-officer-changeLink'
    }

    let reportSubmittedDate = ''
    if (draftRequired) {
      ;[reportSubmittedDate] = createdDateTime.split('.')
    } else {
      reportSubmittedDate = adjudication.createdDateTime?.split('.')[0]
    }

    const reportDetails = [
      {
        label: 'Reporting officer',
        value: formatReportingOfficer(reporter?.name, adjudication),
        changeLinkHref: changeReportingOfficerLink,
        dataQa: changeReportingOfficerDataQa,
      },
      {
        label: 'Date report submitted',
        value: getDate(reportSubmittedDate, 'D MMMM YYYY'),
      },
      {
        label: 'Time report submitted',
        value: getTime(reportSubmittedDate),
      },
    ]

    const incidentDetails = [
      {
        label: 'Date of incident',
        value: date,
      },
      {
        label: 'Time of incident',
        value: time,
      },
      {
        label: 'Location',
        value: `${location?.localName || ''}, ${agencyName.description}`,
      },
      {
        label: 'Date of discovery',
        value: dateDiscovery,
      },
      {
        label: 'Time of discovery',
        value: timeDiscovery,
      },
    ]

    return {
      reportDetails,
      incidentDetails,
      statement: adjudication.incidentStatement?.statement,
      isYouthOffender: adjudication.isYouthOffender,
    }
  }

  async getPrisonerDetails(prisonerNumber: string, user: User): Promise<PrisonerResultSummary> {
    const token = await this.hmppsAuthClient.getSystemClientToken(user.username)
    const prisoner = await new PrisonerSearchClient(token).getPrisoner(prisonerNumber)
    const restricted = await this.highProfilePrisonerService.isRestricted(
      { prisonerNumber: prisoner.offenderNo, prisonId: prisoner.agencyId },
      user,
    )

    const enhancedResult = {
      ...prisoner,
      friendlyName: convertToTitleCase(`${prisoner.firstName} ${prisoner.lastName}`),
      displayName: convertToTitleCase(`${prisoner.lastName}, ${prisoner.firstName}`),
      prisonerNumber: prisoner.offenderNo,
      currentLocation: restricted ? RESTRICTED : formatLocation(prisoner.assignedLivingUnit.description),
    }

    return enhancedResult
  }

  async getPrisonerDetailsFromAdjNumber(chargeNumber: string, user: User): Promise<PrisonerResultSummary> {
    const reportedAdjudication = await this.getReportedAdjudicationDetails(chargeNumber, user)
    return this.getPrisonerDetails(reportedAdjudication.reportedAdjudication.prisonerNumber, user)
  }

  mapData<TI, TO>(data: ApiPageResponse<TI>, transform: (input: TI) => TO): ApiPageResponse<TO> {
    return {
      ...data,
      content: data.content.map(transform),
    }
  }

  getHearingLocationMap = async (hearings: { hearing: HearingDetails }[], user: User): Promise<Map<string, string>> => {
    const locationUuids = hearings.map(hearing => hearing.hearing.locationUuid)

    const locationNamesAndIds =
      (await Promise.all(
        locationUuids.map(locationUuid => this.locationService.getIncidentLocation(locationUuid, user)),
      )) || []

    return new Map(locationNamesAndIds.map(loc => [loc.id, loc.localName]))
  }

  getAgencyNameMap = async (hearings: { hearing: HearingDetails }[], user: User): Promise<Map<string, string>> => {
    const agencyIds = hearings.map(hearing => hearing.hearing.agencyId)
    const agencyNamesForAgencyIds =
      (await Promise.all([...agencyIds].map(agencyId => this.locationService.getAgency(agencyId, user)))) || []
    return new Map(agencyNamesForAgencyIds.map(agency => [agency.agencyId, agency.description]))
  }

  getAdjudicatorNameMap = async (hearings: { hearing: HearingDetails }[], user: User): Promise<Map<string, string>> => {
    const governorHearings = hearings.filter(
      hearing => hearing.hearing.oicHearingType.includes('GOV') && hearing.hearing.outcome,
    )
    const governorUsernames = governorHearings.map(hearing => {
      if (hearing.hearing.outcome.code === HearingOutcomeCode.NOMIS) return null
      return hearing.hearing.outcome?.adjudicator
    })
    const usernamesAndNames =
      (await Promise.all(
        [...governorUsernames].map(
          username => username && this.hmppsManageUsersClient.getUserFromUsername(username, user.token),
        ),
      )) || []
    return new Map(usernamesAndNames.map(name => [name?.username, name?.name]))
  }

  async getOutcomesHistory(
    history: OutcomeHistory,
    prisoner: Pick<PrisonerResultSummary, 'prisonerNumber' | 'agencyId'>,
    user: User,
  ) {
    if (!history.length) return []
    const hearings = history.filter((item: OutcomeDetailsHistory & HearingDetailsHistory) => !!item.hearing)
    const restricted = await this.highProfilePrisonerService.isRestricted(
      { prisonerNumber: prisoner.prisonerNumber, prisonId: prisoner.agencyId },
      user,
    )

    const [locationNamesByIdMap, agencyNameByLocationIdMap, governorMap] = await Promise.all([
      this.getHearingLocationMap(hearings, user),
      this.getAgencyNameMap(hearings, user),
      this.getAdjudicatorNameMap(hearings, user),
    ])

    return history.map(historyItem => {
      if (historyItem.hearing) {
        // Reconstruct the data but add the hearing location name
        const hearingLocationName = locationNamesByIdMap.get(historyItem.hearing.locationUuid) || ''
        const convertedGovAdjudicator = governorMap.get(historyItem.hearing.outcome?.adjudicator) || ''
        const agencyName = agencyNameByLocationIdMap.get(historyItem.hearing.agencyId)
        const locationName = hearingLocationName ? `${hearingLocationName}, ${agencyName}` : `${agencyName}`
        return {
          hearing: {
            ...historyItem.hearing,
            locationName:
              restricted && isPrisonOutsideCaseloads(historyItem.hearing.agencyId, user) ? RESTRICTED : locationName,
            convertedAdjudicator: historyItem.hearing.oicHearingType.includes('GOV') ? convertedGovAdjudicator : null,
          },
          ...historyItem.outcome,
        }
      }
      return historyItem.outcome
    })
  }

  async deleteHearing(chargeNumber: string, user: User): Promise<ReportedAdjudicationResult> {
    return new ManageAdjudicationsUserTokensClient(user).cancelHearing(chargeNumber)
  }

  async deleteCompleteHearingOutcome(chargeNumber: string, user: User): Promise<ReportedAdjudicationResult> {
    return new ManageAdjudicationsUserTokensClient(user).cancelCompleteHearing(chargeNumber)
  }

  async scheduleHearing(
    chargeNumber: string,
    locationUuid: string,
    dateTimeOfHearing: string,
    oicHearingType: string,
    user: User,
  ) {
    const dataToSend = {
      locationUuid,
      dateTimeOfHearing,
      oicHearingType,
    }
    return new ManageAdjudicationsUserTokensClient(user).createHearing(chargeNumber, dataToSend)
  }

  async rescheduleHearing(
    chargeNumber: string,
    locationUuid: string,
    dateTimeOfHearing: string,
    oicHearingType: string,
    user: User,
  ) {
    const dataToSend = {
      locationUuid,
      dateTimeOfHearing,
      oicHearingType,
    }
    return new ManageAdjudicationsUserTokensClient(user).amendHearing(chargeNumber, dataToSend)
  }

  async getAllHearings(chosenHearingDate: string, user: User) {
    const token = await this.hmppsAuthClient.getSystemClientToken(user.username)
    const results = await new ManageAdjudicationsSystemTokensClient(token, user).getHearingsGivenAgencyAndDate(
      chosenHearingDate,
    )

    const { hearings } = results

    const prisonerDetails = new Map(
      (await new PrisonerSearchClient(token).getPrisoners(hearings.map(_ => _.prisonerNumber))).map(prisonerDetail => [
        prisonerDetail.offenderNo,
        prisonerDetail,
      ]),
    )
    const enhancedHearings = hearings.map(hearing => {
      return this.enhanceHearing(hearing, prisonerDetails.get(hearing.prisonerNumber))
    })
    return enhancedHearings
  }

  enhanceHearing(hearing: ScheduledHearing, prisonerResult: PrisonerSimpleResult) {
    const prisonerNames = this.getPrisonerDisplayNames(prisonerResult)
    const { displayName, friendlyName } = prisonerNames
    const nameAndNumber = `${displayName} - ${hearing.prisonerNumber}`
    const formattedDateTimeOfHearing = formatTimestampToDate(hearing.dateTimeOfHearing, 'D MMMM YYYY - HH:mm')
    return {
      ...hearing,
      friendlyName,
      nameAndNumber,
      formattedDateTimeOfHearing,
    }
  }

  async getAcceptedReportConfirmationDetails(chargeNumber: string, user: User) {
    const token = await this.hmppsAuthClient.getSystemClientToken(user.username)
    const adjudicationData = await new ManageAdjudicationsSystemTokensClient(token, user).getReportedAdjudication(
      chargeNumber,
    )

    const prisoner = await new PrisonerSearchClient(token).getPrisoner(
      adjudicationData.reportedAdjudication.prisonerNumber,
    )

    return {
      reportExpirationDateTime: adjudicationData.reportedAdjudication.incidentDetails.handoverDeadline,
      prisonerFullName: formatName(prisoner.firstName, prisoner.lastName),
      transferableActionsAllowed: adjudicationData.reportedAdjudication.transferableActionsAllowed,
    }
  }

  /** Only the reports of prisoners on the chosen wing; none if the wing is not one of the possible locations */
  filterAdjudicationsByLocation(
    adjudications: ReportedAdjudicationEnhancedWithIssuingDetails[],
    chosenLocationUuid: LocationUuid,
    possibleLocations: Location[],
  ) {
    const wing = possibleLocations.find(loc => loc.locationUuid === chosenLocationUuid)
    if (!wing) return []
    return adjudications.filter(adj => this.getLocationPrefix(adj.prisonerLocation) === wing.locationPrefix)
  }

  getLocationPrefix = (locationCode: string) => {
    const parts = locationCode && locationCode.split('-')
    if (parts && parts.length > 0) {
      return parts.slice(0, 2).join('-')
    }
    return null
  }

  async issueDISForm(chargeNumber: string, dateTimeOfIssue: string, user: User) {
    const token = await this.hmppsAuthClient.getSystemClientToken(user.username)
    return new ManageAdjudicationsSystemTokensClient(token, user).putDateTimeOfIssue(chargeNumber, dateTimeOfIssue)
  }

  getPrimaryButtonInfoForHearingDetails(
    history: OutcomeHistory,
    readOnly: boolean,
    chargeNumber: string,
  ): { href: string; text: string; name: string; qa: string } | null {
    if (!history.length || readOnly) return null
    const finalHistoryItem = history[history.length - 1]
    if (finalHistoryItem.hearing && !finalHistoryItem.outcome) {
      if (!finalHistoryItem.hearing.outcome)
        return {
          href: adjudicationUrls.enterHearingOutcome.urls.start(chargeNumber),
          text: 'Enter the hearing outcome',
          name: 'enterHearingOutcomeButton',
          qa: 'enter-hearing-outcome-button',
        }
      if (finalHistoryItem.hearing.outcome.code === HearingOutcomeCode.ADJOURN)
        return {
          href: adjudicationUrls.scheduleHearing.urls.start(chargeNumber),
          text: 'Schedule another hearing',
          name: 'scheduleAnotherHearingButton',
          qa: 'schedule-another-hearing-button',
        }
    }
    if (finalHistoryItem.outcome) {
      if (
        finalHistoryItem.outcome.outcome.code === OutcomeCode.REFER_POLICE &&
        !finalHistoryItem.outcome.referralOutcome
      ) {
        return {
          href: adjudicationUrls.nextStepsPolice.urls.start(chargeNumber),
          text: 'Enter the referral outcome',
          name: 'enterReferralOutcomeButton',
          qa: 'enter-referral-outcome-button',
        }
      }
      if (
        finalHistoryItem.outcome.outcome.code === OutcomeCode.REFER_INAD &&
        !finalHistoryItem.outcome.referralOutcome
      ) {
        return {
          href: adjudicationUrls.nextStepsInad.urls.start(chargeNumber),
          text: 'Continue to next step',
          name: 'continueToNextStepButton',
          qa: 'continue-to-next-step-button',
        }
      }
      if (
        finalHistoryItem.outcome.outcome.code === OutcomeCode.REFER_GOV &&
        !finalHistoryItem.outcome.referralOutcome
      ) {
        return {
          href: adjudicationUrls.nextStepsGov.urls.start(chargeNumber),
          text: 'Continue to next step',
          name: 'continueToNextStepButton',
          qa: 'continue-to-next-step-button',
        }
      }
      if (finalHistoryItem.outcome.referralOutcome?.code === ReferralOutcomeCode.REFER_GOV) {
        return {
          href: adjudicationUrls.nextStepsGov.urls.start(chargeNumber),
          text: 'Continue to next step',
          name: 'continueToNextStepButton',
          qa: 'continue-to-next-step-button',
        }
      }
    }
    // No primary button
    return null
  }

  getSecondaryButtonInfoForHearingDetails(history: OutcomeHistory, readOnly: boolean) {
    if (!history.length || readOnly) return null
    const finalHistoryItem = history[history.length - 1]
    if (finalHistoryItem.outcome) {
      if (finalHistoryItem.hearing?.outcome.code === HearingOutcomeCode.COMPLETE) {
        return {
          text: 'Remove outcome',
          name: 'removeCompleteHearingOutcomeButton',
          value: 'removeCompleteHearingOutcome',
          qa: 'remove-complete-hearing-outcome-button',
        }
      }
      if (finalHistoryItem.outcome.outcome.code === OutcomeCode.NOT_PROCEED) {
        return {
          text: 'Remove this outcome',
          name: 'removeOutcomeButton',
          value: 'removeOutcome',
          qa: 'remove-outcome-button',
        }
      }
      if (
        finalHistoryItem.outcome.outcome.code === OutcomeCode.REFER_POLICE ||
        finalHistoryItem.outcome.outcome.code === OutcomeCode.REFER_INAD ||
        finalHistoryItem.outcome.outcome.code === OutcomeCode.REFER_GOV
      ) {
        return {
          text: 'Remove this referral',
          name: 'removeReferralButton',
          value: 'removeReferral',
          qa: 'remove-referral-button',
        }
      }
      if (finalHistoryItem.outcome.outcome.code === OutcomeCode.QUASHED) {
        return {
          text: 'Remove quashed finding',
          name: 'removeQuashedFindingButton',
          value: 'removeQuashedFinding',
          qa: 'remove-quashed-finding-button',
        }
      }
    }
    // Any other items that have hearing info but doesn't have an outcome
    if (finalHistoryItem.hearing) {
      if (finalHistoryItem.hearing.outcome && finalHistoryItem.hearing.outcome.code === HearingOutcomeCode.ADJOURN) {
        return {
          text: 'Remove outcome',
          name: 'removeAdjournHearingOutcomeButton',
          value: 'removeAdjournHearingOutcome',
          qa: 'remove-adjourn-hearing-button',
        }
      }
      return {
        text: 'Remove this hearing',
        name: 'removeHearingButton',
        value: 'removeHearing',
        qa: 'remove-hearing-button',
      }
    }
    return null
  }

  getTertiaryButtonInfoForHearingDetails(history: OutcomeHistory, readOnly: boolean, chargeNumber: string) {
    if (!history.length || readOnly) return null
    const finalHistoryItem = history[history.length - 1]
    if (finalHistoryItem.outcome?.outcome.code === OutcomeCode.CHARGE_PROVED) {
      return {
        href: adjudicationUrls.reportAQuashedGuiltyFinding.urls.start(chargeNumber),
        text: 'Report a quashed guilty finding',
        name: 'reportQuashedFinding',
        value: 'reportQuashedFinding',
        qa: 'report-quashed-finding',
      }
    }
    return null
  }

  async getLastOutcomeItem(
    chargeNumber: string,
    acceptableStatuses: ReportedAdjudicationStatus[],
    user: User,
  ): Promise<OutcomeDetailsHistory | HearingDetailsHistory | Record<string, never>> {
    const adjudication = await this.getReportedAdjudicationDetails(chargeNumber, user)
    const { reportedAdjudication } = adjudication
    if (!acceptableStatuses.includes(reportedAdjudication.status)) return {}
    if (!reportedAdjudication.outcomes) throw new Error(`Missing outcomes data`)
    return reportedAdjudication.outcomes[reportedAdjudication.outcomes.length - 1]
  }

  async getLatestHearing(chargeNumber: string, user: User): Promise<HearingDetails | Record<string, never>> {
    const { reportedAdjudication } = await this.getReportedAdjudicationDetails(chargeNumber, user)
    if (!reportedAdjudication.hearings?.length) return {}
    return reportedAdjudication.hearings[reportedAdjudication.hearings.length - 1]
  }

  async getLatestNonMatchingHearing(
    chargeNumber: string,
    hearingIdToSkip: number,
    user: User,
  ): Promise<HearingDetails | Record<string, never>> {
    try {
      const { reportedAdjudication } = await this.getReportedAdjudicationDetails(chargeNumber, user)
      const { hearings } = reportedAdjudication
      const filteredHearings = hearings.filter(hearing => hearing.id !== hearingIdToSkip)
      const latestHearing = filteredHearings.pop() || {}
      return latestHearing
    } catch (error) {
      logger.error(error)
      return {}
    }
  }

  async getAgencyReportCounts(user: User): Promise<AgencyReportCounts> {
    const token = await this.hmppsAuthClient.getSystemClientToken(user.username)
    return new ManageAdjudicationsSystemTokensClient(token, user).getAgencyReportCounts()
  }

  /** The prisoner's most recent arrival at the prison their report was transferred to, since the incident was discovered */
  async getLatestTransfer(
    prisonerNo: string,
    overrideAgencyId: string,
    dateTimeOfDiscovery: string,
    user: User,
  ): Promise<OffenderBannerInfo> {
    const token = await this.hmppsAuthClient.getSystemClientToken(user.username)
    const [periodsInCustody, prisoner, toAgencyDescription] = await Promise.all([
      new PersonLocationApi(token).getPeriodsInCustody(prisonerNo),
      new PrisonerSearchClient(token).getPrisoner(prisonerNo),
      this.getAgencyName(overrideAgencyId, user),
    ])
    const latestArrival = periodsInCustody
      .flatMap(period => period.stays)
      .findLast(
        stay => stay.prison.code === overrideAgencyId && moment(stay.arrival.at).isAfter(moment(dateTimeOfDiscovery)),
      )?.arrival
    if (!latestArrival) return null
    return {
      movementDate: formatTimestampTo(latestArrival.at, 'D MMMM YYYY'),
      toAgencyDescription,
      prisonerName: convertToTitleCase(`${prisoner.firstName} ${prisoner.lastName}`),
      currentPrisonId: prisoner.agencyId,
    }
  }

  private getBannerText = async (
    overrideAgencyId: string,
    originatingAgencyId: string,
    prisonerNumber: string,
    dateTimeOfDiscovery: string,
    user: User,
  ) => {
    if (!overrideAgencyId || !overrideAgencyId.length) return null
    // Prisoner has been transferred and current user is in the agency where the adjudication was first reported
    if (user.meta.caseLoadId === originatingAgencyId) {
      const transferredWithoutDetails = 'This prisoner was transferred to another establishment.'
      try {
        const movementData = await this.getLatestTransfer(prisonerNumber, overrideAgencyId, dateTimeOfDiscovery, user)
        if (!movementData) return transferredWithoutDetails
        const { movementDate, prisonerName, toAgencyDescription, currentPrisonId } = movementData
        const restricted = await this.highProfilePrisonerService.isRestricted(
          { prisonerNumber, prisonId: currentPrisonId ?? overrideAgencyId },
          user,
        )
        return restricted
          ? transferredWithoutDetails
          : `${prisonerName} was transferred to ${toAgencyDescription} on ${movementDate}`
      } catch (error) {
        logger.error(error, 'Could not look up when and where the prisoner was transferred')
        return transferredWithoutDetails
      }
    }
    // Prisoner has been transferred and current user is in the override agency
    if (user.meta.caseLoadId === overrideAgencyId) {
      try {
        const agencyName =
          (await this.locationService.getAgency(originatingAgencyId, user))?.description || 'another establishment.'
        return `This incident was reported at ${agencyName}`
      } catch {
        return null
      }
    }
    return null
  }

  async getTransferBannerInfo(reportedAdjudication: ReportedAdjudication, user: User) {
    const {
      overrideAgencyId,
      originatingAgencyId,
      prisonerNumber,
      status,
      transferableActionsAllowed,
      incidentDetails,
    } = reportedAdjudication
    const transferBannerContent = await this.getBannerText(
      overrideAgencyId,
      originatingAgencyId,
      prisonerNumber,
      incidentDetails.dateTimeOfDiscovery,
      user,
    )

    const originatingAgencyToAddOutcome =
      status === ReportedAdjudicationStatus.SCHEDULED &&
      user.meta.caseLoadId === reportedAdjudication.overrideAgencyId &&
      transferableActionsAllowed === false
    return {
      transferBannerContent,
      originatingAgencyToAddOutcome,
    }
  }

  async canViewPrintAndIssueFormsTab(userRoles: string[], status: ReportedAdjudicationStatus): Promise<boolean> {
    return (
      hasAnyRole(['ADJUDICATIONS_REVIEWER'], userRoles) &&
      ![
        ReportedAdjudicationStatus.AWAITING_REVIEW,
        ReportedAdjudicationStatus.REJECTED,
        ReportedAdjudicationStatus.RETURNED,
      ].includes(status)
    )
  }

  async getAwardedPunishmentsAndDamages(
    filter: AwardedPunishmentsAndDamagesFilter,
    possibleLocations: Location[],
    userIsALO: boolean,
    user: User,
  ): Promise<AwardedPunishmentsAndDamages[]> {
    const hearingForDateByChargeNumber = new Map(
      (await this.getAllHearings(filter.hearingDate, user)).map(hearing => [hearing.chargeNumber, hearing]),
    )

    const adjudicationsForHearings = await Promise.all(
      Array.from(hearingForDateByChargeNumber.keys()).flatMap(chargeNumber => {
        return this.getReportedAdjudicationDetails(chargeNumber, user)
      }),
    )

    const prisonerNumbers = adjudicationsForHearings.map(
      reportedAdjudicationResult => reportedAdjudicationResult.reportedAdjudication.prisonerNumber,
    )
    const token = await this.hmppsAuthClient.getSystemClientToken(user.username)
    const prisonerDetails = await this.getPrisonersWithVisibleLocations(prisonerNumbers, token, user)

    let awardedPunishmentsAndDamages: AwardedPunishmentsAndDamages[] = adjudicationsForHearings.map(
      reportedAdjudicationResult =>
        this.buildAwardedPunishmentsAndDamages(
          reportedAdjudicationResult,
          hearingForDateByChargeNumber,
          prisonerDetails,
          userIsALO,
        ),
    )

    if (filter.locationId) {
      const wing = possibleLocations.find(loc => loc.locationUuid === filter.locationId)
      awardedPunishmentsAndDamages = awardedPunishmentsAndDamages.filter(
        apad => wing && this.getLocationPrefix(apad.prisonerLocation) === wing.locationPrefix,
      )
    }

    const displayForAdjudicationStatuses = [
      ReportedAdjudicationStatus.CHARGE_PROVED,
      ReportedAdjudicationStatus.ADJOURNED,
      ReportedAdjudicationStatus.REFER_POLICE,
      ReportedAdjudicationStatus.REFER_GOV,
      ReportedAdjudicationStatus.REFER_INAD,
      ReportedAdjudicationStatus.DISMISSED,
      ReportedAdjudicationStatus.QUASHED,
    ]

    awardedPunishmentsAndDamages = awardedPunishmentsAndDamages.filter(result =>
      displayForAdjudicationStatuses.includes(result.status),
    )

    return awardedPunishmentsAndDamages
  }

  private getActionLinkForAwardedPunishmentsAndDamages = (adjudication: ReportedAdjudication, userIsALO: boolean) => {
    if (adjudication.status === ReportedAdjudicationStatus.CHARGE_PROVED) {
      if (userIsALO)
        return {
          link: adjudicationUrls.punishmentsAndDamages.urls.review(adjudication.chargeNumber),
          text: 'View punishments',
        }
      return {
        link: adjudicationUrls.punishmentsAndDamages.urls.report(adjudication.chargeNumber),
        text: 'View punishments',
      }
    }
    if (userIsALO)
      return { link: adjudicationUrls.hearingDetails.urls.review(adjudication.chargeNumber), text: 'View hearings' }
    return { link: adjudicationUrls.hearingDetails.urls.report(adjudication.chargeNumber), text: 'View hearings' }
  }

  /* eslint-disable @typescript-eslint/no-explicit-any */
  private buildAwardedPunishmentsAndDamages(
    adj: ReportedAdjudicationResult,
    hearingForDateByChargeNumber: Map<string, any>,
    prisonerDetails: Map<string, PrisonerSimpleResult>,
    userIsALO: boolean,
  ): AwardedPunishmentsAndDamages {
    const adjudication = adj.reportedAdjudication
    const hearingForAdjudication = hearingForDateByChargeNumber.get(adjudication.chargeNumber)

    let caution = 'No'
    adjudication.punishments.forEach(punishment => {
      if (punishment.type === PunishmentType.CAUTION) {
        caution = 'Yes'
      }
    })

    let damagesOwedAmount
    let sumDamagesOwed = 0
    adjudication.punishments.forEach(punishment => {
      if (punishment.damagesOwedAmount) {
        sumDamagesOwed += punishment.damagesOwedAmount
      }
    })
    if (sumDamagesOwed > 0) {
      damagesOwedAmount = '£'.concat(sumDamagesOwed.toString())
    }

    const financialPunishmentTypes = [PunishmentType.DAMAGES_OWED, PunishmentType.EARNINGS]
    const financialPunishmentCount = adjudication.punishments.filter(punishment =>
      financialPunishmentTypes.includes(punishment.type),
    ).length

    let additionalDays = 0
    let prospectiveAdditionalDays = 0
    adjudication.punishments.forEach(punishment => {
      if (punishment.type === PunishmentType.ADDITIONAL_DAYS) {
        additionalDays += punishment.schedule.duration
      }
      if (punishment.type === PunishmentType.PROSPECTIVE_DAYS) {
        prospectiveAdditionalDays += punishment.schedule.duration
      }
    })

    const actionLink = this.getActionLinkForAwardedPunishmentsAndDamages(adjudication, userIsALO)

    return {
      chargeNumber: adjudication.chargeNumber,
      nameAndNumber: hearingForAdjudication.nameAndNumber,
      prisonerLocation:
        formatLocation(prisonerDetails.get(adjudication.prisonerNumber)?.assignedLivingUnitDesc) || 'Unknown',
      formattedDateTimeOfHearing: formatTimestampToDate(
        hearingForAdjudication.dateTimeOfHearing,
        'D MMMM YYYY - HH:mm',
      ),
      status: adjudication.status,
      caution,
      financialPunishmentCount,
      punishmentCount: adjudication.punishments.length,
      damagesOwedAmount,
      additionalDays,
      prospectiveAdditionalDays,
      reportHref: actionLink,
    }
  }

  /** The prisons needed to show a prisoner's adjudication history */
  async getPrisonsForHistory(prisonerNumber: string, user: User): Promise<PrisonsForHistory> {
    const token = await this.hmppsAuthClient.getSystemClientToken(user.username)
    const [prisonNames, periodsInCustody] = await Promise.all([
      this.getPrisonNamesIfAvailable(token),
      this.getPeriodsInCustodyIfAvailable(prisonerNumber, token),
    ])
    const nameByPrisonId = new Map((prisonNames ?? []).map(({ prisonId, prisonName }) => [prisonId, prisonName]))
    const toEstablishments = (prisonIds: Iterable<string>): EstablishmentInformation[] =>
      Array.from(new Set(prisonIds), agency => ({ agency, agencyDescription: nameByPrisonId.get(agency) ?? agency }))
    const prisonIdsIn = (periods: TimelinePeriod[]) =>
      periods.flatMap(({ stays }) => stays.map(stay => stay.prison.code))

    return {
      allPrisons: toEstablishments([...nameByPrisonId.keys(), ...prisonIdsIn(periodsInCustody ?? [])]),
      // Only real prisons are offered: NOMIS holding codes such as ZZGHI can appear in a period in custody.
      // Without Prison Register the codes are offered as they are, so the filter can still be used
      prisonsInLatestPeriod: toEstablishments(
        prisonIdsIn((periodsInCustody ?? []).slice(-1)).filter(
          prisonId => !prisonNames || nameByPrisonId.has(prisonId),
        ),
      ),
      complete: Boolean(prisonNames && periodsInCustody),
    }
  }

  /** The history can be shown without these, so a problem looking them up must not stop the page from loading */
  private async getPeriodsInCustodyIfAvailable(
    prisonerNumber: string,
    token: string,
  ): Promise<TimelinePeriod[] | null> {
    try {
      return await new PersonLocationApi(token).getPeriodsInCustody(prisonerNumber)
    } catch (error) {
      logger.error(
        error,
        'Could not look up periods in custody: adjudication history is shown without its prison filter',
      )
      return null
    }
  }

  private async getPrisonNamesIfAvailable(token: string): Promise<PrisonName[] | null> {
    try {
      return await new PrisonRegisterApi(token).getPrisonNames()
    } catch (error) {
      logger.error(error, 'Could not look up prison names: adjudication history is shown with prison codes')
      return null
    }
  }

  /** The prisons to offer in the adjudication history filter */
  async getEstablishmentsForHistoryFilter(
    prisoner: PrisonerResultSummary,
    prisonsInLatestPeriod: EstablishmentInformation[],
    user: User,
  ): Promise<EstablishmentInformation[]> {
    const restricted = await this.highProfilePrisonerService.isRestricted(
      { prisonerNumber: prisoner.prisonerNumber, prisonId: prisoner.agencyId },
      user,
    )
    if (!restricted) return prisonsInLatestPeriod
    return prisonsInLatestPeriod.filter(({ agency }) =>
      user.caseLoads?.some(caseLoad => caseLoad.caseLoadId === agency),
    )
  }

  async getAdjudicationHistory(
    prisoner: PrisonerResultSummary,
    allPrisons: EstablishmentInformation[],
    filter: AdjudicationHistoryFilter,
    pageRequest: ApiPageRequest,
    user: User,
  ): Promise<ApiPageResponse<ReportedAdjudication>> {
    const userRoles = await this.userService.getUserRoles(user.token)
    let { token } = user
    if (!hasAnyRole(['ADJUDICATIONS_REVIEWER'], userRoles)) {
      token = await this.hmppsAuthClient.getSystemClientToken(user.username)
    }
    const selectedAgencies = selectedAgenciesIn(filter)
    // The API returns nothing for prisons left out of this list. A prisoner can have charges on this booking from
    // before their latest period in custody, so without a selection it must not be cut down to the prisons offered
    // in the filter. A selection needs no other prisons, so it works even when allPrisons could not be looked up
    const agencyIds = selectedAgencies.length ? selectedAgencies : allPrisons.map(agencyInfo => agencyInfo.agency)

    let results = {} as ApiPageResponse<ReportedAdjudication>
    if (filter.bookingType === AdjudicationHistoryBookingType.ALL) {
      results = await new ManageAdjudicationsSystemTokensClient(token, user).getPrisonerAdjudicationHistoryAllBookings(
        prisoner.prisonerNumber,
        filter,
        pageRequest,
      )
    } else if (agencyIds.length === 0) {
      // Both prison lookups failed, so there is no prison to search. The page says the history may be incomplete
      return { size: pageRequest.size, number: pageRequest.number, totalElements: 0, content: [] }
    } else {
      results = await new ManageAdjudicationsSystemTokensClient(token, user).getPrisonerAdjudicationHistory(
        prisoner.bookingId,
        filter,
        agencyIds,
        pageRequest,
      )
    }

    // Filter results by selected agencies if any are provided in filter.agency (can be a string or comma-separated)
    if (selectedAgencies.length && Array.isArray(results.content)) {
      const filteredContent = results.content.filter(adjudication =>
        selectedAgencies.includes(adjudication.originatingAgencyId),
      )
      return {
        ...results,
        content: filteredContent,
        totalElements: filteredContent.length,
        size: filteredContent.length,
      }
    }

    return results
  }

  async getDis5Data(
    chargeNumber: string,
    prisonerNumber: string,
    bookingId: number,
    user: User,
  ): Promise<Dis5AdjudicationsAndMoneyPrintSupport> {
    const token = await this.hmppsAuthClient.getSystemClientToken(user.username)

    const [adjudicationsData, damageObligations, balances] = await Promise.all([
      new ManageAdjudicationsSystemTokensClient(token, user).getDataForDis5(chargeNumber),
      new PrisonApiClient(token).getDamageObligation(prisonerNumber),
      new PrisonApiClient(token).getBalances(bookingId),
    ])

    return {
      ...adjudicationsData,
      damageObligations,
      balances,
    }
  }
}
