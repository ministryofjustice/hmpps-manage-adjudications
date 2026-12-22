import type { SuperAgentRequest } from 'superagent'

import { stubFor } from './wiremock'
import { TimelinePeriod } from '../../server/data/personLocationApi'

const stubGetPeriodsInCustody = ({
  prisonerNumber,
  periods = [],
  status = 200,
}: {
  prisonerNumber: string
  periods?: TimelinePeriod[]
  status?: number
}): SuperAgentRequest =>
  stubFor({
    request: {
      method: 'GET',
      urlPath: `/personLocationApi/integrations/people/${prisonerNumber}/timeline`,
    },
    response: {
      status,
      headers: { 'Content-Type': 'application/json;charset=UTF-8' },
      jsonBody: { periods },
    },
  })

export default {
  stubGetPeriodsInCustody,
}
