import moment from 'moment'
import type { PermissionsService } from '@ministryofjustice/hmpps-prison-permissions-lib'
import ReportedAdjudicationsService from './reportedAdjudicationsService'

import PrisonerSearchClient from '../data/prisonerSearchClient'
import ManageAdjudicationsSystemTokensClient from '../data/manageAdjudicationsSystemTokensClient'
import HmppsAuthClient from '../data/hmppsAuthClient'
import CuriousApiService from './curiousApiService'
import LocationService from './locationService'
import {
  IssueStatus,
  OicHearingType,
  ReportedAdjudicationDISFormFilter,
  ReportedAdjudicationStatus,
  allStatuses,
} from '../data/ReportedAdjudicationResult'
import TestData from '../routes/testutils/testData'
import {
  HearingOutcomeCode,
  HearingOutcomePlea,
  OutcomeCode,
  OutcomeHistory,
  ReferralOutcomeCode,
} from '../data/HearingAndOutcomeResult'
import HmppsManageUsersClient, { User } from '../data/hmppsManageUsersClient'
import { AdjudicationHistoryBookingType } from '../data/AdjudicationHistoryData'
import UserService from './userService'
import { LocationsApiLocation } from '../data/PrisonLocationResult'
import HighProfilePrisonerService from './highProfilePrisonerService'
import config from '../config'
import { CommunicationNeedsApi } from '../data/communicationNeedsApi'

const testData = new TestData()

const getPrisoner = jest.fn()
const getLanguages = jest.fn()
const getReportedAdjudication = jest.fn()
const getNeurodiversitiesForReport = jest.fn()
const getPrisoners = jest.fn()
const getYourCompletedAdjudications = jest.fn()
const getAllCompletedAdjudications = jest.fn()
const createDraftFromCompleteAdjudication = jest.fn()
const getHearingsGivenAgencyAndDate = jest.fn()
const getReportedAdjudicationIssueData = jest.fn()
const getReportedAdjudicationPrintData = jest.fn()
const getAlertsForPrisoner = jest.fn()
const getPeriodsInCustody = jest.fn()
const getPrisonNames = jest.fn()
const getPrisonerAdjudicationHistory = jest.fn()
const getDamageObligation = jest.fn()
const getBalances = jest.fn()
const getDataForDis5 = jest.fn()
const createHearing = jest.fn()
const amendHearing = jest.fn()
const getTransferredAdjudications = jest.fn()
const checkHighProfilePrisonerStatuses = jest.fn()

jest.mock('../data/hmppsAuthClient')
jest.mock('../data/hmppsManageUsersClient')

jest.mock('../data/prisonApiClient', () => {
  return jest.fn().mockImplementation(() => {
    return {
      getDamageObligation,
      getBalances,
    }
  })
})
jest.mock('../data/communicationNeedsApi', () => ({
  CommunicationNeedsApi: jest.fn().mockImplementation(() => ({ getLanguages })),
}))
jest.mock('../data/prisonerSearchClient', () => {
  return jest.fn().mockImplementation(() => {
    return { getPrisoner, getPrisoners }
  })
})
jest.mock('../data/personLocationApi', () => ({
  PersonLocationApi: jest.fn().mockImplementation(() => ({ getPeriodsInCustody })),
}))
jest.mock('../data/prisonRegisterApi', () => ({
  PrisonRegisterApi: jest.fn().mockImplementation(() => ({ getPrisonNames })),
}))
jest.mock('../data/alertApiClient', () => {
  return jest.fn().mockImplementation(() => {
    return {
      getAlertsForPrisoner,
    }
  })
})
jest.mock('../data/manageAdjudicationsUserTokensClient', () => {
  return jest.fn().mockImplementation(() => {
    return {
      getAllCompletedAdjudications,
      createHearing,
      amendHearing,
      getTransferredAdjudications,
    }
  })
})
jest.mock('../data/manageAdjudicationsSystemTokensClient', () => {
  return jest.fn().mockImplementation(() => {
    return {
      getYourCompletedAdjudications,
      getReportedAdjudication,
      createDraftFromCompleteAdjudication,
      getHearingsGivenAgencyAndDate,
      getReportedAdjudicationIssueData,
      getReportedAdjudicationPrintData,
      getPrisonerAdjudicationHistory,
      getDataForDis5,
    }
  })
})
jest.mock('./curiousApiService', () => {
  return jest.fn().mockImplementation(() => {
    return { getNeurodiversitiesForReport }
  })
})

jest.mock('./locationService')
jest.mock('./userService')

const hmppsAuthClient = new HmppsAuthClient(null) as jest.Mocked<HmppsAuthClient>
const hmppsManageUsersClient = new HmppsManageUsersClient() as jest.Mocked<HmppsManageUsersClient>
const curiousApiService = new CuriousApiService() as jest.Mocked<CuriousApiService>
const locationService = new LocationService(null) as jest.Mocked<LocationService>
const userService = new UserService(null, null) as jest.Mocked<UserService>
// The real service, so that these tests cover the caseload rule as well as what is shown
const highProfilePrisonerService = new HighProfilePrisonerService({
  checkHighProfilePrisonerStatuses,
} as unknown as PermissionsService)

const token = 'token-1'
const user = {
  activeCaseLoadId: 'MDI',
  name: 'Test User',
  username: 'user1',
  token: 'token-1',
  authSource: 'auth',
  meta: {
    caseLoadId: 'MDI',
  },
} as unknown as User

const location: LocationsApiLocation = {
  id: 'location-1',
  prisonId: 'MDI',
  key: 'MDI-VISITS-CLO_VIS',
  localName: 'Closed Visits',
}

const agency = {
  agencyId: 'MDI',
  description: 'Moorland (HMP & YOI)',
  agencyType: 'PRISON',
  active: true,
}

const leeds = { ...agency, agencyId: 'LEI', description: 'Leeds (HMP)' }
const movedFromMoorlandToLeeds = [
  testData.periodInCustody(['MDI', '2030-11-01T10:00:00'], ['LEI', '2030-11-19T15:35:17']),
]

describe('reportedAdjudicationsService', () => {
  let service: ReportedAdjudicationsService

  beforeEach(() => {
    userService.getUserRoles.mockResolvedValue(['ADJUDICATIONS_REVIEWER'])
    hmppsAuthClient.getSystemClientToken.mockResolvedValue(token)
    locationService.getIncidentLocation.mockResolvedValue(location)
    locationService.getAgency.mockResolvedValue(agency)
    hmppsManageUsersClient.getUserFromUsername.mockResolvedValue(user)
    service = new ReportedAdjudicationsService(
      hmppsAuthClient,
      hmppsManageUsersClient,
      curiousApiService,
      locationService,
      userService,
      highProfilePrisonerService,
    )
  })

  afterEach(() => {
    jest.clearAllMocks()
  })

  describe('getYourCompletedAdjudications', () => {
    beforeEach(() => {
      const completedAdjudicationsContent = [
        testData.reportedAdjudication({
          chargeNumber: '2',
          prisonerNumber: 'G6123VU',
          dateTimeOfIncident: '2021-01-01T11:45:00',
          incidentStatement: {
            statement: 'My second incident',
          },
        }),
        testData.reportedAdjudication({
          chargeNumber: '1',
          prisonerNumber: 'G6174VU',
          dateTimeOfIncident: '2021-01-01T11:30:00',
          incidentStatement: {
            statement: 'My first incident',
          },
        }),
      ]
      const batchPrisonerDetails = [
        testData.prisonerResultSummary({
          offenderNo: 'G6123VU',
          firstName: 'JOHN',
          lastName: 'SMITH',
        }),
        testData.prisonerResultSummary({
          offenderNo: 'G6174VU',
          firstName: 'James',
          lastName: 'Moriarty',
        }),
      ]
      getPrisoners.mockResolvedValue(batchPrisonerDetails)
      getYourCompletedAdjudications.mockResolvedValue({
        size: 20,
        pageNumber: 0,
        totalElements: 2,
        content: completedAdjudicationsContent,
      })
    })

    it('returns the correct data', async () => {
      const result = await service.getYourCompletedAdjudications(
        user,
        {
          fromDate: moment('01/01/2021', 'DD/MM/YYYY'),
          toDate: moment('01/09/2021', 'DD/MM/YYYY'),
          status: ReportedAdjudicationStatus.AWAITING_REVIEW,
        },
        {
          size: 20,
          number: 0,
        },
      )
      const expectedAdjudicationContent = [
        testData.reportedAdjudication({
          chargeNumber: '2',
          prisonerNumber: 'G6123VU',
          dateTimeOfIncident: '2021-01-01T11:45:00',
          dateTimeOfDiscovery: '2021-01-01T11:45:00',
          incidentStatement: {
            statement: 'My second incident',
          },
          otherData: {
            displayName: 'Smith, John',
            formattedDateTimeOfIncident: '1 January 2021 - 11:45',
            formattedDateTimeOfDiscovery: '1 January 2021 - 11:45',
            formattedDateTimeOfScheduledHearing: ' - ',
            friendlyName: 'John Smith',
            statusDisplayName: 'Awaiting review',
            reportingOfficer: '',
            dateTimeOfIncident: '2021-01-01T11:45:00',
            dateTimeOfDiscovery: '2021-01-01T11:45:00',
            overrideAgencyName: null,
            originatingAgencyName: null,
            isReporterVersion: true,
          },
        }),
        testData.reportedAdjudication({
          chargeNumber: '1',
          prisonerNumber: 'G6174VU',
          dateTimeOfIncident: '2021-01-01T11:30:00',
          dateTimeOfDiscovery: '2021-01-01T11:30:00',
          incidentStatement: {
            statement: 'My first incident',
          },
          otherData: {
            displayName: 'Moriarty, James',
            formattedDateTimeOfIncident: '1 January 2021 - 11:30',
            formattedDateTimeOfDiscovery: '1 January 2021 - 11:30',
            formattedDateTimeOfScheduledHearing: ' - ',
            friendlyName: 'James Moriarty',
            statusDisplayName: 'Awaiting review',
            reportingOfficer: '',
            dateTimeOfIncident: '2021-01-01T11:30:00',
            dateTimeOfDiscovery: '2021-01-01T11:30:00',
            overrideAgencyName: null,
            originatingAgencyName: null,
            isReporterVersion: true,
          },
        }),
      ]

      const expected = {
        size: 20,
        pageNumber: 0,
        totalElements: 2,
        content: expectedAdjudicationContent,
      }

      expect(result).toEqual(expected)
    })
  })

  describe('getConfirmationDetails', () => {
    describe('with valid adjudication number', () => {
      beforeEach(() => {
        getReportedAdjudication.mockResolvedValue({
          reportedAdjudication: testData.reportedAdjudication({
            chargeNumber: '123',
            prisonerNumber: 'A1234AA',
            dateTimeOfIncident: '2021-10-28T15:40:25.884',
            incidentStatement: {
              statement: 'Example statement',
            },
            handoverDeadline: '2021-10-22T15:40:25.884',
          }),
        })

        getPrisoner.mockResolvedValue(
          testData.prisonerResultSummary({
            offenderNo: 'A1234AA',
            firstName: 'JOHN',
            lastName: 'SMITH',
          }),
        )
        getNeurodiversitiesForReport.mockResolvedValue(['Hearing impairment', 'Visual impairment'])
      })

      it('returns the correct data', async () => {
        locationService.getIncidentLocation.mockResolvedValue({
          localName: 'Adj',
        } as LocationsApiLocation)

        const result = await service.getConfirmationDetails('123', user)

        expect(result).toEqual({
          incidentAgencyName: 'Moorland (HMP & YOI)',
          incidentLocationName: 'Adj',
          incidentDate: '2021-10-28T15:40:25.884',
          prisonerAgencyName: 'Moorland (HMPYOI)',
          reportExpirationDateTime: '2021-10-22T15:40:25.884',
          prisonerLivingUnitName: '1-2-015',
          prisonerFirstName: 'JOHN',
          prisonerLastName: 'SMITH',
          prisonerNumber: 'A1234AA',
          prisonerNeurodiversities: ['Hearing impairment', 'Visual impairment'],
          statement: 'Example statement',
          reportingOfficer: 'T. User',
          isYouthOffender: false,
          createdDateTime: '2022-12-09T10:30:00',
          prisonName: 'MDI',
          nonParoleDate: '2029-12-09',
          bookingId: 123,
        })
      })

      it('makes the correct calls', async () => {
        await service.getConfirmationDetails('123', user)

        expect(ManageAdjudicationsSystemTokensClient).toHaveBeenCalledWith(token, user)
        expect(getReportedAdjudication).toHaveBeenCalledWith('123')
        expect(getPrisoner).toHaveBeenCalledWith('A1234AA')
        expect(getLanguages).not.toHaveBeenCalled()
        expect(getNeurodiversitiesForReport).toHaveBeenCalledWith('A1234AA', token)
      })
    })
  })

  describe('getPrisonerLanguages', () => {
    it('returns the preferred language and the other languages', async () => {
      getLanguages.mockResolvedValue({ preferredSpokenLanguage: 'Spanish', secondaryLanguages: ['French', 'German'] })

      expect(await service.getPrisonerLanguages('A1234AA', user)).toEqual({
        prisonerPreferredNonEnglishLanguage: 'Spanish',
        prisonerOtherLanguages: ['French', 'German'],
      })
      expect(CommunicationNeedsApi).toHaveBeenCalledWith(token)
      expect(getLanguages).toHaveBeenCalledWith('A1234AA')
    })

    it.each([['English'], [undefined]])('has no preferred language to show when it is %s', async preferred => {
      getLanguages.mockResolvedValue({ preferredSpokenLanguage: preferred, secondaryLanguages: [] })

      expect(await service.getPrisonerLanguages('A1234AA', user)).toEqual({
        prisonerPreferredNonEnglishLanguage: null,
        prisonerOtherLanguages: [],
      })
    })
  })

  describe('getAllCompletedAdjudications', () => {
    beforeEach(() => {
      const completedAdjudicationsContent = [
        testData.reportedAdjudication({
          chargeNumber: '1524427',
          prisonerNumber: 'A5041DY',
          dateTimeOfIncident: '2021-11-30T14:10:00',
          incidentStatement: { statement: 'Something happened' },
          locationUuid: 'location-1',
        }),
        testData.reportedAdjudication({
          chargeNumber: '1524425',
          prisonerNumber: 'G6415GD',
          dateTimeOfIncident: '2021-11-30T14:00:00',
          incidentStatement: { statement: 'Something happened' },
          locationUuid: 'location-1',
        }),
      ]
      const batchPrisonerDetails = [
        testData.prisonerResultSummary({
          offenderNo: 'A5041DY',
          firstName: 'Michael',
          lastName: 'Willis',
        }),
        testData.prisonerResultSummary({ offenderNo: 'G6415GD', firstName: 'Peter', lastName: 'Smith' }),
      ]
      hmppsManageUsersClient.getUserFromUsername.mockResolvedValue(testData.userFromUsername('TEST_GEN'))
      getPrisoners.mockResolvedValue(batchPrisonerDetails)
      getAllCompletedAdjudications.mockResolvedValue({
        size: 20,
        pageNumber: 0,
        totalElements: 2,
        content: completedAdjudicationsContent,
      })
    })
    it('looks up the prisoners in Prisoner Search with the system token', async () => {
      await service.getAllCompletedAdjudications(
        user,
        { fromDate: moment(), toDate: moment(), status: ReportedAdjudicationStatus.AWAITING_REVIEW },
        { size: 20, number: 0 },
      )
      expect(PrisonerSearchClient).toHaveBeenCalledWith(token)
      expect(getPrisoners).toHaveBeenCalledWith(['A5041DY', 'G6415GD'])
    })
    it('returns the data', async () => {
      const result = await service.getAllCompletedAdjudications(
        user,
        {
          fromDate: moment('01/01/2021', 'DD/MM/YYYY'),
          toDate: moment('01/01/2021', 'DD/MM/YYYY'),
          status: ReportedAdjudicationStatus.AWAITING_REVIEW,
        },
        {
          size: 20,
          number: 0,
        },
      )

      const expectedAdjudicationContent = [
        testData.reportedAdjudication({
          chargeNumber: '1524427',
          prisonerNumber: 'A5041DY',
          dateTimeOfIncident: '2021-11-30T14:10:00',
          incidentStatement: { statement: 'Something happened' },
          locationUuid: 'location-1',
          otherData: {
            displayName: 'Willis, Michael',
            friendlyName: 'Michael Willis',
            formattedDateTimeOfIncident: '30 November 2021 - 14:10',
            formattedDateTimeOfScheduledHearing: ' - ',
            statusDisplayName: 'Awaiting review',
            dateTimeOfIncident: '2021-11-30T14:10:00',
            formattedDateTimeOfDiscovery: '30 November 2021 - 14:10',
            dateTimeOfDiscovery: '2021-11-30T14:10:00',
            reportingOfficer: '',
            originatingAgencyName: 'Moorland (HMP & YOI)',
            overrideAgencyName: null,
          },
        }),
        testData.reportedAdjudication({
          chargeNumber: '1524425',
          prisonerNumber: 'G6415GD',
          dateTimeOfIncident: '2021-11-30T14:00:00',
          incidentStatement: { statement: 'Something happened' },
          locationUuid: 'location-1',
          otherData: {
            displayName: 'Smith, Peter',
            friendlyName: 'Peter Smith',
            formattedDateTimeOfIncident: '30 November 2021 - 14:00',
            formattedDateTimeOfScheduledHearing: ' - ',
            statusDisplayName: 'Awaiting review',
            dateTimeOfIncident: '2021-11-30T14:00:00',
            formattedDateTimeOfDiscovery: '30 November 2021 - 14:00',
            dateTimeOfDiscovery: '2021-11-30T14:00:00',
            reportingOfficer: '',
            originatingAgencyName: 'Moorland (HMP & YOI)',
            overrideAgencyName: null,
          },
        }),
      ]

      const expected = {
        size: 20,
        pageNumber: 0,
        totalElements: 2,
        content: expectedAdjudicationContent,
      }

      expect(result).toEqual(expected)
    })
  })

  describe('getPrisonerReport', () => {
    beforeEach(() => {
      createDraftFromCompleteAdjudication.mockResolvedValue({
        draftAdjudication: testData.draftAdjudication({
          id: 10,
          prisonerNumber: 'G6123VU',
          dateTimeOfIncident: '2021-11-04T07:20:00',
          incidentStatement: {
            statement: 'Statement for a test',
          },
        }),
      })
      locationService.getIncidentLocation.mockResolvedValue({
        id: '26996',
        prisonId: 'MDI',
        key: 'MDI-VISITS-CLO_VIS',
        localName: 'Closed Visits',
      })
      hmppsManageUsersClient.getUserFromUsername.mockResolvedValue(testData.userFromUsername('TEST_GEN'))
    })
    it('returns the correct information', async () => {
      const draftAdjudication = testData.draftAdjudication({
        id: 10,
        prisonerNumber: 'G6123VU',
        dateTimeOfIncident: '2021-11-16T07:21:00',
        dateTimeOfDiscovery: '2021-11-17T08:22:00',
        locationUuid: 'location-1',
        incidentStatement: {
          statement: 'Statement for a test',
        },
        incidentRole: {
          associatedPrisonersNumber: 'G6415GD',
          roleCode: '25b',
        },
        otherData: {
          createdDateTime: '2021-11-17T07:00:00',
        },
      })
      const result = await service.getPrisonerReport(user, draftAdjudication)
      const expectedResult = {
        reportDetails: [
          {
            label: 'Reporting officer',
            value: 'T. User',
          },
          {
            label: 'Date report submitted',
            value: '17 November 2021',
          },
          {
            label: 'Time report submitted',
            value: '07:00',
          },
        ],
        incidentDetails: [
          {
            label: 'Date of incident',
            value: '16 November 2021',
          },
          {
            label: 'Time of incident',
            value: '07:21',
          },
          {
            label: 'Location',
            value: 'Closed Visits, Moorland (HMP & YOI)',
          },
          {
            label: 'Date of discovery',
            value: '17 November 2021',
          },
          {
            label: 'Time of discovery',
            value: '08:22',
          },
        ],
        statement: 'Statement for a test',
        isYouthOffender: false,
      }
      expect(result).toEqual(expectedResult)
    })
    it('returns the correct information with created on behalf of officer', async () => {
      const draftAdjudication = testData.draftAdjudication({
        id: 10,
        prisonerNumber: 'G6123VU',
        dateTimeOfIncident: '2021-11-16T07:21:00',
        dateTimeOfDiscovery: '2021-11-17T08:22:00',
        locationUuid: 'location-1',
        incidentStatement: {
          statement: 'Statement for a test',
        },
        incidentRole: {
          associatedPrisonersNumber: 'G6415GD',
          roleCode: '25b',
        },
        createdOnBehalfOfOfficer: 'some officer',
        createdOnBehalfOfReason: 'some reason',
        otherData: {
          createdDateTime: '2021-11-17T07:00:00',
        },
      })
      const result = await service.getPrisonerReport(user, draftAdjudication)
      const expectedResult = {
        reportDetails: [
          {
            label: 'Reporting officer',
            value: 'T. User on behalf of some officer',
          },
          {
            label: 'Date report submitted',
            value: '17 November 2021',
          },
          {
            label: 'Time report submitted',
            value: '07:00',
          },
        ],
        incidentDetails: [
          {
            label: 'Date of incident',
            value: '16 November 2021',
          },
          {
            label: 'Time of incident',
            value: '07:21',
          },
          {
            label: 'Location',
            value: 'Closed Visits, Moorland (HMP & YOI)',
          },
          {
            label: 'Date of discovery',
            value: '17 November 2021',
          },
          {
            label: 'Time of discovery',
            value: '08:22',
          },
        ],
        statement: 'Statement for a test',
        isYouthOffender: false,
      }
      expect(result).toEqual(expectedResult)
    })
  })

  describe('getReviewDetails', () => {
    beforeEach(() => {
      hmppsManageUsersClient.getUserFromUsername.mockResolvedValue(testData.userFromUsername('TEST_GEN'))
    })
    const adjudicationData = (
      status: ReportedAdjudicationStatus,
      reviewedByUserId: string = null,
      statusReason: string = null,
      statusDetails: string = null,
    ) => {
      return testData.reportedAdjudication({
        chargeNumber: '123',
        prisonerNumber: 'G6123VU',
        status,
        otherData: {
          reviewedByUserId,
          statusReason,
          statusDetails,
        },
      })
    }
    it('returns the correct information for a returned adjudication', async () => {
      const result = await service.getReviewDetails(
        adjudicationData(ReportedAdjudicationStatus.RETURNED, 'TEST_GEN', 'offence', 'wrong'),
        user,
      )
      const expectedResult = {
        reviewStatus: 'Returned',
        reviewSummary: [
          {
            label: 'Last reviewed by',
            value: 'T. User',
          },
          {
            label: 'Reason for return',
            value: 'Incorrect offence chosen',
          },
          {
            label: 'Details',
            value: 'wrong',
          },
        ],
      }
      expect(result).toEqual(expectedResult)
    })
    it('returns the correct information for an adjudication awaiting review', async () => {
      const result = await service.getReviewDetails(adjudicationData(ReportedAdjudicationStatus.AWAITING_REVIEW), user)
      const expectedResult = {
        reviewStatus: 'Awaiting review',
      }
      expect(result).toEqual(expectedResult)
    })
    it('returns the correct information for an accepted adjudication', async () => {
      const result = await service.getReviewDetails(
        adjudicationData(ReportedAdjudicationStatus.ACCEPTED, 'TEST_GEN'),
        user,
      )
      const expectedResult = {
        reviewStatus: 'Accepted',
        reviewSummary: [
          {
            label: 'Last reviewed by',
            value: 'T. User',
          },
        ],
      }
      expect(result).toEqual(expectedResult)
    })
    it('returns the correct information for an unscheduled adjudication', async () => {
      const result = await service.getReviewDetails(
        adjudicationData(ReportedAdjudicationStatus.UNSCHEDULED, 'TEST_GEN'),
        user,
      )
      const expectedResult = {
        reviewStatus: 'Unscheduled',
        reviewSummary: [
          {
            label: 'Last reviewed by',
            value: 'T. User',
          },
        ],
      }
      expect(result).toEqual(expectedResult)
    })
    it('returns the correct information for an scheduled adjudication', async () => {
      const result = await service.getReviewDetails(
        adjudicationData(ReportedAdjudicationStatus.SCHEDULED, 'TEST_GEN'),
        user,
      )
      const expectedResult = {
        reviewStatus: 'Scheduled',
        reviewSummary: [
          {
            label: 'Last reviewed by',
            value: 'T. User',
          },
        ],
      }
      expect(result).toEqual(expectedResult)
    })
    it('returns the correct information for a rejected adjudication', async () => {
      const result = await service.getReviewDetails(
        adjudicationData(
          ReportedAdjudicationStatus.REJECTED,
          'TEST_GEN',
          'alternative',
          'Not worthy of adjudication, give them a fine instead.',
        ),
        user,
      )
      const expectedResult = {
        reviewStatus: 'Rejected',
        reviewSummary: [
          {
            label: 'Last reviewed by',
            value: 'T. User',
          },
          {
            label: 'Reason for rejection',
            value: 'Should be dealt with in another way',
          },
          {
            label: 'Details',
            value: 'Not worthy of adjudication, give them a fine instead.',
          },
        ],
      }
      expect(result).toEqual(expectedResult)
    })
  })
  describe('getAdjudicationDISFormData', () => {
    it('success - confirm DIS1/2 has been issued page', async () => {
      getReportedAdjudicationIssueData.mockResolvedValue({
        reportedAdjudications: [
          testData.reportedAdjudication({
            chargeNumber: '1524493',
            prisonerNumber: 'G6123VU',
            dateTimeOfIncident: '2023-02-05T06:00:00',
            hearings: [testData.singleHearing({ dateTimeOfHearing: '2023-02-06T10:00:00' })],
          }),
        ],
      })
      getPrisoners.mockResolvedValue([testData.simplePrisoner('G6123VU', 'JOHN', 'SMITH', '1-0-015')])
      const defaultFilter: ReportedAdjudicationDISFormFilter = {
        fromDate: moment('03/02/2023', 'DD/MM/YYYY'),
        toDate: moment('05/02/2021', 'DD/MM/YYYY'),
        locationId: null,
        issueStatus: [IssueStatus.ISSUED, IssueStatus.NOT_ISSUED],
      }
      const result = await service.getAdjudicationDISFormData(user, defaultFilter, false)
      expect(result).toEqual([
        testData.reportedAdjudication({
          chargeNumber: '1524493',
          prisonerNumber: 'G6123VU',
          dateTimeOfIncident: '2023-02-05T06:00:00',
          hearings: [testData.singleHearing({ dateTimeOfHearing: '2023-02-06T10:00:00' })],
          otherData: {
            displayName: 'Smith, John',
            friendlyName: 'John Smith',
            issueStatus: IssueStatus.NOT_ISSUED,
            formsAlreadyIssued: false,
            dateTimeOfIssue: null,
            formattedDateTimeOfIssue: null,
            issuingOfficer: '',
            prisonerLocation: '1-0-015',
            dateTimeOfDiscovery: '2023-02-05T06:00:00',
            formattedDateTimeOfDiscovery: '5 February 2023 - 06:00',
            dateTimeOfFirstHearing: null,
            formattedDateTimeOfFirstHearing: null,
            relevantAlerts: null,
            formattedDisIssueHistory: [],
          },
        }),
      ])
    })
    it('success - print DIS1/2 forms page', async () => {
      getReportedAdjudicationPrintData.mockResolvedValue({
        reportedAdjudications: [
          testData.reportedAdjudication({
            chargeNumber: '1524493',
            prisonerNumber: 'G6123VU',
            dateTimeOfIncident: '2023-02-05T06:00:00',
            hearings: [testData.singleHearing({ dateTimeOfHearing: '2023-02-06T10:00:00' })],
          }),
        ],
      })
      getPrisoners.mockResolvedValue([testData.simplePrisoner('G6123VU', 'JOHN', 'SMITH', '1-0-015')])
      getAlertsForPrisoner.mockResolvedValue([])
      const defaultFilter: ReportedAdjudicationDISFormFilter = {
        fromDate: moment('03/02/2023', 'DD/MM/YYYY'),
        toDate: moment('05/02/2021', 'DD/MM/YYYY'),
        locationId: null,
        issueStatus: [IssueStatus.ISSUED, IssueStatus.NOT_ISSUED],
      }
      const result = await service.getAdjudicationDISFormData(user, defaultFilter, true)
      expect(result).toEqual([
        testData.reportedAdjudication({
          chargeNumber: '1524493',
          prisonerNumber: 'G6123VU',
          dateTimeOfIncident: '2023-02-05T06:00:00',
          hearings: [testData.singleHearing({ dateTimeOfHearing: '2023-02-06T10:00:00' })],
          otherData: {
            displayName: 'Smith, John',
            friendlyName: 'John Smith',
            issueStatus: IssueStatus.NOT_ISSUED,
            formsAlreadyIssued: false,
            dateTimeOfIssue: null,
            formattedDateTimeOfIssue: null,
            issuingOfficer: '',
            prisonerLocation: '1-0-015',
            dateTimeOfDiscovery: '2023-02-05T06:00:00',
            formattedDateTimeOfDiscovery: '5 February 2023 - 06:00',
            dateTimeOfFirstHearing: null,
            formattedDateTimeOfFirstHearing: null,
            relevantAlerts: [],
            formattedDisIssueHistory: [],
          },
        }),
      ])
    })
    it('deals with no prisoners - confirm DIS1/2 issued page', async () => {
      getReportedAdjudicationIssueData.mockResolvedValue({
        reportedAdjudications: [
          testData.reportedAdjudication({
            chargeNumber: '1524493',
            prisonerNumber: 'G6415GD',
            dateTimeOfIncident: '2023-02-05T06:00:00',
            hearings: [testData.singleHearing({ dateTimeOfHearing: '2023-02-06T10:00:00' })],
          }),
        ],
      })
      getPrisoners.mockResolvedValue([])
      const defaultFilter: ReportedAdjudicationDISFormFilter = {
        fromDate: moment('01/01/2021', 'DD/MM/YYYY'),
        toDate: moment('01/01/2021', 'DD/MM/YYYY'),
        locationId: null,
        issueStatus: [IssueStatus.ISSUED, IssueStatus.NOT_ISSUED],
      }
      const result = await service.getAdjudicationDISFormData(user, defaultFilter, false)
      expect(result).toEqual([
        testData.reportedAdjudication({
          chargeNumber: '1524493',
          prisonerNumber: 'G6415GD',
          dateTimeOfIncident: '2023-02-05T06:00:00',
          hearings: [testData.singleHearing({ dateTimeOfHearing: '2023-02-06T10:00:00' })],
          otherData: {
            displayName: 'Unknown',
            friendlyName: 'Unknown',
            issueStatus: IssueStatus.NOT_ISSUED,
            formsAlreadyIssued: false,
            dateTimeOfIssue: null,
            formattedDateTimeOfIssue: null,
            issuingOfficer: '',
            prisonerLocation: 'Unknown',
            dateTimeOfDiscovery: '2023-02-05T06:00:00',
            formattedDateTimeOfDiscovery: '5 February 2023 - 06:00',
            dateTimeOfFirstHearing: null,
            formattedDateTimeOfFirstHearing: null,
            relevantAlerts: null,
            formattedDisIssueHistory: [],
          },
        }),
      ])
    })
    it('deals with no prisoners - print DIS1/2 page', async () => {
      getReportedAdjudicationPrintData.mockResolvedValue({
        reportedAdjudications: [
          testData.reportedAdjudication({
            chargeNumber: '1524493',
            prisonerNumber: 'G6415GD',
            dateTimeOfIncident: '2023-02-05T06:00:00',
            hearings: [testData.singleHearing({ dateTimeOfHearing: '2023-02-06T10:00:00' })],
          }),
        ],
      })
      getPrisoners.mockResolvedValue([])
      getAlertsForPrisoner.mockResolvedValue([])
      const defaultFilter: ReportedAdjudicationDISFormFilter = {
        fromDate: moment('01/01/2021', 'DD/MM/YYYY'),
        toDate: moment('01/01/2021', 'DD/MM/YYYY'),
        locationId: null,
        issueStatus: [IssueStatus.ISSUED, IssueStatus.NOT_ISSUED],
      }
      const result = await service.getAdjudicationDISFormData(user, defaultFilter, true)
      expect(result).toEqual([
        testData.reportedAdjudication({
          chargeNumber: '1524493',
          prisonerNumber: 'G6415GD',
          dateTimeOfIncident: '2023-02-05T06:00:00',
          hearings: [testData.singleHearing({ dateTimeOfHearing: '2023-02-06T10:00:00' })],
          otherData: {
            displayName: 'Unknown',
            friendlyName: 'Unknown',
            issueStatus: IssueStatus.NOT_ISSUED,
            formsAlreadyIssued: false,
            dateTimeOfIssue: null,
            formattedDateTimeOfIssue: null,
            issuingOfficer: '',
            prisonerLocation: 'Unknown',
            dateTimeOfDiscovery: '2023-02-05T06:00:00',
            formattedDateTimeOfDiscovery: '5 February 2023 - 06:00',
            dateTimeOfFirstHearing: null,
            formattedDateTimeOfFirstHearing: null,
            relevantAlerts: [],
            formattedDisIssueHistory: [],
          },
        }),
      ])
    })
  })
  describe('getOutcomesHistory', () => {
    const prisonerInCaseload = { prisonerNumber: 'G6123VU', agencyId: 'MDI' }

    it('returns empty array if there is no history present', async () => {
      const result = await service.getOutcomesHistory([], prisonerInCaseload, user)
      expect(result).toEqual([])
    })
    it('returns the correct data when everything is available except location name', async () => {
      locationService.getIncidentLocation.mockResolvedValue({
        localName: '',
      } as LocationsApiLocation)

      const hearingOutcome = testData.hearingOutcome({
        adjudicator: 'Jacob Marley',
        code: HearingOutcomeCode.COMPLETE,
        optionalItems: {
          plea: HearingOutcomePlea.GUILTY,
        },
      })
      const history = [
        {
          hearing: testData.singleHearing({
            dateTimeOfHearing: '2023-06-23T18:00:00',
            outcome: hearingOutcome,
            oicHearingType: OicHearingType.INAD_ADULT,
          }),

          outcome: {
            outcome: testData.outcome({
              code: OutcomeCode.CHARGE_PROVED,
              quashedReason: undefined,
              reason: undefined,
            }),
          },
        },
      ]
      const result = await service.getOutcomesHistory(history, prisonerInCaseload, user)
      const expectedResult = [
        {
          hearing: {
            agencyId: 'MDI',
            convertedAdjudicator: null as void,
            dateTimeOfHearing: '2023-06-23T18:00:00',
            id: 101,
            locationUuid: 'location-1',
            locationName: 'Moorland (HMP & YOI)',
            oicHearingType: OicHearingType.INAD_ADULT,
            outcome: {
              adjudicator: 'Jacob Marley',
              code: HearingOutcomeCode.COMPLETE,
              id: 1,
              plea: HearingOutcomePlea.GUILTY,
            },
          },
          outcome: {
            code: OutcomeCode.CHARGE_PROVED,
            details: 'Some details',
            id: 1,
          },
        },
      ]
      expect(result).toEqual(expectedResult)
    })
    it('returns the correct data when everything is available', async () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      locationService.getIncidentLocation.mockResolvedValue(testData.residentialLocations()[0] as any)
      locationService.getIncidentLocation.mockResolvedValue({
        id: 'location-1',
        localName: 'Houseblock 1',
      } as LocationsApiLocation)
      const hearingOutcome = testData.hearingOutcome({
        adjudicator: 'Jacob Marley',
        code: HearingOutcomeCode.COMPLETE,
        optionalItems: {
          plea: HearingOutcomePlea.GUILTY,
        },
      })
      const history = [
        {
          hearing: testData.singleHearing({
            dateTimeOfHearing: '2023-06-23T18:00:00',
            outcome: hearingOutcome,
            oicHearingType: OicHearingType.INAD_ADULT,
            locationUuid: 'location-1',
          }),

          outcome: {
            outcome: testData.outcome({
              code: OutcomeCode.CHARGE_PROVED,
              quashedReason: undefined,
              reason: undefined,
            }),
          },
        },
      ]
      const result = await service.getOutcomesHistory(history, prisonerInCaseload, user)
      const expectedResult = [
        {
          hearing: {
            agencyId: 'MDI',
            convertedAdjudicator: null as void,
            dateTimeOfHearing: '2023-06-23T18:00:00',
            id: 101,
            locationUuid: 'location-1',
            locationName: 'Houseblock 1, Moorland (HMP & YOI)',
            oicHearingType: OicHearingType.INAD_ADULT,
            outcome: {
              adjudicator: 'Jacob Marley',
              code: HearingOutcomeCode.COMPLETE,
              id: 1,
              plea: HearingOutcomePlea.GUILTY,
            },
          },
          outcome: {
            code: OutcomeCode.CHARGE_PROVED,
            details: 'Some details',
            id: 1,
          },
        },
      ]
      expect(result).toEqual(expectedResult)
    })
  })
  describe('getLastOutcomeItem', () => {
    it('returns the only item if there is only one outcome on the adjudication', async () => {
      getReportedAdjudication.mockResolvedValue({
        reportedAdjudication: testData.reportedAdjudication({
          chargeNumber: '123',
          prisonerNumber: 'A1234AA',
          status: ReportedAdjudicationStatus.CHARGE_PROVED,
          dateTimeOfIncident: '2021-10-28T15:40:25.884',
          outcomes: [
            {
              hearing: testData.singleHearing({
                dateTimeOfHearing: '2023-03-10T22:00:00',
                outcome: testData.hearingOutcome({
                  code: HearingOutcomeCode.COMPLETE,
                }),
              }),
              outcome: {
                outcome: testData.outcome({}),
              },
            },
          ],
        }),
      })
      const result = await service.getLastOutcomeItem('123', [ReportedAdjudicationStatus.CHARGE_PROVED], user)
      expect(result).toEqual({
        hearing: testData.singleHearing({
          dateTimeOfHearing: '2023-03-10T22:00:00',
          outcome: testData.hearingOutcome({
            code: HearingOutcomeCode.COMPLETE,
          }),
        }),
        outcome: {
          outcome: testData.outcome({}),
        },
      })
    })
    it('returns the final item in the outcomes array if there are numerous available', async () => {
      getReportedAdjudication.mockResolvedValue({
        reportedAdjudication: testData.reportedAdjudication({
          chargeNumber: '123',
          prisonerNumber: 'A1234AA',
          status: ReportedAdjudicationStatus.CHARGE_PROVED,
          dateTimeOfIncident: '2021-10-28T15:40:25.884',
          outcomes: [
            {
              hearing: testData.singleHearing({
                dateTimeOfHearing: '2023-03-14T18:00:00',
                outcome: testData.hearingOutcome({
                  code: HearingOutcomeCode.REFER_INAD,
                }),
              }),
              outcome: {
                outcome: testData.outcome({
                  code: OutcomeCode.REFER_INAD,
                }),
                referralOutcome: testData.referralOutcome({
                  code: ReferralOutcomeCode.SCHEDULE_HEARING,
                }),
              },
            },
            {
              hearing: testData.singleHearing({
                dateTimeOfHearing: '2023-03-15T15:00:00',
                outcome: testData.hearingOutcome({
                  code: HearingOutcomeCode.COMPLETE,
                }),
              }),
              outcome: {
                outcome: testData.outcome({
                  code: OutcomeCode.CHARGE_PROVED,
                }),
              },
            },
          ],
        }),
      })
      const result = await service.getLastOutcomeItem('123', [ReportedAdjudicationStatus.CHARGE_PROVED], user)
      expect(result).toEqual({
        hearing: testData.singleHearing({
          dateTimeOfHearing: '2023-03-15T15:00:00',
          outcome: testData.hearingOutcome({
            code: HearingOutcomeCode.COMPLETE,
          }),
        }),
        outcome: {
          outcome: testData.outcome({
            code: OutcomeCode.CHARGE_PROVED,
          }),
        },
      })
    })
    it('returns an empty object if the last item in the outcomes array does not match the current status', async () => {
      getReportedAdjudication.mockResolvedValue({
        reportedAdjudication: testData.reportedAdjudication({
          chargeNumber: '123',
          prisonerNumber: 'A1234AA',
          status: ReportedAdjudicationStatus.ADJOURNED,
          dateTimeOfIncident: '2021-10-28T15:40:25.884',
          outcomes: [
            {
              hearing: testData.singleHearing({
                dateTimeOfHearing: '2023-03-10T22:00:00',
                outcome: testData.hearingOutcome({
                  code: HearingOutcomeCode.ADJOURN,
                }),
              }),
            },
          ] as OutcomeHistory,
        }),
      })
      const result = await service.getLastOutcomeItem('123', [ReportedAdjudicationStatus.CHARGE_PROVED], user)
      expect(result).toEqual({})
    })
  })
  describe('getLatestHearing', () => {
    it('it returns an empty object if there are no hearings already', async () => {
      getReportedAdjudication.mockResolvedValue({
        reportedAdjudication: testData.reportedAdjudication({
          chargeNumber: '123',
          prisonerNumber: 'A1234AA',
          status: ReportedAdjudicationStatus.UNSCHEDULED,
          dateTimeOfIncident: '2021-10-28T15:40:25.884',
        }),
      })
      const result = await service.getLatestHearing('123', user)
      expect(result).toEqual({})
    })
    it('returns the latest hearing if there are some present', async () => {
      getReportedAdjudication.mockResolvedValue({
        reportedAdjudication: testData.reportedAdjudication({
          chargeNumber: '123',
          prisonerNumber: 'A1234AA',
          status: ReportedAdjudicationStatus.SCHEDULED,
          dateTimeOfIncident: '2023-03-20T10:00:00',
          hearings: [
            testData.singleHearing({
              dateTimeOfHearing: '2023-03-21T10:05:00',
            }),
            testData.singleHearing({
              dateTimeOfHearing: '2023-03-21T19:00:00',
            }),
          ],
        }),
      })
      const result = await service.getLatestHearing('123', user)
      expect(result).toEqual(
        testData.singleHearing({
          dateTimeOfHearing: '2023-03-21T19:00:00',
        }),
      )
    })
  })
  describe('getLatestNonMatchingHearing', () => {
    it('it returns an empty object if there are no hearings', async () => {
      getReportedAdjudication.mockResolvedValue({
        reportedAdjudication: testData.reportedAdjudication({
          chargeNumber: '123',
          prisonerNumber: 'A1234AA',
          status: ReportedAdjudicationStatus.UNSCHEDULED,
          dateTimeOfIncident: '2021-10-28T15:40:25.884',
        }),
      })
      const result = await service.getLatestNonMatchingHearing('123', 1, user)
      expect(result).toEqual({})
    })
    it('it returns an empty object if there is a hearing, but it is the matching one', async () => {
      getReportedAdjudication.mockResolvedValue({
        reportedAdjudication: testData.reportedAdjudication({
          chargeNumber: '123',
          prisonerNumber: 'A1234AA',
          status: ReportedAdjudicationStatus.UNSCHEDULED,
          dateTimeOfIncident: '2021-10-28T15:40:25.884',
          hearings: [
            testData.singleHearing({
              dateTimeOfHearing: '2023-03-21T19:00:00',
              id: 1,
            }),
          ],
        }),
      })
      const result = await service.getLatestNonMatchingHearing('123', 1, user)
      expect(result).toEqual({})
    })
    it('returns the latest hearing that does not match the one being compared', async () => {
      getReportedAdjudication.mockResolvedValue({
        reportedAdjudication: testData.reportedAdjudication({
          chargeNumber: '123',
          prisonerNumber: 'A1234AA',
          status: ReportedAdjudicationStatus.SCHEDULED,
          dateTimeOfIncident: '2023-03-20T10:00:00',
          hearings: [
            testData.singleHearing({
              dateTimeOfHearing: '2023-03-21T10:05:00',
              id: 1,
            }),
            testData.singleHearing({
              dateTimeOfHearing: '2023-03-21T19:00:00',
              id: 2,
            }),
          ],
        }),
      })
      const result = await service.getLatestNonMatchingHearing('123', 2, user)
      expect(result).toEqual(
        testData.singleHearing({
          dateTimeOfHearing: '2023-03-21T10:05:00',
          id: 1,
        }),
      )
    })
  })
  describe('getLatestTransfer', () => {
    const discoveredAt = '2030-11-19T10:05:00'
    const getLatestTransfer = () => service.getLatestTransfer('A1234AA', 'LEI', discoveredAt, user)

    beforeEach(() => {
      locationService.getAgency.mockResolvedValue(leeds)
      getPrisoner.mockResolvedValue(testData.simplePrisoner('A1234AA', 'Harry', 'Potter', '1-2-015'))
    })

    it.each([
      ['has never been in custody', []],
      ['has not been to that prison', [testData.periodInCustody(['MDI', '2030-11-01T10:00:00'])]],
      [
        'was only there before the incident was discovered',
        [testData.periodInCustody(['LEI', '2030-11-01T10:00:00'], ['MDI', '2030-11-19T09:00:00'])],
      ],
    ])('returns null if the prisoner %s', async (_, periods) => {
      getPeriodsInCustody.mockResolvedValue(periods)
      expect(await getLatestTransfer()).toEqual(null)
    })

    it('finds a transfer later on the day the incident was discovered', async () => {
      getPeriodsInCustody.mockResolvedValue(movedFromMoorlandToLeeds)
      expect(await getLatestTransfer()).toEqual({
        movementDate: '19 November 2030',
        toAgencyDescription: 'Leeds (HMP)',
        prisonerName: 'Harry Potter',
      })
    })

    it('uses the most recent arrival if the prisoner has been to that prison more than once', async () => {
      getPeriodsInCustody.mockResolvedValue([
        testData.periodInCustody(['MDI', '2030-11-01T10:00:00'], ['LEI', '2030-11-20T10:00:00']),
        testData.periodInCustody(
          ['LEI', '2030-12-01T10:00:00'],
          ['MDI', '2030-12-05T10:00:00'],
          ['LEI', '2030-12-10T10:00:00'],
          ['BXI', '2030-12-12T10:00:00'],
        ),
      ])
      expect((await getLatestTransfer()).movementDate).toEqual('10 December 2030')
    })
  })
  describe('getTransferBannerInfo', () => {
    it('if there is no overrideAgencyId, should return content as null', async () => {
      const reportedAdjudication = testData.reportedAdjudication({
        chargeNumber: '123',
        prisonerNumber: 'G6123VU',
        status: ReportedAdjudicationStatus.UNSCHEDULED,
        overrideAgencyId: null,
        otherData: {
          transferableActionsAllowed: true,
        },
      })
      const result = await service.getTransferBannerInfo(reportedAdjudication, user)
      expect(result).toEqual({
        originatingAgencyToAddOutcome: false,
        transferBannerContent: null,
      })
    })
    it('if the user is based in the agency where the adjudication was created', async () => {
      locationService.getAgency.mockResolvedValue(leeds)
      getPeriodsInCustody.mockResolvedValue(movedFromMoorlandToLeeds)
      getPrisoner.mockResolvedValue(testData.simplePrisoner('G6123VU', 'Harry', 'Potter', '1-2-015'))

      const reportedAdjudication = testData.reportedAdjudication({
        chargeNumber: '123',
        prisonerNumber: 'G6123VU',
        status: ReportedAdjudicationStatus.UNSCHEDULED,
        otherData: {
          overrideAgencyId: 'LEI',
          transferableActionsAllowed: true,
        },
      })
      const result = await service.getTransferBannerInfo(reportedAdjudication, user)
      expect(result).toEqual({
        originatingAgencyToAddOutcome: false,
        transferBannerContent: 'Harry Potter was transferred to Leeds (HMP) on 19 November 2030',
      })
    })
    it.each([
      ['the transfer cannot be found', () => getPeriodsInCustody.mockResolvedValue([])],
      ['the Person Location API has a problem', () => getPeriodsInCustody.mockRejectedValue(new Error('Error'))],
    ])('if the user is based in the agency where the adjudication was created, but %s', async (_, mockPeriods) => {
      mockPeriods()
      getPrisoner.mockResolvedValue(testData.simplePrisoner('G6123VU', 'Harry', 'Potter', '1-2-015'))

      const reportedAdjudication = testData.reportedAdjudication({
        chargeNumber: '123',
        prisonerNumber: 'G6123VU',
        status: ReportedAdjudicationStatus.UNSCHEDULED,
        otherData: {
          overrideAgencyId: 'LEI',
          transferableActionsAllowed: true,
        },
      })
      const result = await service.getTransferBannerInfo(reportedAdjudication, user)
      expect(result).toEqual({
        originatingAgencyToAddOutcome: false,
        transferBannerContent: 'This prisoner was transferred to another establishment.',
      })
    })
    it('if the user is based in the agency where the adjudication has been transferred to', async () => {
      const reportedAdjudication = testData.reportedAdjudication({
        chargeNumber: '123',
        prisonerNumber: 'G6123VU',
        status: ReportedAdjudicationStatus.UNSCHEDULED,
        otherData: {
          overrideAgencyId: 'LEI',
          transferableActionsAllowed: true,
        },
      })
      const userInLeeds = {
        activeCaseLoadId: 'LEI',
        name: '',
        username: 'user1',
        token: 'token-1',
        authSource: 'auth',
        meta: {
          caseLoadId: 'LEI',
        },
      } as unknown as User
      const result = await service.getTransferBannerInfo(reportedAdjudication, userInLeeds)
      expect(result).toEqual({
        originatingAgencyToAddOutcome: false,
        transferBannerContent: 'This incident was reported at Moorland (HMP & YOI)',
      })
    })
    it('user based in override, transferableActionsAllowed false as hearing present without outcome', async () => {
      const reportedAdjudication = testData.reportedAdjudication({
        chargeNumber: '123',
        prisonerNumber: 'G6123VU',
        status: ReportedAdjudicationStatus.SCHEDULED,
        otherData: {
          overrideAgencyId: 'LEI',
          transferableActionsAllowed: false,
        },
      })
      const userInLeeds = {
        activeCaseLoadId: 'LEI',
        name: '',
        username: 'user1',
        token: 'token-1',
        authSource: 'auth',
        meta: {
          caseLoadId: 'LEI',
        },
      } as unknown as User
      const result = await service.getTransferBannerInfo(reportedAdjudication, userInLeeds)
      expect(result).toEqual({
        originatingAgencyToAddOutcome: true,
        transferBannerContent: 'This incident was reported at Moorland (HMP & YOI)',
      })
    })
  })
  describe('prison names on lists of reports', () => {
    const errorFromPrisonRegister = (responseStatus: number) => Object.assign(new Error('Error'), { responseStatus })

    const mockPrisonRegister = (responseStatus: number) =>
      locationService.getAgency.mockImplementation(async agencyId => {
        if (agencyId === 'MDI') return agency
        throw errorFromPrisonRegister(responseStatus)
      })

    beforeEach(() => getPrisoners.mockResolvedValue([]))

    it('shows transferred reports for prisoners who are not in a prison, or whose prison is not known', async () => {
      mockPrisonRegister(404)
      getTransferredAdjudications.mockResolvedValue({
        content: ['OUT', 'TRN', 'XYZ', 'MDI'].map(overrideAgencyId =>
          testData.reportedAdjudication({ chargeNumber: '1', prisonerNumber: 'A1234AA', overrideAgencyId }),
        ),
      })

      const { content } = await service.getTransferredAdjudicationReports(user, null, null)

      expect(content.map(report => [report.originatingAgencyName, report.overrideAgencyName])).toEqual([
        ['Moorland (HMP & YOI)', 'Outside'],
        ['Moorland (HMP & YOI)', 'In transit'],
        ['Moorland (HMP & YOI)', 'XYZ'],
        ['Moorland (HMP & YOI)', 'Moorland (HMP & YOI)'],
      ])
      expect(locationService.getAgency.mock.calls.map(([agencyId]) => agencyId)).toEqual(['MDI', 'XYZ'])
    })

    it('shows a completed report when Prison Register does not know the prison code', async () => {
      mockPrisonRegister(404)
      getAllCompletedAdjudications.mockResolvedValue({
        content: [
          {
            ...testData.reportedAdjudication({ chargeNumber: '1', prisonerNumber: 'A1234AA' }),
            originatingAgencyId: 'XYZ',
          },
        ],
      })

      const { content } = await service.getAllCompletedAdjudications(user, null, null)

      expect(content[0].originatingAgencyName).toEqual('XYZ')
    })

    it('still fails when Prison Register has a problem', async () => {
      mockPrisonRegister(503)
      getTransferredAdjudications.mockResolvedValue({
        content: [
          testData.reportedAdjudication({ chargeNumber: '1', prisonerNumber: 'A1234AA', overrideAgencyId: 'LEI' }),
        ],
      })

      await expect(service.getTransferredAdjudicationReports(user, null, null)).rejects.toMatchObject({
        responseStatus: 503,
      })
    })
  })

  describe('high-profile prisoners', () => {
    const wasEnabled = config.features.highProfilePrisonersEnabled
    const userWithCaseLoads = { ...user, caseLoads: [{ caseLoadId: 'MDI' }] } as User
    const agencyNames: Record<string, string> = { MDI: 'Moorland (HMP & YOI)', LEI: 'Leeds (HMP)' }

    beforeEach(() => {
      config.features.highProfilePrisonersEnabled = true
      checkHighProfilePrisonerStatuses.mockImplementation(
        async (prisonerNumbers: string[]) => new Set(prisonerNumbers.filter(number => number === 'G6123VU')),
      )
      locationService.getAgency.mockImplementation(async agencyId => ({
        ...agency,
        agencyId,
        description: agencyNames[agencyId],
      }))
      locationService.getIncidentLocation.mockImplementation(
        async locationUuid => ({ id: locationUuid, localName: 'Adjudication room' }) as LocationsApiLocation,
      )
    })

    afterEach(() => {
      config.features.highProfilePrisonersEnabled = wasEnabled
      checkHighProfilePrisonerStatuses.mockReset()
    })

    const prisonerAt = (agencyId: string, offenderNo = 'G6123VU') =>
      testData.prisonerResultSummary({ offenderNo, firstName: 'Harry', lastName: 'Potter', agencyId })

    describe('getPrisonerDetails', () => {
      it.each([
        ['a high-profile prisoner outside the user’s caseloads', prisonerAt('LEI'), 'Restricted'],
        ['a high-profile prisoner in the user’s caseloads', prisonerAt('MDI'), '1-2-015'],
        ['any other prisoner outside the user’s caseloads', prisonerAt('LEI', 'A1234AA'), '1-2-015'],
      ])('shows the right location for %s', async (_, prisoner, expectedLocation) => {
        getPrisoner.mockResolvedValue(prisoner)

        const result = await service.getPrisonerDetails(prisoner.offenderNo, userWithCaseLoads)

        expect(result.currentLocation).toEqual(expectedLocation)
        expect(result.displayName).toEqual('Potter, Harry')
      })
    })

    describe('getTransferBannerInfo', () => {
      const transferredReport = testData.reportedAdjudication({
        chargeNumber: '123',
        prisonerNumber: 'G6123VU',
        status: ReportedAdjudicationStatus.UNSCHEDULED,
        overrideAgencyId: 'LEI',
      })

      beforeEach(() => {
        locationService.getAgency.mockResolvedValue(leeds)
        getPeriodsInCustody.mockResolvedValue(movedFromMoorlandToLeeds)
      })

      it('does not name the prison or the date while the prisoner is outside the user’s caseloads', async () => {
        getPrisoner.mockResolvedValue(prisonerAt('LEI'))

        const result = await service.getTransferBannerInfo(transferredReport, userWithCaseLoads)

        expect(result.transferBannerContent).toEqual('This prisoner was transferred to another establishment.')
      })

      it('names the prison for any other prisoner outside the user’s caseloads', async () => {
        getPrisoner.mockResolvedValue(prisonerAt('LEI', 'A1234AA'))

        const result = await service.getTransferBannerInfo(
          { ...transferredReport, prisonerNumber: 'A1234AA' },
          userWithCaseLoads,
        )

        expect(result.transferBannerContent).toEqual('Harry Potter was transferred to Leeds (HMP) on 19 November 2030')
      })

      it('names the prison once the prisoner is back in the user’s caseloads', async () => {
        getPrisoner.mockResolvedValue(prisonerAt('MDI'))

        const result = await service.getTransferBannerInfo(transferredReport, userWithCaseLoads)

        expect(result.transferBannerContent).toEqual('Harry Potter was transferred to Leeds (HMP) on 19 November 2030')
      })
    })

    describe('getTransferredAdjudicationReports', () => {
      const getReports = async (
        prisoners: { offenderNo: string; agencyId: string }[],
        reportUser: User = userWithCaseLoads,
      ) => {
        getTransferredAdjudications.mockResolvedValue({
          content: ['G6123VU', 'A1234AA'].map(prisonerNumber =>
            testData.reportedAdjudication({ chargeNumber: prisonerNumber, prisonerNumber, overrideAgencyId: 'LEI' }),
          ),
        })
        getPrisoners.mockResolvedValue(prisoners)
        const { content } = await service.getTransferredAdjudicationReports(reportUser, null, null)
        return content.map(report => [report.prisonerNumber, report.overrideAgencyName, report.originatingAgencyName])
      }

      it('looks up the prisoners in Prisoner Search with the system token', async () => {
        await getReports([prisonerAt('LEI'), prisonerAt('LEI', 'A1234AA')])
        expect(PrisonerSearchClient).toHaveBeenCalledWith(token)
      })

      it('names a prisoner who is now outside the user’s caseloads, as the report itself does', async () => {
        getTransferredAdjudications.mockResolvedValue({
          content: [
            testData.reportedAdjudication({ chargeNumber: '1', prisonerNumber: 'A1234AA', overrideAgencyId: 'LEI' }),
          ],
        })
        getPrisoners.mockResolvedValue([
          { ...testData.simplePrisoner('A1234AA', 'JOHN', 'SMITH', 'LEI-1-2-015'), agencyId: 'LEI' },
        ])

        const { content } = await service.getTransferredAdjudicationReports(userWithCaseLoads, null, null)

        expect(content.map(report => report.friendlyName)).toEqual(['John Smith'])
      })

      it('hides where a high-profile prisoner moved to, but not other prisoners', async () => {
        expect(await getReports([prisonerAt('LEI'), prisonerAt('LEI', 'A1234AA')])).toEqual([
          ['G6123VU', 'Restricted', 'Moorland (HMP & YOI)'],
          ['A1234AA', 'Leeds (HMP)', 'Moorland (HMP & YOI)'],
        ])
      })

      it('hides nothing once the prisoner is back in the user’s caseloads', async () => {
        expect(await getReports([prisonerAt('MDI'), prisonerAt('LEI', 'A1234AA')])).toEqual([
          ['G6123VU', 'Leeds (HMP)', 'Moorland (HMP & YOI)'],
          ['A1234AA', 'Leeds (HMP)', 'Moorland (HMP & YOI)'],
        ])
      })

      it('still names a prison in the user’s caseloads when the prisoner has since moved elsewhere', async () => {
        const userWithBothPrisons = { ...user, caseLoads: [{ caseLoadId: 'MDI' }, { caseLoadId: 'LEI' }] } as User

        const [[, overrideAgencyName]] = await getReports([prisonerAt('BXI')], userWithBothPrisons)

        expect(overrideAgencyName).toEqual('Leeds (HMP)')
      })

      it('uses the prison on the report when the prisoner’s current prison is not known', async () => {
        const [[, overrideAgencyName]] = await getReports([])

        expect(overrideAgencyName).toEqual('Restricted')
      })
    })

    describe('lists showing the current location of each prisoner', () => {
      const prisoners = [prisonerAt('LEI'), prisonerAt('LEI', 'A1234AA'), prisonerAt('MDI', 'G7234VB')].map(
        ({ offenderNo, firstName, lastName, agencyId }) => ({
          ...testData.simplePrisoner(offenderNo, firstName, lastName, '1-2-015'),
          agencyId,
        }),
      )
      const reports = prisoners.map(({ offenderNo }) =>
        testData.reportedAdjudication({
          chargeNumber: offenderNo,
          prisonerNumber: offenderNo,
          status: ReportedAdjudicationStatus.CHARGE_PROVED,
          punishments: [],
        }),
      )
      const possibleLocations = [{ locationUuid: 'wing-1', locationPrefix: '1-2' }] as unknown as Parameters<
        typeof service.getAwardedPunishmentsAndDamages
      >[1]

      beforeEach(() => getPrisoners.mockResolvedValue(prisoners))

      it('hides it on the lists of forms to issue and print', async () => {
        getReportedAdjudicationIssueData.mockResolvedValue({ reportedAdjudications: reports })

        const result = await service.getAdjudicationDISFormData(
          userWithCaseLoads,
          { fromDate: moment(), toDate: moment(), locationId: null, issueStatus: [] },
          false,
        )

        expect(result.map(report => [report.chargeNumber, report.prisonerLocation])).toEqual([
          ['G6123VU', 'Restricted'],
          ['A1234AA', '1-2-015'],
          ['G7234VB', '1-2-015'],
        ])
      })

      describe('hearing outcomes', () => {
        beforeEach(() => {
          getHearingsGivenAgencyAndDate.mockResolvedValue({
            hearings: reports.map(({ chargeNumber, prisonerNumber }) => ({
              chargeNumber,
              prisonerNumber,
              dateTimeOfHearing: '2023-06-23T18:00:00',
            })),
          })
          getReportedAdjudication.mockImplementation(async chargeNumber => ({
            reportedAdjudication: reports.find(report => report.chargeNumber === chargeNumber),
          }))
        })

        const getOutcomes = async (locationId: string) => {
          const filter = { hearingDate: '2023-06-23', locationId } as unknown as Parameters<
            typeof service.getAwardedPunishmentsAndDamages
          >[0]
          const result = await service.getAwardedPunishmentsAndDamages(
            filter,
            possibleLocations,
            false,
            userWithCaseLoads,
          )
          return result.map(outcome => [outcome.chargeNumber, outcome.prisonerLocation])
        }

        it('hides it', async () => {
          expect(await getOutcomes(null)).toEqual([
            ['G6123VU', 'Restricted'],
            ['A1234AA', '1-2-015'],
            ['G7234VB', '1-2-015'],
          ])
        })

        it('gives no outcomes for a wing that is not one of the user’s, such as a NOMIS ID in an old link', async () => {
          expect(await getOutcomes('25538')).toEqual([])
        })

        it('does not reveal it through the location filter', async () => {
          expect(await getOutcomes('wing-1')).toEqual([
            ['A1234AA', '1-2-015'],
            ['G7234VB', '1-2-015'],
          ])
        })
      })
    })

    describe('DIS forms', () => {
      const restricted = {
        prisonerAgencyName: 'Restricted',
        prisonerLivingUnitName: 'Restricted',
        prisonName: 'Restricted',
      }
      const notRestricted = (prisonName: string) => ({
        prisonerAgencyName: 'Moorland (HMPYOI)',
        prisonerLivingUnitName: '1-2-015',
        prisonName,
      })

      beforeEach(() => {
        locationService.getIncidentLocation.mockResolvedValue({
          prisonId: 'MDI',
          localName: 'Adjudication room',
        } as LocationsApiLocation)
        getReportedAdjudication.mockResolvedValue({
          reportedAdjudication: testData.reportedAdjudication({
            chargeNumber: '123',
            prisonerNumber: 'G6123VU',
            hearings: [testData.singleHearing({ dateTimeOfHearing: '2023-06-23T18:00:00' })],
            punishments: [],
          }),
        })
      })

      describe.each([
        ['getConfirmationDetails', () => service.getConfirmationDetails('123', userWithCaseLoads)],
        ['getDetailsForDIS7', () => service.getDetailsForDIS7('123', userWithCaseLoads)],
      ])('%s', (_, getDetails) => {
        it.each([
          ['hides where a high-profile prisoner is now', prisonerAt('LEI'), restricted],
          ['hides nothing in the user’s caseloads', prisonerAt('MDI'), notRestricted('MDI')],
          ['hides nothing for any other prisoner', prisonerAt('LEI', 'A1234AA'), notRestricted('LEI')],
        ])('%s', async (__, prisoner, expectedLocation) => {
          getPrisoner.mockResolvedValue(prisoner)

          expect(await getDetails()).toEqual(
            expect.objectContaining({
              ...expectedLocation,
              // Where the incident took place is part of the report
              incidentAgencyName: 'Moorland (HMP & YOI)',
              incidentLocationName: 'Adjudication room',
            }),
          )
        })
      })
    })

    describe('getEstablishmentsForHistoryFilter', () => {
      const moorland = { agency: 'MDI', agencyDescription: 'Moorland (HMP & YOI)' }
      const leedsInFilter = { agency: 'LEI', agencyDescription: 'Leeds (HMP)' }
      const inTransfer = { agency: 'TRN', agencyDescription: 'Transfer' }
      const everyPrison = [moorland, leedsInFilter, inTransfer]

      it.each([
        ['only the user’s own prisons for a high-profile prisoner held elsewhere', prisonerAt('LEI'), [moorland]],
        ['every prison for a high-profile prisoner in the user’s caseloads', prisonerAt('MDI'), everyPrison],
        ['every prison for any other prisoner', prisonerAt('LEI', 'A1234AA'), everyPrison],
      ])('offers %s', async (_, prisoner, expected) => {
        expect(await service.getEstablishmentsForHistoryFilter(prisoner, everyPrison, userWithCaseLoads)).toEqual(
          expected,
        )
      })
    })

    describe('getOutcomesHistory', () => {
      const history = [
        { hearing: testData.singleHearing({ dateTimeOfHearing: '2023-06-23T18:00:00', agencyId: 'MDI' }) },
        { hearing: testData.singleHearing({ dateTimeOfHearing: '2023-06-24T18:00:00', agencyId: 'LEI' }) },
      ] as OutcomeHistory

      const getHearingLocations = async (prisoner: { prisonerNumber: string; agencyId: string }) => {
        const result = await service.getOutcomesHistory(history, prisoner, userWithCaseLoads)
        return (result as { hearing: { locationName: string } }[]).map(item => item.hearing.locationName)
      }

      it('hides only the hearings held outside the user’s caseloads', async () => {
        expect(await getHearingLocations(prisonerAt('LEI'))).toEqual([
          'Adjudication room, Moorland (HMP & YOI)',
          'Restricted',
        ])
      })

      it.each([
        ['a high-profile prisoner in the user’s caseloads', prisonerAt('MDI')],
        ['any other prisoner outside the user’s caseloads', prisonerAt('LEI', 'A1234AA')],
      ])('hides nothing for %s', async (_, prisoner) => {
        expect(await getHearingLocations(prisoner)).toEqual([
          'Adjudication room, Moorland (HMP & YOI)',
          'Adjudication room, Leeds (HMP)',
        ])
      })
    })
  })
  describe('filterAdjudicationsByLocation', () => {
    const onWing = (chargeNumber: string, prisonerLocation: string) =>
      ({ chargeNumber, prisonerLocation }) as unknown as Parameters<typeof service.filterAdjudicationsByLocation>[0][0]
    const reports = [onWing('1', 'MDI-1-2-015'), onWing('2', 'MDI-2-1-001'), onWing('3', 'MDI-1-1-003')]

    const wings = [
      { locationUuid: 'wing-1', locationPrefix: 'MDI-1', userDescription: 'Houseblock 1', agencyId: 'MDI' },
      { locationUuid: 'wing-2', locationPrefix: 'MDI-2', userDescription: 'Houseblock 2', agencyId: 'MDI' },
    ]

    it('keeps the reports of prisoners on the chosen wing', () => {
      const result = service.filterAdjudicationsByLocation(reports, 'wing-1', wings)
      expect(result.map(report => report.chargeNumber)).toEqual(['1', '3'])
    })

    it('keeps no reports if the wing is not one of the user’s, such as a NOMIS ID in an old link', () => {
      expect(service.filterAdjudicationsByLocation(reports, '25538', wings)).toEqual([])
    })
  })

  describe('getPrisonsForHistory', () => {
    const moorlandInFilter = { agency: 'MDI', agencyDescription: 'Moorland (HMP & YOI)' }
    const leedsInFilter = { agency: 'LEI', agencyDescription: 'Leeds (HMP)' }
    const brixtonInFilter = { agency: 'BXI', agencyDescription: 'Brixton (HMP)' }

    beforeEach(() => {
      getPrisonNames.mockResolvedValue([
        { prisonId: 'BXI', prisonName: 'Brixton (HMP)' },
        { prisonId: 'LEI', prisonName: 'Leeds (HMP)' },
        { prisonId: 'MDI', prisonName: 'Moorland (HMP & YOI)' },
      ])
    })

    it('offers each prison in the latest period in custody once, and says when that period began', async () => {
      getPeriodsInCustody.mockResolvedValue([
        testData.periodInCustody(['BXI', '2029-01-01T10:00:00']),
        testData.periodInCustody(
          ['MDI', '2030-11-01T10:00:00'],
          ['LEI', '2030-11-19T15:35:17'],
          ['MDI', '2030-12-01T10:00:00'],
        ),
      ])
      expect(await service.getPrisonsForHistory('G6123VU', user)).toEqual({
        allPrisons: [brixtonInFilter, leedsInFilter, moorlandInFilter],
        prisonsInLatestPeriod: [moorlandInFilter, leedsInFilter],
        latestPeriodCommencedAt: '2030-11-01T10:00:00',
      })
    })

    it('names a place that Prison Register does not know by its code, but does not offer it', async () => {
      getPeriodsInCustody.mockResolvedValue([
        testData.periodInCustody(['ZZGHI', '2030-11-01T10:00:00'], ['MDI', '2030-11-02T10:00:00']),
      ])

      const { allPrisons, prisonsInLatestPeriod } = await service.getPrisonsForHistory('G6123VU', user)

      expect(allPrisons).toContainEqual({ agency: 'ZZGHI', agencyDescription: 'ZZGHI' })
      expect(prisonsInLatestPeriod).toEqual([moorlandInFilter])
    })

    it('offers no prisons and has no period start if the prisoner has not been in custody', async () => {
      getPeriodsInCustody.mockResolvedValue([])
      expect(await service.getPrisonsForHistory('G6123VU', user)).toEqual({
        allPrisons: [brixtonInFilter, leedsInFilter, moorlandInFilter],
        prisonsInLatestPeriod: [],
        latestPeriodCommencedAt: null,
      })
    })

    it('still names every prison Prison Register knows, but has no period start, if Person Location has a problem', async () => {
      getPeriodsInCustody.mockRejectedValue(new Error('Service Unavailable'))
      expect(await service.getPrisonsForHistory('G6123VU', user)).toEqual({
        allPrisons: [brixtonInFilter, leedsInFilter, moorlandInFilter],
        prisonsInLatestPeriod: [],
        latestPeriodCommencedAt: null,
      })
    })

    it('still loads with prison codes if Prison Register has a problem', async () => {
      getPrisonNames.mockRejectedValue(new Error('Service Unavailable'))
      getPeriodsInCustody.mockResolvedValue([
        testData.periodInCustody(['BXI', '2029-01-01T10:00:00']),
        testData.periodInCustody(['MDI', '2030-11-01T10:00:00'], ['LEI', '2030-11-19T15:35:17']),
      ])
      expect(await service.getPrisonsForHistory('G6123VU', user)).toEqual({
        allPrisons: [
          { agency: 'BXI', agencyDescription: 'BXI' },
          { agency: 'MDI', agencyDescription: 'MDI' },
          { agency: 'LEI', agencyDescription: 'LEI' },
        ],
        prisonsInLatestPeriod: [
          { agency: 'MDI', agencyDescription: 'MDI' },
          { agency: 'LEI', agencyDescription: 'LEI' },
        ],
        latestPeriodCommencedAt: '2030-11-01T10:00:00',
      })
    })
  })
  describe('getAdjudicationHistory', () => {
    const prisoner = testData.prisonerResultSummary({
      offenderNo: 'G6123VU',
      firstName: 'John',
      lastName: 'Saunders',
    })
    const pageRequest = { size: 20, number: 1 }
    const page = {
      size: 20,
      number: 1,
      totalElements: 1,
      content: [testData.reportedAdjudication({ chargeNumber: '1234', prisonerNumber: 'G6123VU' })],
    }
    const current = { bookingType: AdjudicationHistoryBookingType.CURRENT, status: allStatuses }
    const searchedFrom = () => getPrisonerAdjudicationHistory.mock.calls[0][1].fromDate?.format('YYYY-MM-DD')

    beforeEach(() => {
      getPrisonerAdjudicationHistory.mockResolvedValue(page)
    })

    it('searches by prison number from the day the latest period in custody began', async () => {
      const result = await service.getAdjudicationHistory(prisoner, '2030-11-01T10:00:00', current, pageRequest, user)

      expect(getPrisonerAdjudicationHistory).toHaveBeenCalledWith('G6123VU', expect.anything(), [], pageRequest)
      expect(searchedFrom()).toEqual('2030-11-01')
      expect(result).toEqual(page)
    })

    it('keeps a chosen date from that is later than the start of the period', async () => {
      await service.getAdjudicationHistory(
        prisoner,
        '2030-11-01T10:00:00',
        { ...current, fromDate: moment('2030-12-05') },
        pageRequest,
        user,
      )
      expect(searchedFrom()).toEqual('2030-12-05')
    })

    it('does not reach back before the period for a chosen date from that is earlier', async () => {
      await service.getAdjudicationHistory(
        prisoner,
        '2030-11-01T10:00:00',
        { ...current, fromDate: moment('2029-01-01'), toDate: moment('2031-01-01') },
        pageRequest,
        user,
      )
      expect(searchedFrom()).toEqual('2030-11-01')
      expect(getPrisonerAdjudicationHistory.mock.calls[0][1].toDate.format('YYYY-MM-DD')).toEqual('2031-01-01')
    })

    it('searches only the chosen establishments', async () => {
      await service.getAdjudicationHistory(
        prisoner,
        '2030-11-01T10:00:00',
        { ...current, agency: 'LEI,BXI' },
        pageRequest,
        user,
      )
      expect(getPrisonerAdjudicationHistory).toHaveBeenCalledWith(
        'G6123VU',
        expect.anything(),
        ['LEI', 'BXI'],
        pageRequest,
      )
    })

    it('returns the page as the API gives it, including a report transferred to the chosen establishment', async () => {
      const secondOfThreePages = {
        size: 20,
        number: 1,
        totalElements: 45,
        content: [
          testData.reportedAdjudication({ chargeNumber: '1', prisonerNumber: 'G6123VU', originatingAgencyId: 'LEI' }),
          testData.reportedAdjudication({
            chargeNumber: '2',
            prisonerNumber: 'G6123VU',
            originatingAgencyId: 'MDI',
            otherData: { overrideAgencyId: 'LEI' },
          }),
        ],
      }
      getPrisonerAdjudicationHistory.mockResolvedValue(secondOfThreePages)

      const result = await service.getAdjudicationHistory(
        prisoner,
        '2030-11-01T10:00:00',
        { ...current, agency: 'LEI' },
        pageRequest,
        user,
      )
      expect(result).toEqual(secondOfThreePages)
    })

    it('searches every period in custody when the start of the latest one is not known', async () => {
      await service.getAdjudicationHistory(prisoner, null, current, pageRequest, user)
      expect(searchedFrom()).toBeUndefined()
    })

    it('keeps a chosen date from when the start of the latest period is not known', async () => {
      await service.getAdjudicationHistory(
        prisoner,
        null,
        { ...current, fromDate: moment('2029-01-01') },
        pageRequest,
        user,
      )
      expect(searchedFrom()).toEqual('2029-01-01')
    })

    it('uses the start of the latest period even when that period has ended', async () => {
      // The latest period is the current one for the history, as the current booking was, after release
      await service.getAdjudicationHistory(prisoner, '2030-11-01T10:00:00', current, pageRequest, user)
      expect(searchedFrom()).toEqual('2030-11-01')
      expect(getPrisonerAdjudicationHistory.mock.calls[0][1].toDate).toBeUndefined()
    })

    it.each([
      ['with no date from', {}],
      ['with a date from', { fromDate: moment('2029-01-01') }],
    ])(
      'finds nothing, without asking the API, if the chosen dates end before the period began, %s',
      async (_, from) => {
        const result = await service.getAdjudicationHistory(
          prisoner,
          '2030-11-01T10:00:00',
          { ...current, ...from, toDate: moment('2030-10-31') },
          pageRequest,
          user,
        )
        expect(getPrisonerAdjudicationHistory).not.toHaveBeenCalled()
        expect(result).toEqual({ size: 20, number: 1, totalElements: 0, content: [] })
      },
    )

    it('still searches if the chosen dates end on the day the period began', async () => {
      await service.getAdjudicationHistory(
        prisoner,
        '2030-11-01T10:00:00',
        { ...current, toDate: moment('2030-11-01') },
        pageRequest,
        user,
      )
      expect(searchedFrom()).toEqual('2030-11-01')
    })

    it('ignores an establishment that is still selected when all periods are chosen', async () => {
      const result = await service.getAdjudicationHistory(
        prisoner,
        '2030-11-01T10:00:00',
        { bookingType: AdjudicationHistoryBookingType.ALL, status: allStatuses, agency: 'LEI' },
        pageRequest,
        user,
      )
      expect(getPrisonerAdjudicationHistory).toHaveBeenCalledWith('G6123VU', expect.anything(), [], pageRequest)
      expect(page.content[0].originatingAgencyId).toEqual('MDI')
      expect(result).toEqual(page)
    })

    it('searches every period in custody, from any chosen date, when all periods are chosen', async () => {
      await service.getAdjudicationHistory(
        prisoner,
        '2030-11-01T10:00:00',
        { bookingType: AdjudicationHistoryBookingType.ALL, status: allStatuses, fromDate: moment('2020-01-01') },
        pageRequest,
        user,
      )
      expect(getPrisonerAdjudicationHistory).toHaveBeenCalledWith('G6123VU', expect.anything(), [], pageRequest)
      expect(searchedFrom()).toEqual('2020-01-01')
    })
  })

  describe('getDis5Data', () => {
    const dis5Data = {
      chargeNumber: 'MDI-000060',
      dateOfIncident: '2023-02-10',
      dateOfDiscovery: '2023-02-10',
      previousCount: 0,
      previousAtCurrentEstablishmentCount: 0,
      sameOffenceCount: 0,
      chargesWithSuspendedPunishments: [] as never[],
      existingPunishments: [] as never[],
    }
    const balances = { spends: 100, cash: 10, savings: 10, currency: 'GBP', damageObligations: 80 }
    const damageObligation = {
      id: 1,
      offenderNo: 'G6123VU',
      referenceNumber: 'MDI-000010',
      startDateTime: '2023-01-05T00:00:00',
      endDateTime: '2023-03-05T00:00:00',
      prisonId: 'MDI',
      amountToPay: 100,
      amountPaid: 20,
      status: 'ACTIVE',
      comment: 'Broken cell window',
      currency: 'GBP',
    }

    beforeEach(() => {
      getDataForDis5.mockResolvedValue(dis5Data)
      getBalances.mockResolvedValue(balances)
    })

    it('returns active damage obligations as a list alongside the balances', async () => {
      getDamageObligation.mockResolvedValue([damageObligation])

      const result = await service.getDis5Data('MDI-000060', 'G6123VU', 123, user)

      expect(getDataForDis5).toHaveBeenCalledWith('MDI-000060')
      expect(getDamageObligation).toHaveBeenCalledWith('G6123VU')
      expect(getBalances).toHaveBeenCalledWith(123)
      expect(result).toEqual({ ...dis5Data, damageObligations: [damageObligation], balances })
    })

    it('returns an empty list when there are no active damage obligations', async () => {
      getDamageObligation.mockResolvedValue([])

      const result = await service.getDis5Data('MDI-000060', 'G6123VU', 123, user)

      expect(result).toEqual({ ...dis5Data, damageObligations: [], balances })
    })
  })

  describe('scheduleHearing', () => {
    it('sends only the DPS location ID', async () => {
      await service.scheduleHearing('123', 'location-1', '2045-11-03T11:00', 'GOV_ADULT', user)

      expect(createHearing).toHaveBeenCalledWith('123', {
        locationUuid: 'location-1',
        dateTimeOfHearing: '2045-11-03T11:00',
        oicHearingType: 'GOV_ADULT',
      })
    })
  })

  describe('rescheduleHearing', () => {
    it('sends only the DPS location ID', async () => {
      await service.rescheduleHearing('123', 'location-1', '2045-11-03T11:00', 'GOV_ADULT', user)

      expect(amendHearing).toHaveBeenCalledWith('123', {
        locationUuid: 'location-1',
        dateTimeOfHearing: '2045-11-03T11:00',
        oicHearingType: 'GOV_ADULT',
      })
    })
  })
})
