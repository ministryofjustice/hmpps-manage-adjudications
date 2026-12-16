import { AuditServiceFactory } from '@ministryofjustice/hmpps-audit-client'
import { PermissionsService } from '@ministryofjustice/hmpps-prison-permissions-lib'
import { dataAccess } from '../data'
import config from '../config'
import logger from '../../logger'
import UserService from './userService'
import HmppsAuthClient from '../data/hmppsAuthClient'
import TokenStore from '../data/tokenStore'
import PlaceOnReportService from './placeOnReportService'
import CuriousApiService from './curiousApiService'
import ReportedAdjudicationsService from './reportedAdjudicationsService'
import HighProfilePrisonerService from './highProfilePrisonerService'
import PrisonerSearchService from './prisonerSearchService'
import LocationService from './locationService'
import DecisionTreeService from './decisionTreeService'
import decisionTree, {
  paragraph1,
  paragraph12,
  paragraph1A,
  paragraph7,
  paragraph8,
  paragraph9,
  paragraph24,
  paragraph18,
  paragraph23,
  paragraph22,
  paragraph1AV2,
} from '../offenceCodeDecisions/DecisionTree'
import DamagesSessionService from './damagesSessionService'
import EvidenceSessionService from './evidenceSessionService'
import WitnessesSessionService from './witnessesSessionService'
import HearingsService from './hearingsService'
import OutcomesService from './outcomesService'
import PunishmentsService from './punishmentsService'
import PunishmentBatchSessionService from './punishmentBatchSessionService'
import RehabBatchSessionService from './rehabBatchSessionService'
import ChartApiService from './chartApiService'
import HmppsManageUsersClient from '../data/hmppsManageUsersClient'
import CreateOnBehalfOfSessionService from '../routes/createOnBehalfOf/createOnBehalfOfSessionService'
import FrontendComponentService from './frontendComponentService'
import FrontendComponentApiClient from '../data/frontendComponentApiClient'

const hmppsAuthClient = new HmppsAuthClient(new TokenStore())
const hmppsManageUsersClient = new HmppsManageUsersClient()
const frontendComponentApiClient = new FrontendComponentApiClient()
const userService = new UserService(hmppsAuthClient, hmppsManageUsersClient)
const locationService = new LocationService(hmppsAuthClient)
// Shared HMPPS logic for "may this member of staff see this prisoner's adjudications?". The library
// fetches prisoner data from prisoner-search itself using a system (client-credentials) token, which
// the existing HmppsAuthClient already provides and caches. The system client must hold
// ROLE_VIEW_PRISONER_DATA for these calls to succeed.
const permissionsService = PermissionsService.create({
  permissionsConfig: config.features.highProfilePrisonersEnabled ? config.apis.permissions : undefined,
  prisonerSearchConfig: config.apis.prisonerSearch,
  authenticationClient: { getToken: (username?: string) => hmppsAuthClient.getSystemClientToken(username) },
  logger,
})
const highProfilePrisonerService = new HighProfilePrisonerService(permissionsService)
const prisonerSearchService = new PrisonerSearchService(hmppsAuthClient, highProfilePrisonerService)

const placeOnReportService = new PlaceOnReportService(
  hmppsAuthClient,
  hmppsManageUsersClient,
  locationService,
  highProfilePrisonerService,
)
const curiousApiService = new CuriousApiService()
const chartApiService = new ChartApiService(hmppsAuthClient)
const reportedAdjudicationsService = new ReportedAdjudicationsService(
  hmppsAuthClient,
  hmppsManageUsersClient,
  curiousApiService,
  locationService,
  userService,
  highProfilePrisonerService,
)
const damagesSessionService = new DamagesSessionService()
const evidenceSessionService = new EvidenceSessionService()
const decisionTreeService = new DecisionTreeService(
  placeOnReportService,
  userService,
  reportedAdjudicationsService,
  decisionTree,
  [
    paragraph1,
    paragraph1A,
    paragraph1AV2,
    paragraph7,
    paragraph8,
    paragraph9,
    paragraph12,
    paragraph24,
    paragraph18,
    paragraph23,
    paragraph22,
  ],
)
const witnessesSessionService = new WitnessesSessionService()
const hearingsService = new HearingsService(hmppsAuthClient)
const outcomesService = new OutcomesService()
const punishmentsService = new PunishmentsService(hmppsAuthClient, hmppsManageUsersClient)
const punishmentBatchSessionService = new PunishmentBatchSessionService()
const rehabBatchSessionService = new RehabBatchSessionService(punishmentsService)
const createOnBehalfOfSessionService = new CreateOnBehalfOfSessionService()
const frontendComponentService = new FrontendComponentService(frontendComponentApiClient)

const auditService = AuditServiceFactory.createInstance(config.sqs.audit, logger)

const { applicationInfo } = dataAccess()

export const services = {
  userService,
  placeOnReportService,
  reportedAdjudicationsService,
  prisonerSearchService,
  locationService,
  decisionTreeService,
  damagesSessionService,
  evidenceSessionService,
  witnessesSessionService,
  hearingsService,
  outcomesService,
  punishmentsService,
  punishmentBatchSessionService,
  rehabBatchSessionService,
  applicationInfo,
  chartApiService,
  createOnBehalfOfSessionService,
  frontendComponentService,
  permissionsService,
  highProfilePrisonerService,
  auditService,
}

export type Services = typeof services
