import { Express } from 'express'
import request from 'supertest'
import appWithAllRoutes from '../testutils/appSetup'
import ReportedAdjudicationsService from '../../services/reportedAdjudicationsService'
import adjudicationUrls from '../../utils/urlGenerator'

jest.mock('../../services/reportedAdjudicationsService.ts')

const reportedAdjudicationsService = new ReportedAdjudicationsService(
  null,
  null,
  null,
  null,
  null,
) as jest.Mocked<ReportedAdjudicationsService>

let app: Express

beforeEach(() => {
  reportedAdjudicationsService.getConfirmationDetails.mockResolvedValue(reportedAdjudicationInformation)
  reportedAdjudicationsService.getPrisonerLanguages.mockResolvedValue(languages)
  app = appWithAllRoutes({ production: false }, { reportedAdjudicationsService })
})

const reportedAdjudicationInformation = {
  reportExpirationDateTime: '2020-12-23T07:21',
  prisonerFirstName: 'John',
  prisonerLastName: 'Smith',
  prisonerNumber: 'H5123BY',
  prisonerNeurodiversities: ['Moderate learning difficulty', 'Dyslexia'],
  incidentAgencyName: 'Moorland (HMP & YOI)',
  incidentLocationName: 'Adj',
  statement: 'A statement',
  reportingOfficer: 'An officer',
  prisonerAgencyName: 'Moorland (HMP & YOI)',
  prisonerLivingUnitName: '5-2-A-050',
  incidentDate: '2020-12-21T07:21',
  createdDateTime: '2020-12-21T10:45',
  isYouthOffender: false,
}

const languages = {
  prisonerPreferredNonEnglishLanguage: 'French',
  prisonerOtherLanguages: ['English', 'Spanish'],
}

afterEach(() => {
  jest.resetAllMocks()
})

describe('GET /print-report', () => {
  it('should load the print page', () => {
    return request(app)
      .get(adjudicationUrls.printReport.urls.dis12('123'))
      .expect('Content-Type', /html/)
      .expect(res => {
        expect(res.text).toContain('Print notice of being placed on report (DIS 1 and 2)')
        expect(res.text).toContain('123')
        expect(res.text).toContain('John Smith’s preferred language is')
        expect(res.text).toContain('They have other languages of')
        expect(res.text).toContain('They have recorded disabilities')
        expect(res.text).toContain('Moderate learning difficulty')
        expect(res.text).toContain('Dyslexia')
        expect(reportedAdjudicationsService.getPrisonerLanguages).toHaveBeenCalledWith('H5123BY', expect.anything())
      })
  })

  it('should not show neurodivesity information if none provided', () => {
    reportedAdjudicationsService.getConfirmationDetails.mockResolvedValue({
      ...reportedAdjudicationInformation,
      prisonerNeurodiversities: null,
    })
    return request(app)
      .get(adjudicationUrls.printReport.urls.dis12('123'))
      .expect('Content-Type', /html/)
      .expect(res => {
        expect(res.text).not.toContain('They have recorded disabilities')
      })
  })

  it('should not show any language information if no primary language provided', () => {
    reportedAdjudicationsService.getPrisonerLanguages.mockResolvedValue({
      ...languages,
      prisonerPreferredNonEnglishLanguage: null,
    })
    return request(app)
      .get(adjudicationUrls.printReport.urls.dis12('123'))
      .expect('Content-Type', /html/)
      .expect(res => {
        expect(res.text).not.toContain('John Smith’s preferred language is')
        expect(res.text).not.toContain('They have other languages of')
      })
  })

  it('should not show the secondary language text if no secondary languages provided', () => {
    reportedAdjudicationsService.getPrisonerLanguages.mockResolvedValue({
      ...languages,
      prisonerOtherLanguages: [],
    })
    return request(app)
      .get(adjudicationUrls.printReport.urls.dis12('123'))
      .expect('Content-Type', /html/)
      .expect(res => {
        expect(res.text).toContain('John Smith’s preferred language is')
        expect(res.text).not.toContain('They have other languages of')
      })
  })

  it('should throw an error if no adjudication number provided', () => {
    return request(app)
      .get('/print-report')
      .expect('Content-Type', /html/)
      .expect(res => {
        expect(res.text).toContain('NotFoundError')
      })
  })

  it('should throw an error on api failure', () => {
    reportedAdjudicationsService.getConfirmationDetails.mockRejectedValue(new Error('error message content'))
    return request(app)
      .get(adjudicationUrls.printReport.urls.dis12('123'))
      .expect('Content-Type', /html/)
      .expect(res => {
        expect(res.text).toContain('Error: error message content')
      })
  })
})
