import moment from 'moment'
import { exampleFutureDate } from '../../punishmentBatch/duration/durationValidation'
import validateForm from './paybackPunishmentCompletionDateValidation'

describe('Completion Date Validations', () => {
  const firstCompletionDate = '2026-10-01'
  it.each([
    {
      scenario: 'Valid date',
      endDate: moment(firstCompletionDate).format('DD/MM/YYYY'),
      message: null,
    },
    {
      scenario: 'Missing date',
      endDate: null,
      message: `Enter when the punishment must be completed by, for example, ${exampleFutureDate('', 30)}`,
    },
    {
      scenario: 'Past date',
      endDate: moment(firstCompletionDate).subtract(1, 'days').format('DD/MM/YYYY'),
      message: `Select an available date from the calendar`,
    },
  ])('$scenario response', ({ endDate, message }) => {
    expect(validateForm({ endDate, firstCompletionDate })).toEqual(message ? { href: '#endDate', text: message } : null)
  })
})
