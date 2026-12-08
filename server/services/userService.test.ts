import UserService from './userService'
import HmppsAuthClient from '../data/hmppsAuthClient'
import HmppsManageUsersClient, {
  CaseLoad,
  GetCaseLoadsResponse,
  PrisonCaseLoad,
  User,
} from '../data/hmppsManageUsersClient'

jest.mock('../data/hmppsAuthClient')
jest.mock('../data/hmppsManageUsersClient')

const token = 'some token'

describe('User service', () => {
  let hmppsAuthClient: jest.Mocked<HmppsAuthClient>
  let hmppsManageUsersClient: jest.Mocked<HmppsManageUsersClient>
  let userService: UserService

  describe('getUser', () => {
    beforeEach(() => {
      hmppsAuthClient = new HmppsAuthClient(null) as jest.Mocked<HmppsAuthClient>
      hmppsManageUsersClient = new HmppsManageUsersClient() as jest.Mocked<HmppsManageUsersClient>
      userService = new UserService(hmppsAuthClient, hmppsManageUsersClient)
    })
    it('Retrieves and formats user name', async () => {
      hmppsManageUsersClient.getUser.mockResolvedValue({ name: 'john smith', activeCaseLoadId: 'MDI' } as User)
      const caseLoads = [
        {
          id: 'MDI',
          name: 'Moorland',
          function: 'GENERAL',
        },
        {
          id: 'LEI',
          name: 'Leeds',
          function: 'GENERAL',
        },
      ] as CaseLoad[]
      const prisonCaseLoads: PrisonCaseLoad[] = caseLoads.map((caseload: CaseLoad) => ({
        caseLoadId: caseload.id,
        description: caseload.name,
        type: 'INST',
        caseloadFunction: caseload.function,
        currentlyActive: caseload.id === 'MDI',
      }))
      const response: GetCaseLoadsResponse = {
        username: 'TEST_USER',
        active: true,
        accountType: 'GENERAL',
        activeCaseload: caseLoads[0],
        caseloads: caseLoads,
      }
      hmppsManageUsersClient.getUserCaseLoads.mockResolvedValue(response)

      const result = await userService.getUser(token)

      expect(result).toEqual({
        activeCaseLoadId: 'MDI',
        activeCaseLoad: prisonCaseLoads[0],
        allCaseLoads: prisonCaseLoads,
        displayName: 'John Smith',
        name: 'john smith',
      })
    })
    it('Propagates error', async () => {
      hmppsManageUsersClient.getUser.mockRejectedValue(new Error('some error'))

      await expect(userService.getUser(token)).rejects.toEqual(new Error('some error'))
    })
  })
})
