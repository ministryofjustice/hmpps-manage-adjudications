import { Request, Response } from 'express'
import ReportedAdjudicationsService from '../../services/reportedAdjudicationsService'
import LocationService from '../../services/locationService'
import { Location } from '../../data/PrisonLocationResult'
import { FormError } from '../../@types/template'
import {
  validate,
  validateLocation,
  uiPrintDISFormFilterFromRequest,
  fillInPrintDISFormFilterDefaults,
  printDISFormfilterFromUiFilter,
  PrintDISFormsUiFilter,
  PrintDISFormUiFilterFromBody,
} from '../../utils/adjudicationFilterHelper'
import { ReportedAdjudicationEnhancedWithIssuingDetails } from '../../data/ReportedAdjudicationResult'
import adjudicationUrls from '../../utils/urlGenerator'
import { formatDateForDatePicker } from '../../utils/utils'

export default class printCompletedDISFormsRoutes {
  constructor(
    private readonly reportedAdjudicationsService: ReportedAdjudicationsService,
    private readonly locationService: LocationService,
  ) {}

  private renderView = async (
    res: Response,
    filter: PrintDISFormsUiFilter,
    possibleLocations: Location[],
    results: ReportedAdjudicationEnhancedWithIssuingDetails[],
    errors: FormError[],
  ): Promise<void> => {
    return res.render(`pages/printCompletedDIS12Forms`, {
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
    const uiFilter = fillInPrintDISFormFilterDefaults(uiPrintDISFormFilterFromRequest(req))
    const filter = printDISFormfilterFromUiFilter(uiFilter)
    const possibleLocations = await this.locationService.getLocationsForUser(user)
    const errors = validateLocation(filter.locationId, possibleLocations)
    if (errors.length) return this.renderView(res, uiFilter, possibleLocations, [], errors)

    const results = await this.reportedAdjudicationsService.getAdjudicationDISFormData(res.locals.user, filter, true)
    const filteredResults = filter.locationId
      ? this.reportedAdjudicationsService.filterAdjudicationsByLocation(results, filter.locationId, possibleLocations)
      : results
    return this.renderView(res, uiFilter, possibleLocations, filteredResults, [])
  }

  submit = async (req: Request, res: Response): Promise<void> => {
    const uiFilter = PrintDISFormUiFilterFromBody(req)
    const errors = validate(uiFilter)
    if (errors && errors.length !== 0) {
      const possibleLocations = await this.locationService.getLocationsForUser(res.locals.user)
      return this.renderView(res, uiFilter, possibleLocations, [], errors)
    }
    return res.redirect(adjudicationUrls.printCompletedDisForms.urls.filter(uiFilter))
  }
}
