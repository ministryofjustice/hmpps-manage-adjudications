import moment from 'moment'
import { FormError } from '../../../../@types/template'
import { exampleFutureDate, parseDatePickerDate } from '../../punishmentBatch/duration/durationValidation'

type PunishmentForm = {
  endDate?: string
  firstCompletionDate?: string
}

export default function validateForm({ endDate, firstCompletionDate }: PunishmentForm): FormError | null {
  const date = parseDatePickerDate(endDate)
  const hearingDateText = firstCompletionDate ? moment(firstCompletionDate).format('D MMMM YYYY') : ''

  if (!date) {
    return {
      href: '#endDate',
      text: `Enter when the punishment must be completed by, for example, ${exampleFutureDate('', 30)}`,
    }
  }
  if (firstCompletionDate && date.isBefore(firstCompletionDate, 'day')) {
    return {
      href: '#endDate',
      text: `Select an available date from the calendar`,
    }
  }

  return null
}
