import moment from 'moment'
import { FormError } from '../../../../@types/template'
import { exampleFutureDate, parseDatePickerDate } from '../../punishmentBatch/duration/durationValidation'

type PunishmentForm = {
  endDate?: string
  lastHearingDate?: string
}

export default function validateForm({ endDate, lastHearingDate }: PunishmentForm): FormError | null {
  const date = parseDatePickerDate(endDate)
  const hearingDateText = lastHearingDate ? moment(lastHearingDate).format('D MMMM YYYY') : ''

  if (!date) {
    return {
      href: '#endDate',
      text: `Enter when the punishment must be completed by, for example, ${exampleFutureDate('', 30)}`,
    }
  }
  if (lastHearingDate && !date.isAfter(lastHearingDate, 'day')) {
    return {
      href: '#endDate',
      text: `Completion date must be after the last day of the hearing, ${hearingDateText}`,
    }
  }

  return null
}
