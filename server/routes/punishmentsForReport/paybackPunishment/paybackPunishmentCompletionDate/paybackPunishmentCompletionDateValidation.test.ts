import moment from 'moment'
import { exampleFutureDate } from '../../punishmentBatch/duration/durationValidation'
import validateForm from './paybackPunishmentCompletionDateValidation'

describe('Completion Date Validations', () => {
  const lastHearingDate = '01/10/2026'
  const firstCompletionDate = moment(lastHearingDate).add(1, 'days')
  const hearingDateText = moment(lastHearingDate).format('D MMMM YYYY')
  it.each([
    {
      scenario: 'Valid date',
      endDate: firstCompletionDate.format('DD/MM/YYYY'),
      message: null,
    },
    {
      scenario: 'Missing date',
      endDate: null,
      message: `Enter when the punishment must be completed by, for example, ${exampleFutureDate('', 30)}`,
    },
    {
      scenario: 'Before last day of hearing',
      endDate: moment(lastHearingDate).format('DD/MM/YYYY'),
      message: `Completion date must be after the last day of the hearing, ${hearingDateText}`,
    },
  ])('$scenario response', ({ endDate, message }) => {
    expect(validateForm({ endDate, lastHearingDate })).toEqual(message ? { href: '#endDate', text: message } : null)
  })
})
