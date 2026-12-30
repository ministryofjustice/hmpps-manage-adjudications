import { Express } from 'express'
import request from 'supertest'
import appWithAllRoutes from '../testutils/appSetup'
import adjudicationUrls from '../../utils/urlGenerator'
import ReportedAdjudicationsService from '../../services/reportedAdjudicationsService'
import LocationService from '../../services/locationService'
import TestData from '../testutils/testData'

jest.mock('../../services/reportedAdjudicationsService.ts')
jest.mock('../../services/locationService.ts')

const locationService = new LocationService(null) as jest.Mocked<LocationService>
const reportedAdjudicationsService = new ReportedAdjudicationsService(
  null,
  null,
  null,
  null,
  null,
) as jest.Mocked<ReportedAdjudicationsService>
const testData = new TestData() as jest.Mocked<TestData>

let app: Express

beforeEach(() => {
  app = appWithAllRoutes({ production: false }, { locationService, reportedAdjudicationsService })

  const adjudicationResponse = [
    testData.reportedAdjudication({
      chargeNumber: '12345',
      prisonerNumber: 'G7234VB',
      otherData: {
        displayName: 'Smith, James',
      },
    }),
    testData.reportedAdjudication({
      chargeNumber: '12345',
      prisonerNumber: 'G6123VU',
      otherData: {
        displayName: 'Tovey, Peter',
      },
    }),
  ]

  const locations = testData.wings()
  reportedAdjudicationsService.getAdjudicationDISFormData.mockResolvedValue(adjudicationResponse)
  locationService.getLocationsForUser.mockResolvedValue(locations)
})

afterEach(() => {
  jest.resetAllMocks()
})

describe('GET /issue-DIS1-2', () => {
  describe('with results', () => {
    it('should load confirm notice of being placed on report was issued page - no filter', () => {
      return request(app)
        .get(adjudicationUrls.confirmDISFormsIssued.root)
        .expect('Content-Type', /html/)
        .expect(response => {
          expect(response.text).toContain('Confirm notice of being placed on report was issued')
          expect(response.text).toContain('Smith, James - G7234VB')
          expect(response.text).toContain('Tovey, Peter - G6123VU')
          expect(reportedAdjudicationsService.getAdjudicationDISFormData).toHaveBeenCalledTimes(1)
          expect(reportedAdjudicationsService.filterAdjudicationsByLocation).toHaveBeenCalledTimes(0)
        })
    })
    it('should load confirm notice of being placed on report was issued page - with filter', () => {
      return request(app)
        .get(
          adjudicationUrls.confirmDISFormsIssued.urls.filter({
            fromDate: '04/12/2022',
            toDate: '06/12/2022',
            locationId: 'location-2',
          }),
        )
        .expect('Content-Type', /html/)
        .expect(response => {
          expect(response.text).toContain('Confirm notice of being placed on report was issued')
          expect(reportedAdjudicationsService.getAdjudicationDISFormData).toHaveBeenCalledTimes(1)
          expect(reportedAdjudicationsService.filterAdjudicationsByLocation).toHaveBeenCalledTimes(1)
        })
    })
    it('says so, and lists nobody, if the wing in the link is not available', () => {
      return request(app)
        .get(
          adjudicationUrls.confirmDISFormsIssued.urls.filter({
            fromDate: '06/12/2022',
            toDate: '07/12/2022',
            locationId: '25538',
          }),
        )
        .expect('Content-Type', /html/)
        .expect(response => {
          expect(response.text).toContain(
            'The residential location you chose is not available. Select another location or clear the filter',
          )
          expect(response.text).toContain('aria-describedby="locationId-error"')
          expect(response.text).not.toContain('G7234VB')
          expect(response.text).not.toContain('No completed reports.')
          expect(reportedAdjudicationsService.getAdjudicationDISFormData).not.toHaveBeenCalled()
        })
    })
  })
  describe('without results', () => {
    beforeEach(() => {
      reportedAdjudicationsService.getAdjudicationDISFormData.mockResolvedValue([])
    })
    it('shows default message', () => {
      return request(app)
        .get(adjudicationUrls.confirmDISFormsIssued.root)
        .expect('Content-Type', /html/)
        .expect(response => {
          expect(response.text).toContain('Confirm notice of being placed on report was issued')
          expect(response.text).toContain('No completed reports')
          expect(reportedAdjudicationsService.getAdjudicationDISFormData).toHaveBeenCalledTimes(1)
          expect(reportedAdjudicationsService.filterAdjudicationsByLocation).toHaveBeenCalledTimes(0)
        })
    })
  })
})

describe('POST /issue-DIS1-2', () => {
  it('should use correct filter parameters from form - without location', () => {
    return request(app)
      .post(adjudicationUrls.confirmDISFormsIssued.root)
      .send({ fromDate: { date: '04/12/2022' }, toDate: { date: '06/12/2022' }, locationId: null })
      .expect(
        'Location',
        `${adjudicationUrls.confirmDISFormsIssued.root}?fromDate=04%2F12%2F2022&toDate=06%2F12%2F2022&locationId=`,
      )
  })
  it('should use correct filter parameters from form - with location', () => {
    return request(app)
      .post(adjudicationUrls.confirmDISFormsIssued.root)
      .send({ fromDate: { date: '04/12/2022' }, toDate: { date: '06/12/2022' }, locationId: 'location-2' })
      .expect(
        'Location',
        `${adjudicationUrls.confirmDISFormsIssued.root}?fromDate=04%2F12%2F2022&toDate=06%2F12%2F2022&locationId=location-2`,
      )
  })
  it('should cause validation error if toDate is before fromDate', () => {
    return request(app)
      .post(adjudicationUrls.confirmDISFormsIssued.root)
      .send({ fromDate: { date: '06/12/2022' }, toDate: { date: '04/12/2022' }, locationId: 'location-2' })
      .expect(res => {
        expect(res.text).toContain('Enter a date that is before or the same as the ‘date to’')
      })
  })
})
