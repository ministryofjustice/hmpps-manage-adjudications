import { Express } from 'express'
import request from 'supertest'
import { Readable } from 'stream'
import { PermissionsService, PrisonerAdjudicationsPermission } from '@ministryofjustice/hmpps-prison-permissions-lib'
import appWithAllRoutes from './testutils/appSetup'
import PlaceOnReportService from '../services/placeOnReportService'
import HighProfilePrisonerService from '../services/highProfilePrisonerService'
import mockPermissions, { stubPermissionsService } from './testutils/mockPermissions'

jest.mock('../services/placeOnReportService.ts')
jest.mock('../services/highProfilePrisonerService.ts')
jest.mock('@ministryofjustice/hmpps-prison-permissions-lib', () => ({
  ...jest.requireActual('@ministryofjustice/hmpps-prison-permissions-lib'),
  isGranted: jest.fn(),
  prisonerPermissionsGuard: jest.fn(),
}))

const placeOnReportService = new PlaceOnReportService(null, null, null) as jest.Mocked<PlaceOnReportService>
const highProfilePrisonerService = new HighProfilePrisonerService(null) as jest.Mocked<HighProfilePrisonerService>

const prisoner = { prisonerNumber: 'G7234VB', prisonId: 'BXI' } as Awaited<
  ReturnType<PermissionsService['getPrisonerDetails']>
>

const buildApp = (granted: boolean): Express => {
  mockPermissions({ [PrisonerAdjudicationsPermission.read]: granted })
  const permissionsService = stubPermissionsService() as jest.Mocked<PermissionsService>
  permissionsService.getPrisonerDetails.mockResolvedValue(prisoner)
  return appWithAllRoutes(
    { production: false },
    { placeOnReportService, highProfilePrisonerService, permissionsService },
  )
}

beforeEach(() => highProfilePrisonerService.isRestricted.mockResolvedValue(false))

afterEach(() => jest.resetAllMocks())

describe('GET /prisoner/:prisonerNumber/image', () => {
  it('serves the prisoner image when the user may view the prisoner', () => {
    placeOnReportService.getPrisonerImage.mockResolvedValue(Readable.from(Buffer.from('image-bytes')))

    return request(buildApp(true))
      .get('/prisoner/G7234VB/image')
      .expect(200)
      .expect('Content-Type', /image\/jpeg/)
      .expect(() => {
        expect(placeOnReportService.getPrisonerImage).toHaveBeenCalledWith('G7234VB', expect.anything())
      })
  })

  it('serves the placeholder without fetching the image when the user may not view the prisoner', () => {
    return request(buildApp(false))
      .get('/prisoner/G7234VB/image')
      .expect(200)
      .expect(() => {
        expect(placeOnReportService.getPrisonerImage).not.toHaveBeenCalled()
      })
  })

  it.each(['G7234VB', 'g7234vb'])('serves the placeholder when the prisoner is restricted (%s)', prisonerNumber => {
    highProfilePrisonerService.isRestricted.mockResolvedValue(true)

    return request(buildApp(true))
      .get(`/prisoner/${prisonerNumber}/image`)
      .expect(200)
      .expect(() => {
        // The check must use the record from Prisoner Search, not the number typed in the address
        expect(highProfilePrisonerService.isRestricted).toHaveBeenCalledWith(prisoner, expect.anything())
        expect(placeOnReportService.getPrisonerImage).not.toHaveBeenCalled()
      })
  })
})
