import url from 'url'
import { Request, Response } from 'express'
import { ParsedUrlQuery } from 'querystring'
import UserService from '../../../../services/userService'
import { hasAnyRole } from '../../../../utils/utils'
import adjudicationUrls from '../../../../utils/urlGenerator'
import { FormError } from '../../../../@types/template'
import { validateBatchForm } from './validation'
import PunishmentsService from '../../../../services/punishmentsService'
import type RehabBatchSessionService from '../../../../services/rehabBatchSessionService'
import { PunishmentData, convertPunishmentType } from '../../../../data/PunishmentResult'

type PageData = {
  error?: FormError
  hasRehabilitativeActivitiesDetails?: string
  numberOfActivities?: string
}

const punishmentName = (punishment: PunishmentData) =>
  convertPunishmentType(
    punishment.type,
    punishment.stoppagePercentage,
    punishment.privilegeType,
    punishment.otherPrivilege,
  )

// "Loss of TV" → "loss of TV", for use mid-sentence
const lowerFirst = (text: string) => (text ? text.charAt(0).toLowerCase() + text.slice(1) : text)

export default class HasRehabilitativeActivitiesDetailsPage {
  constructor(
    private readonly userService: UserService,
    private readonly punishmentsService: PunishmentsService,
    private readonly rehabBatchSessionService: RehabBatchSessionService,
  ) {}

  private renderView = async (req: Request, res: Response, pageData: PageData): Promise<void> => {
    const { chargeNumber, redisId } = req.params
    const { error, hasRehabilitativeActivitiesDetails, numberOfActivities } = pageData

    // The journey moves through the punishments ticked on "Which punishments have a rehabilitative activity condition?"
    let title: string
    let appliesTo: string[] = []
    const batch = this.rehabBatchSessionService.get(req, chargeNumber)
    const rehabBatchId = batch?.id ?? ''
    if (batch?.sameForAll && batch.redisIds.length > 1) {
      title = 'Do you have the details of the rehabilitative activities?'
      appliesTo = batch.redisIds
        .map(id => this.punishmentsService.getSessionPunishment(req, chargeNumber, id))
        .filter(Boolean)
        .map(punishmentName)
    } else {
      const punishment = this.punishmentsService.getSessionPunishment(req, chargeNumber, redisId)
      title = `Do you have the details of the rehabilitative activities for ${lowerFirst(punishmentName(punishment))}?`
    }

    return res.render(`pages/hasRehabilitativeActivitiesDetails.njk`, {
      cancelHref: adjudicationUrls.awardPunishments.urls.modified(chargeNumber),
      errors: error ? [error] : [],
      hasRehabilitativeActivitiesDetails,
      numberOfActivities,
      title,
      appliesTo,
      rehabBatchId,
    })
  }

  view = async (req: Request, res: Response): Promise<void> => {
    const userRoles = await this.userService.getUserRoles(res.locals.user.token)
    const { chargeNumber, redisId } = req.params

    const sessionData = await this.punishmentsService.getSessionPunishment(req, chargeNumber, redisId)

    let hasRehabilitativeActivitiesDetails = null

    if (sessionData?.hasRehabilitativeActivitiesDetails === true) {
      hasRehabilitativeActivitiesDetails = 'YES'
    } else if (sessionData?.hasRehabilitativeActivitiesDetails === false) {
      hasRehabilitativeActivitiesDetails = 'NO'
    }

    if (!hasAnyRole(['ADJUDICATIONS_REVIEWER'], userRoles)) {
      return res.render('pages/notFound.njk', { url: req.headers.referer || adjudicationUrls.homepage.root })
    }

    if (!sessionData) {
      return res.redirect(adjudicationUrls.awardPunishments.urls.modified(chargeNumber))
    }

    // Only reached for a punishment ticked on the selection page. Without that, nothing on this form would be
    // saved, so ask which punishments have a condition instead.
    if (!this.rehabBatchSessionService.includes(req, chargeNumber, redisId)) {
      return res.redirect(adjudicationUrls.whichPunishmentsHaveRehabilitativeActivities.urls.start(chargeNumber))
    }

    const numberOfActivities =
      hasRehabilitativeActivitiesDetails === 'YES' && sessionData.rehabilitativeActivities?.length
        ? String(sessionData.rehabilitativeActivities.length)
        : null
    return this.renderView(req, res, { hasRehabilitativeActivitiesDetails, numberOfActivities })
  }

  submit = async (req: Request, res: Response): Promise<void> => {
    const { chargeNumber, redisId } = req.params
    const { hasRehabilitativeActivitiesDetails } = req.body
    const numberOfActivities = String(req.body.numberOfActivities ?? '').trim()

    if (!this.punishmentsService.getSessionPunishment(req, chargeNumber, redisId)) {
      return res.redirect(adjudicationUrls.awardPunishments.urls.modified(chargeNumber))
    }
    if (!this.rehabBatchSessionService.isCurrentForm(req, chargeNumber, redisId, req.body.rehabBatchId)) {
      return res.redirect(this.rehabBatchSessionService.nextUrl(req, chargeNumber))
    }

    const error = validateBatchForm({ hasDetails: hasRehabilitativeActivitiesDetails, numberOfActivities })
    if (error) return this.renderView(req, res, { error, hasRehabilitativeActivitiesDetails, numberOfActivities })

    if (hasRehabilitativeActivitiesDetails === 'YES') {
      // the punishment keeps any activities it has until all the new ones are entered
      this.rehabBatchSessionService.startDraft(req, chargeNumber, redisId)
      return res.redirect(
        url.format({
          pathname: adjudicationUrls.rehabilitativeActivityDetails.urls.start(chargeNumber, redisId),
          // as a plain number, so "02" becomes 2 and matches the activity number on the last activity
          query: {
            numberOfActivities: String(Number(numberOfActivities)),
            currentActivityNumber: '1',
          } as ParsedUrlQuery,
        }),
      )
    }

    // No details yet: one "Not entered" activity, which can be completed from the report later
    await this.punishmentsService.addEmptyRehabilitativeActivities(req, chargeNumber, redisId, 1)
    this.rehabBatchSessionService.completeItem(req, chargeNumber, redisId)
    return res.redirect(this.rehabBatchSessionService.nextUrl(req, chargeNumber))
  }
}
