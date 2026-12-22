import { Request, Response } from 'express'
import mojPaginationFromPageResponse, { pageRequestFrom } from '../../utils/mojPagination/pagination'
import { formatDateForDatePicker } from '../../utils/utils'
import { ReportedAdjudication } from '../../data/ReportedAdjudicationResult'
import { ApiPageResponse } from '../../data/ApiData'
import adjudicationUrls from '../../utils/urlGenerator'
import {
  adjudicationHistoryFilterFromUiFilter,
  AdjudicationHistoryUiFilter,
  adjudicationHistoryUiFilterFromBody,
  establishmentCheckboxes,
  fillInAdjudicationHistoryDefaults,
  punishmentCheckboxes,
  reportedAdjudicationStatuses,
  selectedAgenciesIn,
  uiAdjudicationHistoryFilterFromRequest,
  validate,
} from '../../utils/adjudicationFilterHelper'
import { FormError } from '../../@types/template'
import { PrisonerResultSummary } from '../../services/placeOnReportService'
import ReportedAdjudicationsService, { PrisonsForHistory } from '../../services/reportedAdjudicationsService'
import { AdjudicationHistoryBookingType } from '../../data/AdjudicationHistoryData'

export default class AdjudicationHistoryRoutes {
  constructor(private readonly reportedAdjudicationsService: ReportedAdjudicationsService) {}

  private renderView = async (
    req: Request,
    res: Response,
    filter: AdjudicationHistoryUiFilter,
    results: ApiPageResponse<ReportedAdjudication>,
    errors: FormError[],
    prisoner: PrisonerResultSummary,
    { allPrisons, prisonsInLatestPeriod }: PrisonsForHistory,
    historyMayBeIncomplete = false,
  ): Promise<void> => {
    const establishments = await this.reportedAdjudicationsService.getEstablishmentsForHistoryFilter(
      prisoner,
      prisonsInLatestPeriod,
      res.locals.user,
    )
    res.render(`pages/adjudicationHistory.njk`, {
      prisonerNumber: req.params.prisonerNumber,
      prisoner,
      adjudications: results,
      filter,
      statuses: reportedAdjudicationStatuses(filter),
      establishments: establishmentCheckboxes(filter, establishments),
      punishment: punishmentCheckboxes(filter),
      pagination: mojPaginationFromPageResponse(
        results,
        new URL(`${req.protocol}://${req.get('host')}${req.originalUrl}`),
      ),
      errors,
      maxDate: formatDateForDatePicker(new Date().toISOString(), 'short'),
      allPrisons,
      historyMayBeIncomplete,
    })
  }

  view = async (req: Request, res: Response): Promise<void> => {
    const { prisonerNumber } = req.params
    const { user } = res.locals
    const uiFilter = fillInAdjudicationHistoryDefaults(uiAdjudicationHistoryFilterFromRequest(req))
    const filter = adjudicationHistoryFilterFromUiFilter(uiFilter)
    const prisoner = await this.reportedAdjudicationsService.getPrisonerDetails(prisonerNumber, user)

    const prisons = await this.reportedAdjudicationsService.getPrisonsForHistory(prisonerNumber, user)
    const results = await this.reportedAdjudicationsService.getAdjudicationHistory(
      prisoner,
      prisons.allPrisons,
      filter,
      pageRequestFrom(20, +req.query.pageNumber || 1),
      res.locals.user,
    )
    // Only the current booking without a chosen establishment needs every prison, so only it can be missing reports
    const historyMayBeIncomplete =
      !prisons.complete &&
      filter.bookingType !== AdjudicationHistoryBookingType.ALL &&
      selectedAgenciesIn(filter).length === 0
    return this.renderView(req, res, uiFilter, results, [], prisoner, prisons, historyMayBeIncomplete)
  }

  submit = async (req: Request, res: Response): Promise<void> => {
    const { prisonerNumber } = req.params
    const { user } = res.locals
    const uiFilter = adjudicationHistoryUiFilterFromBody(req)
    const errors = validate(uiFilter)
    if (errors && errors.length !== 0) {
      const prisoner = await this.reportedAdjudicationsService.getPrisonerDetails(prisonerNumber, user)
      const prisons = await this.reportedAdjudicationsService.getPrisonsForHistory(prisonerNumber, user)
      return this.renderView(
        req,
        res,
        uiFilter,
        { size: 20, number: 0, totalElements: 0, content: [] },
        errors,
        prisoner,
        prisons,
      )
    }
    return res.redirect(adjudicationUrls.adjudicationHistory.urls.filter(prisonerNumber, uiFilter))
  }
}
