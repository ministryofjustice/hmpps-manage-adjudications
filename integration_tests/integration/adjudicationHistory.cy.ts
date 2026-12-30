import AdjudicationHistoryPage from '../pages/adjudicationHistory'
import Page from '../pages/page'
import { formatDateForDatePicker, generateRange } from '../../server/utils/utils'
import { ReportedAdjudication, ReportedAdjudicationStatus } from '../../server/data/ReportedAdjudicationResult'
import adjudicationUrls from '../../server/utils/urlGenerator'
import TestData from '../../server/routes/testutils/testData'
import { PunishmentType } from '../../server/data/PunishmentResult'

const testData = new TestData()

context('Adjudication history', () => {
  beforeEach(() => {
    cy.task('reset')
    cy.task('stubSignIn', ['NOT_REVIEWER'])
    cy.task('stubAuthUser')
    cy.task('stubGetPrisonerPermissionDetails')
    cy.task('stubGetPrisonerDetails', {
      prisonerNumber: 'G6415GD',
      response: testData.prisonerResultSummary({
        offenderNo: 'G6415GD',
        firstName: 'JOHN',
        lastName: 'SMITH',
      }),
    })
    cy.task('stubGetPrisonNames', [
      { prisonId: 'MDI', prisonName: 'Moorland (HMP & YOI)' },
      { prisonId: 'LEI', prisonName: 'Leeds (HMP)' },
    ])
    cy.task('stubGetPeriodsInCustody', {
      prisonerNumber: 'G6415GD',
      periods: [testData.periodInCustody(['MDI', '2030-11-01T10:00:00'], ['LEI', '2030-11-19T15:35:17'])],
    })

    cy.signIn()
  })

  it('sends page view events to HMPPS Audit', () => {
    cy.task('stubGetPrisonerAdjudicationHistory', { number: 0, allContent: [] })

    const pageUrl = adjudicationUrls.adjudicationHistory.urls.start('G6415GD')
    cy.visit(pageUrl)
    Page.verifyOnPage(AdjudicationHistoryPage)

    const event = {
      who: 'USER1',
      service: 'hmpps-manage-adjudications',
      subjectId: 'G6415GD',
      subjectType: 'PRISONER_ID',
      details: JSON.stringify({ pageUrl }),
    }
    cy.verifyAuditEvents(pageUrl, [
      { ...event, what: 'PAGE_VIEW' },
      { ...event, what: 'PAGE_VIEW_ACCESS_ATTEMPT' },
    ])
  })

  it('should say when there are no results', () => {
    cy.task('stubGetPrisonerAdjudicationHistory', { number: 0, allContent: [] })

    cy.visit(adjudicationUrls.adjudicationHistory.urls.start('G6415GD'))
    const adjudicationHistoryPage: AdjudicationHistoryPage = Page.verifyOnPage(AdjudicationHistoryPage)

    adjudicationHistoryPage.noResultsMessage().should('exist')
    adjudicationHistoryPage.paginationResults().should('not.exist')
  })

  it('should only offer the user’s own prisons in the filter for a high-profile prisoner held elsewhere', () => {
    // Seeing the adjudications of a prisoner outside the user's caseloads needs global search, and the reception
    // or POM role (hmpps-prison-permissions-lib)
    cy.clearCookies()
    cy.task('stubSignIn', ['ROLE_GLOBAL_SEARCH', 'ROLE_PRISON_RECEPTION'])
    cy.signIn()
    cy.task('stubGetPrisonerDetails', {
      prisonerNumber: 'G6415GD',
      response: testData.prisonerResultSummary({
        offenderNo: 'G6415GD',
        firstName: 'JOHN',
        lastName: 'SMITH',
        agencyId: 'LEI',
      }),
    })
    cy.task('stubCheckHighProfilePrisoners', {
      prisonerNumbersToCheck: ['G6415GD'],
      highProfilePrisoners: ['G6415GD'],
    })
    cy.task('stubGetPrisonerAdjudicationHistory', {
      number: 0,
      allContent: [
        testData.reportedAdjudication({
          chargeNumber: '1',
          prisonerNumber: 'G6415GD',
          dateTimeOfIncident: '2023-11-15T11:30:00',
        }),
      ],
    })

    cy.visit(adjudicationUrls.adjudicationHistory.urls.start('G6415GD'))
    const adjudicationHistoryPage: AdjudicationHistoryPage = Page.verifyOnPage(AdjudicationHistoryPage)

    adjudicationHistoryPage.establishmentFilters().should('have.length', 1).and('contain.text', 'Moorland (HMP & YOI)')
    adjudicationHistoryPage.card().should('contain.text', 'Happened at: Moorland (HMP & YOI)')
  })

  it('should offer every prison in the filter for any other prisoner', () => {
    cy.task('stubGetPrisonerAdjudicationHistory', { number: 0, allContent: [] })

    cy.visit(adjudicationUrls.adjudicationHistory.urls.start('G6415GD'))
    const adjudicationHistoryPage: AdjudicationHistoryPage = Page.verifyOnPage(AdjudicationHistoryPage)

    adjudicationHistoryPage.establishmentFilters().should('have.length', 2).and('contain.text', 'Leeds (HMP)')
  })

  it('should show every period in custody, and say so, when the Person Location API is unavailable', () => {
    cy.task('stubGetPeriodsInCustody', { prisonerNumber: 'G6415GD', status: 503 })
    cy.task('stubGetPrisonerAdjudicationHistory', {
      number: 0,
      allContent: [testData.reportedAdjudication({ chargeNumber: '1', prisonerNumber: 'G6415GD' })],
      filter: {},
    })

    cy.visit(adjudicationUrls.adjudicationHistory.urls.start('G6415GD'))
    const adjudicationHistoryPage: AdjudicationHistoryPage = Page.verifyOnPage(AdjudicationHistoryPage)

    cy.contains('Establishment (current period in custody only)').should('not.exist')
    cy.get('[data-qa="adjudication-history-current-period-not-found"]').should('exist')
    adjudicationHistoryPage.card().should('contain.text', 'Happened at: Moorland (HMP & YOI)')
  })

  it('should show every period in custody when chosen', () => {
    cy.task('stubGetPrisonerAdjudicationHistory', {
      number: 0,
      allContent: [testData.reportedAdjudication({ chargeNumber: '1', prisonerNumber: 'G6415GD' })],
      filter: {},
    })

    cy.visit(`${adjudicationUrls.adjudicationHistory.urls.start('G6415GD')}?bookingType=all`)
    const adjudicationHistoryPage: AdjudicationHistoryPage = Page.verifyOnPage(AdjudicationHistoryPage)

    cy.get('[data-qa="adjudication-history-current-period-not-found"]').should('not.exist')
    adjudicationHistoryPage.card().should('have.length', 1)
  })

  it('should display the results correctly - no punishments present', () => {
    const manyReportedAdjudications: ReportedAdjudication[] = generateRange(1, 5, _ => {
      return testData.reportedAdjudication({
        chargeNumber: _ as unknown as string,
        prisonerNumber: 'G6415GD',
        dateTimeOfIncident: '2023-11-15T11:30:00',
        dateTimeOfDiscovery: '2323-11-15T11:30:00',
        offenceDetails: {
          offenceCode: 17002,
          offenceRule: {
            paragraphNumber: '18',
            paragraphDescription:
              'Destroys or damages any part of a young offender institution or any other property other than his own',
          },
        },
        punishments: [],
      })
    })
    cy.task('stubGetPrisonerAdjudicationHistory', {
      number: 0,
      allContent: manyReportedAdjudications,
    })

    cy.visit(adjudicationUrls.adjudicationHistory.urls.start('G6415GD'))
    const adjudicationHistoryPage: AdjudicationHistoryPage = Page.verifyOnPage(AdjudicationHistoryPage)
    adjudicationHistoryPage.card().should('have.length', 5)
    adjudicationHistoryPage.card().first().should('contain.text', '1')
    adjudicationHistoryPage.card().first().should('contain.text', 'Date of discovery: 15/11/2323 - 11:30')
    adjudicationHistoryPage.card().first().should('contain.text', 'Happened at: Moorland (HMP & YOI)')
    adjudicationHistoryPage.card().first().should('contain.text', 'Awaiting review')
    adjudicationHistoryPage
      .card()
      .first()
      .should(
        'contain.text',
        'Destroys or damages any part of a young offender institution or any other property other than his own',
      )
  })
  it('should display the results correctly - punishments present', () => {
    const manyReportedAdjudications: ReportedAdjudication[] = generateRange(1, 5, _ => {
      return testData.reportedAdjudication({
        chargeNumber: _ as unknown as string,
        prisonerNumber: 'G6415GD',
        dateTimeOfIncident: '2023-11-15T11:30:00',
        dateTimeOfDiscovery: '2323-11-15T11:30:00',
        offenceDetails: {
          offenceCode: 17002,
          offenceRule: {
            paragraphNumber: '18',
            paragraphDescription:
              'Destroys or damages any part of a young offender institution or any other property other than his own',
          },
        },
        punishments: [
          testData.punishmentWithSchedule({}),
          testData.punishmentWithSchedule({ type: PunishmentType.ADDITIONAL_DAYS, schedule: { duration: 1 } }),
        ],
      })
    })
    cy.task('stubGetPrisonerAdjudicationHistory', {
      number: 0,
      allContent: manyReportedAdjudications,
    })

    cy.visit(adjudicationUrls.adjudicationHistory.urls.start('G6415GD'))
    const adjudicationHistoryPage: AdjudicationHistoryPage = Page.verifyOnPage(AdjudicationHistoryPage)
    adjudicationHistoryPage.card().should('have.length', 5)
    adjudicationHistoryPage.card().first().should('contain.text', '1')
    adjudicationHistoryPage.card().first().should('contain.text', 'Date of discovery: 15/11/2323 - 11:30')
    adjudicationHistoryPage.card().first().should('contain.text', 'Happened at: Moorland (HMP & YOI)')
    adjudicationHistoryPage.card().first().should('contain.text', 'Awaiting review')
    adjudicationHistoryPage
      .card()
      .first()
      .should('contain.text', 'Loss of canteen: 10 days - suspended until 03/04/2023')
    adjudicationHistoryPage.card().first().should('contain.text', 'Additional days: 1 day')
    adjudicationHistoryPage
      .card()
      .first()
      .should(
        'contain.text',
        'Destroys or damages any part of a young offender institution or any other property other than his own',
      )
  })
  it('should contain the link to the report', () => {
    cy.task('stubGetPrisonerAdjudicationHistory', {
      number: 0,
      allContent: [
        testData.reportedAdjudication({
          chargeNumber: '1',
          prisonerNumber: 'G6415GD',
          dateTimeOfIncident: '2023-11-15T11:30:00',
          dateTimeOfDiscovery: '2323-11-15T11:30:00',
          originatingAgencyId: 'LEI',
          otherData: {
            overrideAgencyId: 'SKI',
          },
          offenceDetails: {
            offenceCode: 17002,
            offenceRule: {
              paragraphNumber: '18',
              paragraphDescription:
                'Destroys or damages any part of a young offender institution or any other property other than his own',
            },
          },
        }),
        testData.reportedAdjudication({
          chargeNumber: '2',
          prisonerNumber: 'G6415GD',
          dateTimeOfIncident: '2023-11-15T11:30:00',
          dateTimeOfDiscovery: '2323-11-15T11:30:00',
          originatingAgencyId: 'LEI',
          otherData: {
            overrideAgencyId: 'MDI',
          },
          offenceDetails: {
            offenceCode: 17002,
            offenceRule: {
              paragraphNumber: '18',
              paragraphDescription:
                'Destroys or damages any part of a young offender institution or any other property other than his own',
            },
          },
        }),
        testData.reportedAdjudication({
          chargeNumber: '3',
          prisonerNumber: 'G6415GD',
          dateTimeOfIncident: '2023-11-15T11:30:00',
          dateTimeOfDiscovery: '2323-11-15T11:30:00',
          originatingAgencyId: 'MDI',
          otherData: {
            overrideAgencyId: 'SKI',
          },
          offenceDetails: {
            offenceCode: 17002,
            offenceRule: {
              paragraphNumber: '18',
              paragraphDescription:
                'Destroys or damages any part of a young offender institution or any other property other than his own',
            },
          },
        }),
      ],
    })

    cy.visit(adjudicationUrls.adjudicationHistory.urls.start('G6415GD'))
    const adjudicationHistoryPage: AdjudicationHistoryPage = Page.verifyOnPage(AdjudicationHistoryPage)
    adjudicationHistoryPage.card().should('have.length', 3)
    adjudicationHistoryPage.cardLinks().eq(1).find('a').should('exist')
    adjudicationHistoryPage.cardLinks().last().find('a').should('exist')
    adjudicationHistoryPage.cardLinks().eq(0).find('a').click()
    cy.location().should(loc => {
      expect(loc.pathname).to.eq(adjudicationUrls.prisonerReportConsolidated.urls.view('G6415GD', 1))
    })
  })

  it('pagination should work', () => {
    const manyReportedAdjudications: ReportedAdjudication[] = generateRange(1, 40, _ => {
      return testData.reportedAdjudication({
        chargeNumber: _ as unknown as string,
        prisonerNumber: 'G6415GD',
        dateTimeOfIncident: '2023-11-15T11:30:00',
        dateTimeOfDiscovery: '2323-11-15T11:30:00',
        offenceDetails: {
          offenceCode: 17002,
          offenceRule: {
            paragraphNumber: '18',
            paragraphDescription:
              'Destroys or damages any part of a young offender institution or any other property other than his own',
          },
        },
      })
    })
    cy.task('stubGetPrisonerAdjudicationHistory', {
      number: 0,
      allContent: manyReportedAdjudications,
    })
    cy.task('stubGetPrisonerAdjudicationHistory', {
      number: 1,
      allContent: manyReportedAdjudications,
    })

    cy.visit(adjudicationUrls.adjudicationHistory.urls.start('G6415GD'))
    const adjudicationHistoryPage: AdjudicationHistoryPage = Page.verifyOnPage(AdjudicationHistoryPage)
    adjudicationHistoryPage.card().should('have.length', 20)
    adjudicationHistoryPage.paginationResults().first().should('have.text', 'Showing 1 to 20 of 40 total results')
    adjudicationHistoryPage.paginationLink(1).should('have.attr', 'aria-current', 'page')
    adjudicationHistoryPage.paginationLink(2).should('exist')
    adjudicationHistoryPage.paginationLink(2).click()
    adjudicationHistoryPage.paginationResults().first().should('have.text', 'Showing 21 to 40 of 40 total results')
  })

  it('should page through reports transferred to the chosen establishment, and show all of them for all periods', () => {
    const transferredReports: ReportedAdjudication[] = generateRange(1, 21, _ => {
      return testData.reportedAdjudication({
        chargeNumber: _ as unknown as string,
        prisonerNumber: 'G6415GD',
        originatingAgencyId: 'MDI',
        otherData: { overrideAgencyId: 'LEI' },
      })
    })
    cy.task('stubGetPrisonerAdjudicationHistory', { number: 0, allContent: [] })
    const chosenEstablishment = { fromDate: '2030-11-01', agency: 'LEI' }
    cy.task('stubGetPrisonerAdjudicationHistory', {
      number: 0,
      allContent: transferredReports,
      filter: chosenEstablishment,
    })
    cy.task('stubGetPrisonerAdjudicationHistory', {
      number: 1,
      allContent: transferredReports,
      filter: chosenEstablishment,
    })
    const everyReport = [
      ...transferredReports,
      testData.reportedAdjudication({ chargeNumber: '22', prisonerNumber: 'G6415GD' }),
    ]
    cy.task('stubGetPrisonerAdjudicationHistory', { number: 0, allContent: everyReport, filter: {} })

    cy.visit(adjudicationUrls.adjudicationHistory.urls.start('G6415GD'))
    const adjudicationHistoryPage: AdjudicationHistoryPage = Page.verifyOnPage(AdjudicationHistoryPage)
    cy.get('input[name="agency"][value="LEI"]').check()
    adjudicationHistoryPage.applyFilters().click()
    adjudicationHistoryPage.card().should('have.length', 20)
    adjudicationHistoryPage.paginationResults().first().should('have.text', 'Showing 1 to 20 of 21 total results')
    adjudicationHistoryPage.paginationLink(2).click()
    adjudicationHistoryPage.card().should('have.length', 1)
    adjudicationHistoryPage.paginationResults().first().should('have.text', 'Showing 21 to 21 of 21 total results')

    cy.get('input[name="agency"][value="LEI"]').should('be.checked')
    cy.get('input[name="bookingType"][value="all"]').check()
    adjudicationHistoryPage.applyFilters().click()
    cy.location('search').should('contain', 'agency=LEI')
    adjudicationHistoryPage.card().should('have.length', 20)
    adjudicationHistoryPage.paginationResults().first().should('have.text', 'Showing 1 to 20 of 22 total results')
  })

  it('filtering should work', () => {
    // The chosen date from is later than the start of the period in custody, so it is the one searched from
    cy.task('stubGetPeriodsInCustody', {
      prisonerNumber: 'G6415GD',
      periods: [testData.periodInCustody(['MDI', '2022-10-01T10:00:00'], ['LEI', '2022-10-19T15:35:17'])],
    })
    cy.task('stubGetPrisonerAdjudicationHistory', { number: 0, allContent: [], filter: { fromDate: '2022-10-01' } })
    cy.task('stubGetPrisonerAdjudicationHistory', {
      number: 0,
      allContent: [
        testData.reportedAdjudication({
          chargeNumber: '1',
          prisonerNumber: 'G6415GD',
          dateTimeOfIncident: '2022-11-15T11:30:00',
          dateTimeOfDiscovery: '2022-11-15T11:30:00',
          offenceDetails: {
            offenceCode: 17002,
            offenceRule: {
              paragraphNumber: '18',
              paragraphDescription:
                'Destroys or damages any part of a young offender institution or any other property other than his own',
            },
          },
          status: ReportedAdjudicationStatus.CHARGE_PROVED,
          punishments: [testData.punishmentWithSchedule({ type: PunishmentType.ADDITIONAL_DAYS })],
        }),
      ],
      filter: {
        fromDate: '2022-11-01',
        toDate: '2022-11-20',
        status: ReportedAdjudicationStatus.CHARGE_PROVED,
        agency: 'MDI',
        ada: true,
      },
    })
    cy.visit(adjudicationUrls.adjudicationHistory.urls.start('G6415GD'))
    const adjudicationHistoryPage: AdjudicationHistoryPage = Page.verifyOnPage(AdjudicationHistoryPage)
    adjudicationHistoryPage.noResultsMessage().should('exist')
    const fromDate = formatDateForDatePicker(new Date('11/1/2022').toISOString(), 'short')
    const toDate = formatDateForDatePicker(new Date('11/20/2022').toISOString(), 'short')
    cy.get('#fromDate').type(fromDate)
    cy.get('#toDate').type(toDate)
    cy.get('#agency').check()
    cy.get('#punishment').check()
    cy.get('#status-13').check()
    adjudicationHistoryPage.applyFilters().click()
    adjudicationHistoryPage.card().should('have.length', 1)
    adjudicationHistoryPage.card().first().should('contain.text', '1')
    adjudicationHistoryPage.card().first().should('contain.text', 'Date of discovery: 15/11/2022 - 11:30')
    adjudicationHistoryPage.card().first().should('contain.text', 'Moorland (HMP & YOI)')
    adjudicationHistoryPage.card().first().should('contain.text', 'Charge proved')
  })
})

context('Adjudication history - as ALO', () => {
  beforeEach(() => {
    cy.task('reset')
    cy.task('stubSignIn')
    cy.task('stubAuthUser')
    cy.task('stubGetPrisonerPermissionDetails')
    cy.task('stubGetPrisonerDetails', {
      prisonerNumber: 'G6415GD',
      response: testData.prisonerResultSummary({
        offenderNo: 'G6415GD',
        firstName: 'JOHN',
        lastName: 'SMITH',
      }),
    })
    cy.task('stubGetPrisonNames', [
      { prisonId: 'MDI', prisonName: 'Moorland (HMP & YOI)' },
      { prisonId: 'LEI', prisonName: 'Leeds (HMP)' },
    ])
    cy.task('stubGetPeriodsInCustody', {
      prisonerNumber: 'G6415GD',
      periods: [testData.periodInCustody(['MDI', '2030-11-01T10:00:00'], ['LEI', '2030-11-19T15:35:17'])],
    })
    cy.signIn()
  })

  it('should contain the link to the report and go the reviewer page', () => {
    cy.task('stubGetPrisonerAdjudicationHistory', {
      number: 0,
      allContent: [
        testData.reportedAdjudication({
          canActionFromHistory: true,
          chargeNumber: '1',
          prisonerNumber: 'G6415GD',
          dateTimeOfIncident: '2023-11-15T11:30:00',
          dateTimeOfDiscovery: '2323-11-15T11:30:00',
          originatingAgencyId: 'LEI',
          otherData: {
            overrideAgencyId: 'SKI',
          },
          offenceDetails: {
            offenceCode: 17002,
            offenceRule: {
              paragraphNumber: '18',
              paragraphDescription:
                'Destroys or damages any part of a young offender institution or any other property other than his own',
            },
          },
        }),
      ],
    })
    cy.visit(adjudicationUrls.adjudicationHistory.urls.start('G6415GD'))
    const adjudicationHistoryPage: AdjudicationHistoryPage = Page.verifyOnPage(AdjudicationHistoryPage)
    adjudicationHistoryPage.cardLinks().eq(0).find('a').click()
    cy.location().should(loc => {
      expect(loc.pathname).to.eq(adjudicationUrls.prisonerReport.urls.review(1))
    })
  })
})
