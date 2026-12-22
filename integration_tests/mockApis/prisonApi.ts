import { SuperAgentRequest } from 'superagent'
import { stubFor } from './wiremock'

const stubPing = (status = 200): SuperAgentRequest =>
  stubFor({
    request: {
      method: 'GET',
      urlPattern: '/prisonApi/health/ping',
    },
    response: {
      status,
      headers: { 'Content-Type': 'application/json;charset=UTF-8' },
      jsonBody: { status: 'UP' },
    },
  })

const stubGetBatchPrisonerDetails = (response = []): SuperAgentRequest =>
  stubFor({
    request: {
      method: 'POST',
      url: `/prisonApi/api/bookings/offenders?activeOnly=false`,
    },
    response: {
      status: 200,
      headers: { 'Content-Type': 'application/json;charset=UTF-8' },
      jsonBody: response,
    },
  })

const stubGetUsersLocations = (response = []): SuperAgentRequest =>
  stubFor({
    request: {
      method: 'GET',
      url: `/prisonApi/api/users/me/locations`,
    },
    response: {
      status: 200,
      headers: { 'Content-Type': 'application/json;charset=UTF-8' },
      jsonBody: response,
    },
  })

const stubGetMovementByOffender = ({ response = [], status = 200 }): SuperAgentRequest =>
  stubFor({
    request: {
      method: 'POST',
      url: `/prisonApi/api/movements/offenders?movementType=ADM&latestOnly=false&allBookings=false`,
    },
    response: {
      status,
      headers: { 'Content-Type': 'application/json;charset=UTF-8' },
      jsonBody: response,
    },
  })

export default {
  stubPing,
  stubGetBatchPrisonerDetails,
  stubGetUsersLocations,
  stubGetMovementByOffender,
}
