import { Express } from 'express'
import request from 'supertest'
import { PrisonerAdjudicationsPermission } from '@ministryofjustice/hmpps-prison-permissions-lib'
import appWithAllRoutes from '../testutils/appSetup'
import ReportedAdjudicationsService from '../../services/reportedAdjudicationsService'
import adjudicationUrls from '../../utils/urlGenerator'
import TestData from '../testutils/testData'
import mockPermissions from '../testutils/mockPermissions'

jest.mock('../../services/reportedAdjudicationsService.ts')
jest.mock('@ministryofjustice/hmpps-prison-permissions-lib', () => ({
  ...jest.requireActual('@ministryofjustice/hmpps-prison-permissions-lib'),
  isGranted: jest.fn(),
  prisonerPermissionsGuard: jest.fn(),
}))

const testData = new TestData()
const reportedAdjudicationsService = new ReportedAdjudicationsService(
  null,
  null,
  null,
  null,
  null,
) as jest.Mocked<ReportedAdjudicationsService>

let app: Express

beforeEach(() => {
  mockPermissions({ [PrisonerAdjudicationsPermission.read]: true })
  app = appWithAllRoutes({ production: false }, { reportedAdjudicationsService })

  reportedAdjudicationsService.getPrisonerDetails.mockResolvedValue(
    testData.prisonerResultSummary({
      offenderNo: 'G7234VB',
      firstName: 'James',
      lastName: 'Smith',
    }),
  )
  const moorland = { agency: 'MDI', agencyDescription: 'Moorland (HMP)' }
  const altcourse = { agency: 'ATI', agencyDescription: 'Altcourse (HMP)' }
  const brinsford = { agency: 'BSI', agencyDescription: 'Brinsford (HMP)' }
  reportedAdjudicationsService.getPrisonsForHistory.mockResolvedValue({
    allPrisons: [moorland, altcourse, brinsford],
    prisonsInLatestPeriod: [altcourse, brinsford],
    latestPeriodCommencedAt: '2030-11-01T10:00:00',
  })

  reportedAdjudicationsService.getEstablishmentsForHistoryFilter.mockImplementation(
    async (_, establishments) => establishments,
  )

  const adjudicationOne = testData.reportedAdjudication({
    chargeNumber: 'MDI-100001',
    prisonerNumber: 'G7234VB',
    dateTimeOfIncident: '2021-11-15T11:45:00',
    otherData: {
      displayName: 'Smith, James',
      formattedDateTimeOfIncident: '15 November 2021 - 11:45',
      formattedDateTimeOfDiscovery: '15 November 2021 - 11:45',
    },
  })
  const adjudicationTwo = testData.reportedAdjudication({
    chargeNumber: 'MDI-100000',
    prisonerNumber: 'G7234VB',
    dateTimeOfIncident: '2021-11-20T13:30:00',
    otherData: {
      displayName: 'Smith, James',
      formattedDateTimeOfIncident: '20 November 2021 - 13:30',
      formattedDateTimeOfDiscovery: '20 November 2021 - 13:30',
    },
  })
  reportedAdjudicationsService.getAdjudicationHistory.mockResolvedValue({
    size: 20,
    number: 0,
    totalElements: 2,
    content: [adjudicationOne, adjudicationTwo],
  })
})

afterEach(() => {
  jest.resetAllMocks()
})

describe('GET /adjudication-history', () => {
  it('should load the correct details', () => {
    return request(app)
      .get(adjudicationUrls.adjudicationHistory.urls.start('G7234VB'))
      .expect('Content-Type', /html/)
      .expect(response => {
        expect(response.text).toContain('James Smith’s adjudication history')
        expect(response.text).toContain('MDI-100001')
        expect(response.text).toContain('Awaiting review')
        expect(response.text).toContain('Date of discovery: 15/11/2021 - 11:45')
        expect(response.text).toContain('Happened at: Moorland (HMP)')
        expect(response.text).toContain('MDI-100000')
        expect(response.text).toContain('Awaiting review')
        expect(response.text).toContain('Date of discovery: 20/11/2021 - 13:30')
        expect(response.text).toContain('Happened at: Moorland (HMP)')
      })
  })

  it('should offer the establishments in the latest period in custody and search from when it began', () => {
    return request(app)
      .get(adjudicationUrls.adjudicationHistory.urls.start('G7234VB'))
      .expect(response => {
        expect(response.text).toContain('Establishment (current period in custody only)')
        expect(response.text).toContain('Altcourse (HMP)')
        expect(response.text).toContain('Brinsford (HMP)')
        expect(response.text).not.toContain('value="MDI"')
        const [, periodStart] = reportedAdjudicationsService.getAdjudicationHistory.mock.calls[0]
        expect(periodStart).toEqual('2030-11-01T10:00:00')
      })
  })

  it('should leave restricted establishments out of the filter but still show the history', () => {
    reportedAdjudicationsService.getEstablishmentsForHistoryFilter.mockResolvedValue([])

    return request(app)
      .get(adjudicationUrls.adjudicationHistory.urls.start('G7234VB'))
      .expect(response => {
        expect(response.text).not.toContain('Establishment (current period in custody only)')
        expect(response.text).not.toContain('Altcourse (HMP)')
        expect(response.text).not.toContain('Brinsford (HMP)')
        expect(response.text).toContain('MDI-100001')
        expect(response.text).toContain('Happened at: Moorland (HMP)')
      })
  })

  describe('when the start of the current period in custody is not known', () => {
    beforeEach(() => {
      reportedAdjudicationsService.getPrisonsForHistory.mockResolvedValue({
        allPrisons: [{ agency: 'MDI', agencyDescription: 'Moorland (HMP)' }],
        prisonsInLatestPeriod: [],
        latestPeriodCommencedAt: null,
      })
    })

    it('says that adjudications from every period in custody are shown', () => {
      return request(app)
        .get(adjudicationUrls.adjudicationHistory.urls.start('G7234VB'))
        .expect(response => {
          expect(response.text).toContain('adjudications from all their periods in custody are shown')
          expect(response.text).toContain('MDI-100001')
        })
    })

    it('says nothing when all periods in custody are chosen', () => {
      return request(app)
        .get(`${adjudicationUrls.adjudicationHistory.urls.start('G7234VB')}?bookingType=all`)
        .expect(response => {
          expect(response.text).not.toContain('adjudications from all their periods in custody are shown')
        })
    })
  })

  it('should not say that every period is shown when the current period was found', () => {
    return request(app)
      .get(adjudicationUrls.adjudicationHistory.urls.start('G7234VB'))
      .expect(response => {
        expect(response.text).not.toContain('adjudications from all their periods in custody are shown')
      })
  })

  it('should not show the history when the user may not view the prisoner', () => {
    mockPermissions({ [PrisonerAdjudicationsPermission.read]: false })
    const deniedApp = appWithAllRoutes({ production: false }, { reportedAdjudicationsService })

    return request(deniedApp)
      .get(adjudicationUrls.adjudicationHistory.urls.start('G7234VB'))
      .expect(403)
      .expect('Content-Type', /html/)
      .expect(response => {
        expect(response.text).toContain('You do not have permission to view people outside of your establishment')
        expect(response.text).not.toContain('MDI-100001')
        expect(reportedAdjudicationsService.getAdjudicationHistory).not.toHaveBeenCalled()
        expect(reportedAdjudicationsService.getPrisonsForHistory).not.toHaveBeenCalled()
      })
  })
})

describe('POST /adjudication-history', () => {
  it('should redirect with the correct filter parameters - current booking, one punishment', () => {
    return request(app)
      .post(adjudicationUrls.adjudicationHistory.urls.start('G7234VB'))
      .send({
        bookingType: 'current',
        fromDate: '01/01/2021',
        toDate: '02/01/2021',
        status: 'AWAITING_REVIEW',
        agency: 'MDI',
        punishment: 'ada',
      })
      .expect(
        'Location',
        `${adjudicationUrls.adjudicationHistory.urls.start(
          'G7234VB',
        )}?bookingType=current&fromDate=01%2F01%2F2021&toDate=02%2F01%2F2021&status=AWAITING_REVIEW&agency=MDI&punishment=ada`,
      )
  })
  it('should redirect with the correct filter parameters - current booking - multiple punishment', () => {
    return request(app)
      .post(adjudicationUrls.adjudicationHistory.urls.start('G7234VB'))
      .send({
        bookingType: 'current',
        fromDate: '01/01/2021',
        toDate: '02/01/2021',
        status: 'AWAITING_REVIEW',
        agency: 'MDI',
        punishment: ['ada', 'pada'],
      })
      .expect(
        'Location',
        `${adjudicationUrls.adjudicationHistory.urls.start(
          'G7234VB',
        )}?bookingType=current&fromDate=01%2F01%2F2021&toDate=02%2F01%2F2021&status=AWAITING_REVIEW&agency=MDI&punishment=ada&punishment=pada`,
      )
  })
  it('should redirect with the correct filter parameters - all bookings', () => {
    return request(app)
      .post(adjudicationUrls.adjudicationHistory.urls.start('G7234VB'))
      .send({
        bookingType: 'all',
        fromDate: '',
        toDate: '',
        status: '',
        agency: '',
        punishment: '',
      })
      .expect(
        'Location',
        `${adjudicationUrls.adjudicationHistory.urls.start(
          'G7234VB',
        )}?bookingType=all&fromDate=&toDate=&status=&agency=&punishment=`,
      )
  })
})
