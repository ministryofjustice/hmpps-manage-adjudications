import config from '../config'
import RestClient from './restClient'

import { LocationsApiLocation, ResidentialFirstLevelLocation } from './PrisonLocationResult'

export default class LocationsInsidePrisonApiClient {
  restClient: RestClient

  constructor(token: string) {
    this.restClient = new RestClient('Locations inside prison API', config.apis.locationsInsidePrison, token)
  }

  async getLocation(id: string): Promise<LocationsApiLocation> {
    return this.restClient.get({
      path: `/locations/${id}?formatLocalName=true`,
    })
  }

  async getLocations(prisonId: string): Promise<LocationsApiLocation[]> {
    return this.getLocationsByServiceType(prisonId, 'LOCATION_OF_INCIDENT')
  }

  /** The prison's active wings, without reception, cell swap and other virtual locations */
  async getResidentialFirstLevel(prisonId: string): Promise<ResidentialFirstLevelLocation[]> {
    return this.restClient.get({
      path: `/locations/prison/${encodeURIComponent(prisonId)}/residential-first-level`,
    })
  }

  async getAdjudicationLocations(prisonId: string): Promise<LocationsApiLocation[]> {
    return this.getLocationsByServiceType(prisonId, 'HEARING_LOCATION')
  }

  private getLocationsByServiceType(prisonId: string, serviceType: string): Promise<LocationsApiLocation[]> {
    return this.restClient.get({
      path: `/locations/non-residential/prison/${prisonId}/service/${serviceType}?formatLocalName=true&sortByLocalName=true`,
    })
  }
}
