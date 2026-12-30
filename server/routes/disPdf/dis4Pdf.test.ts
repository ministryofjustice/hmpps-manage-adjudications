import { Request, Response } from 'express'
import nock from 'nock'

import ReportedAdjudicationsService from '../../services/reportedAdjudicationsService'
import { ReportedAdjudication } from '../../data/ReportedAdjudicationResult'
import { ConfirmedOnReportData } from '../../data/ConfirmedOnReportData'
import TestData from '../testutils/testData'
import Dis4Pdf from './dis4Pdf'
import config from '../../config'

jest.mock('../../services/reportedAdjudicationsService.ts')

const reportedAdjudicationsService = new ReportedAdjudicationsService(
  null,
  null,
  null,
  null,
  null,
) as jest.Mocked<ReportedAdjudicationsService>

const testData = new TestData()

const reportedAdjudication: ReportedAdjudication = testData.reportedAdjudication({
  chargeNumber: '1524493',
  prisonerNumber: 'G6415GD',
})

const confirmedOnReportData: ConfirmedOnReportData = {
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
  prisonName: 'MDI',
}

beforeEach(() => {
  reportedAdjudicationsService.getConfirmationDetails.mockResolvedValue(confirmedOnReportData)
})

afterEach(() => {
  jest.resetAllMocks()
})

describe('GET /dis4', () => {
  it('should render a PDF view of an DIS4 report', async () => {
    const res: Response = {
      render: jest.fn(),
      renderPdf: jest.fn(),
      redirect: jest.fn(),
      locals: {},
    } as unknown as Response

    const req: Request = {
      params: { chargeNumber: reportedAdjudication.chargeNumber },
    } as unknown as Request
    await new Dis4Pdf(reportedAdjudicationsService).renderPdf(req, res)
    expect(res.renderPdf).toHaveBeenCalled()
    expect(res.renderPdf).toHaveBeenCalledWith(
      'pages/adjudicationHearingContinuation',
      {
        adjudicationsUrl: 'http://host.docker.internal:3000',
        adjudicationHearingContinuationData: {
          chargeNumber: '1524493',
          prisonerDisplayName: 'Smith, John',
          prisonerLocationDescription: 'Moorland (HMP & YOI) - 5-2-A-050',
          prisonerNumber: 'H5123BY',
        },
      },
      'pages/adjudicationHearingContinuationHeader',
      {},
      'pages/adjudicationHearingContinuationFooter',
      { chargeNumber: '1524493' },
      {
        filename: 'adjudication-hearing-continuation-1524493.pdf',
        pdfMargins: { marginBottom: '0.8', marginLeft: '0.0', marginRight: '0.0', marginTop: '1.0', scale: '0.93' },
      },
    )
  })

  it('still renders when the Communication Needs API is not available, as the languages are not on this form', async () => {
    const { default: ActualService } = jest.requireActual('../../services/reportedAdjudicationsService')
    const service: ReportedAdjudicationsService = new ActualService(
      { getSystemClientToken: async () => 'token' },
      { getUserFromUsername: async () => ({ name: 'Test User' }) },
      { getNeurodiversitiesForReport: async (): Promise<string[]> => [] },
      {
        getIncidentLocation: async () => ({ prisonId: 'MDI', localName: 'Adj' }),
        getAgency: async () => ({ description: 'Moorland (HMP & YOI)' }),
      },
      null,
      { isRestricted: async () => false },
    )
    nock(config.apis.adjudications.url)
      .get('/reported-adjudications/1524493/v2?includeActivated=true')
      .reply(200, { reportedAdjudication })
    nock(config.apis.prisonerSearch.url)
      .get('/prisoner/G6415GD')
      .reply(200, { prisonerNumber: 'G6415GD', firstName: 'JOHN', lastName: 'SMITH', prisonId: 'MDI' })
    const communicationNeeds = nock(config.apis.communicationNeeds.url).persist().get(/.*/).reply(500)
    const res = {
      renderPdf: jest.fn(),
      status: jest.fn().mockReturnThis(),
      send: jest.fn(),
      locals: { user: { ...testData.userFromUsername(), meta: { caseLoadId: 'MDI' } } },
    }

    try {
      await new Dis4Pdf(service).renderPdf(
        { params: { chargeNumber: '1524493' } } as unknown as Request,
        res as unknown as Response,
      )
      expect(res.status).not.toHaveBeenCalled()
      expect(res.renderPdf).toHaveBeenCalledTimes(1)
      expect(communicationNeeds.isDone()).toBe(false)
    } finally {
      nock.cleanAll()
    }
  })
})
