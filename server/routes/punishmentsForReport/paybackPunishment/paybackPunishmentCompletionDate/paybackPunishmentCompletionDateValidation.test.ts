import moment from 'moment'
import { exampleFutureDate } from '../../punishmentBatch/duration/durationValidation'
import validateForm from './paybackPunishmentCompletionDateValidation'

describe('Completion Date Validations', () => {
  it.each([
    {
      scenario: 'Valid date',
      endDate: moment().format('DD/MM/YYYY'),
      message: null,
    },
    {
      scenario: 'Missing date',
      endDate: null,
      message: `Enter when the punishment must be completed by, for example, ${exampleFutureDate('', 30)}`,
    },
    {
      scenario: 'Past date',
      endDate: moment().subtract(1, 'day').format('DD/MM/YYYY'),
      message: `Select an available date from the calendar`,
    },
  ])('$scenario response', ({ endDate, message }) => {
    expect(validateForm({ endDate })).toEqual(message ? { href: '#endDate', text: message } : null)
  })
})
