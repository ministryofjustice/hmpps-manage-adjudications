import HmppsAuthClient from '../data/hmppsAuthClient'
import LocationsInsidePrisonApiClient from '../data/locationsInsidePrisonApiClient'
import { Location, AgencyId, Agency, IncidentLocation, LocationsApiLocation } from '../data/PrisonLocationResult'
import { User } from '../data/hmppsManageUsersClient'
import { PrisonRegisterApi } from '../data/prisonRegisterApi'
import { isCentralAdminCaseload } from '../utils/utils'

export default class LocationService {
  constructor(private readonly hmppsAuthClient: HmppsAuthClient) {}

  async getAgency(agencyId: AgencyId, user: User): Promise<Agency> {
    const token = await this.hmppsAuthClient.getSystemClientToken(user.username)
    return new PrisonRegisterApi(token).getAgency(agencyId)
  }

  /** The wings of the user's active caseload, by name. Central Admin is not a prison, so it has none */
  async getLocationsForUser(user: User): Promise<Location[]> {
    const prisonId = user.meta?.caseLoadId ?? user.activeCaseLoadId
    if (!prisonId || isCentralAdminCaseload(prisonId)) return []
    const token = await this.hmppsAuthClient.getSystemClientToken(user.username)
    const wings = await new LocationsInsidePrisonApiClient(token).getResidentialFirstLevel(prisonId)
    return wings
      .map(wing => ({
        locationUuid: wing.locationId,
        locationPrefix: `${prisonId}-${wing.locationCode}`,
        userDescription: wing.localName || wing.locationCode,
        agencyId: prisonId,
      }))
      .sort((a, b) =>
        a.userDescription.localeCompare(b.userDescription, 'en', { ignorePunctuation: true, numeric: true }),
      )
  }

  async getIncidentLocation(dpsLocationId: string, user: User): Promise<LocationsApiLocation> {
    const token = await this.hmppsAuthClient.getSystemClientToken(user.username)
    return new LocationsInsidePrisonApiClient(token).getLocation(dpsLocationId)
  }

  async getIncidentLocations(agencyId: AgencyId, user: User): Promise<IncidentLocation[]> {
    const token = await this.hmppsAuthClient.getSystemClientToken(user.username)
    const locations = await new LocationsInsidePrisonApiClient(token).getLocations(agencyId)
    // mapping the response from locationsApi with that previously received from prisonApi
    const incidentLocations = locations.map(loc => ({
      locationUuid: loc.id,
      userDescription: loc.localName,
      locationPrefix: loc.key,
      agencyId: loc.prisonId,
    }))

    const formattedIncidentLocations = assignIntLocCodeAsUserDesc(incidentLocations)

    const prisonersCell = formattedIncidentLocations.find(
      location => location.userDescription.toUpperCase() === "PRISONER'S CELL",
    )
    const otherCell = formattedIncidentLocations.find(
      location => location.userDescription.toUpperCase() === 'OTHER CELL',
    )

    const remainingLocations = formattedIncidentLocations
      .filter(
        location =>
          location.userDescription.toUpperCase() !== 'OTHER CELL' &&
          location.userDescription.toUpperCase() !== "PRISONER'S CELL",
      )
      .sort((a, b) => a.userDescription.localeCompare(b.userDescription, 'en', { ignorePunctuation: true }))

    return [...(prisonersCell ? [prisonersCell] : []), ...(otherCell ? [otherCell] : []), ...remainingLocations]
  }

  async getHearingLocations(agencyId: AgencyId, user: User): Promise<IncidentLocation[]> {
    const token = await this.hmppsAuthClient.getSystemClientToken(user.username)
    const locations = await new LocationsInsidePrisonApiClient(token).getAdjudicationLocations(agencyId)

    const hearingLocations = locations.map(loc => {
      return {
        locationUuid: loc.id,
        userDescription: loc.localName,
        locationPrefix: loc.key,
        agencyId: loc.prisonId,
      }
    })
    const formattedHearingLocations = assignIntLocCodeAsUserDesc(hearingLocations)

    return formattedHearingLocations.sort((a, b) =>
      a.userDescription.localeCompare(b.userDescription, 'en', { ignorePunctuation: true }),
    )
  }
}

const assignIntLocCodeAsUserDesc = (locations: IncidentLocation[]) => {
  return locations.map(location => ({
    ...location,
    userDescription: location.userDescription ? location.userDescription : location.locationPrefix,
  }))
}
