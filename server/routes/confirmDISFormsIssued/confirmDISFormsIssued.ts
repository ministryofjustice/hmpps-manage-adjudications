import { Request, Response } from 'express'
import ReportedAdjudicationsService from '../../services/reportedAdjudicationsService'
import LocationService from '../../services/locationService'
import { Location } from '../../data/PrisonLocationResult'
import { FormError } from '../../@types/template'
import {
  DISFormfilterFromUiFilter,
  DISUiFilter,
  fillInDISFormFilterDefaults,
  uiDISFormFilterFromRequest,
  DISFormUiFilterFromBody,
  validate,
  validateLocation,
} from '../../utils/adjudicationFilterHelper'
import { ReportedAdjudicationEnhancedWithIssuingDetails } from '../../data/ReportedAdjudicationResult'
import adjudicationUrls from '../../utils/urlGenerator'
import { formatDateForDatePicker } from '../../utils/utils'

export default class confirmDISFormsIssuedRoutes {
  constructor(
    private readonly reportedAdjudicationsService: ReportedAdjudicationsService,
    private readonly locationService: LocationService,
  ) {}

  private renderView = async (
    req: Request,
    res: Response,
    filter: DISUiFilter,
    possibleLocations: Location[],
    results: ReportedAdjudicationEnhancedWithIssuingDetails[],
    errors: FormError[],
  ): Promise<void> => {
    return res.render(`pages/confirmDISFormsIssued`, {
      reports: results,
      filter,
      possibleLocations,
      results,
      errors,
      today: formatDateForDatePicker(new Date().toISOString(), 'short'),
    })
  }

  view = async (req: Request, res: Response): Promise<void> => {
    const { user } = res.locals
    const uiFilter = fillInDISFormFilterDefaults(uiDISFormFilterFromRequest(req))
    const filter = DISFormfilterFromUiFilter(uiFilter)
    const possibleLocations = await this.locationService.getLocationsForUser(user)
    const errors = validateLocation(filter.locationId, possibleLocations)
    if (errors.length) return this.renderView(req, res, uiFilter, possibleLocations, [], errors)

    const results = await this.reportedAdjudicationsService.getAdjudicationDISFormData(res.locals.user, filter, false)
    const filteredResults = filter.locationId
      ? this.reportedAdjudicationsService.filterAdjudicationsByLocation(results, filter.locationId, possibleLocations)
      : results
    return this.renderView(req, res, uiFilter, possibleLocations, filteredResults, [])
  }

  submit = async (req: Request, res: Response): Promise<void> => {
    const uiFilter = DISFormUiFilterFromBody(req)
    const errors = validate(uiFilter)
    if (errors && errors.length !== 0) {
      const possibleLocations = await this.locationService.getLocationsForUser(res.locals.user)
      return this.renderView(req, res, uiFilter, possibleLocations, [], errors)
    }
    return res.redirect(adjudicationUrls.confirmDISFormsIssued.urls.filter(uiFilter))
  }
}
