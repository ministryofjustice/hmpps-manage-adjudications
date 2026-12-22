import { endpointHealthComponent, monitoringMiddleware } from '@ministryofjustice/hmpps-monitoring'
import setUpHealthChecks from './setUpHealthChecks'
import config from '../config'
import type { ApplicationInfo } from '../applicationInfo'

jest.mock('@ministryofjustice/hmpps-monitoring', () => ({
  endpointHealthComponent: jest.fn((_logger, name) => ({ name })),
  monitoringMiddleware: jest.fn(() => ({ health: jest.fn(), info: jest.fn(), ping: jest.fn() })),
}))

const applicationInfo = {} as ApplicationInfo

describe('setUpHealthChecks', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    setUpHealthChecks(applicationInfo)
  })

  const checkedApis = () => (endpointHealthComponent as jest.Mock).mock.calls.map(([, name]) => name)

  it('does not check Curious, which is optional', () => {
    expect(checkedApis()).not.toContain('curious')
  })

  it('does not check the Person Location API, which is optional', () => {
    expect(checkedApis()).not.toContain('personLocation')
  })

  it('does not check the Permissions API while the high-profile prisoner check is off', () => {
    expect(config.features.highProfilePrisonersEnabled).toBe(false)
    expect(checkedApis()).not.toContain('permissions')
  })

  it('checks every other configured API', () => {
    const expected = Object.keys(config.apis).filter(
      name => !['curious', 'personLocation', 'permissions'].includes(name),
    )
    expect(checkedApis()).toEqual(expected)
    expect(monitoringMiddleware).toHaveBeenCalledWith(
      expect.objectContaining({ healthComponents: expected.map(name => ({ name })) }),
    )
  })

  it('checks the Permissions API when the high-profile prisoner check is on', () => {
    process.env.HIGH_PROFILE_PRISONERS_ENABLED = 'true'
    try {
      jest.isolateModules(() => {
        jest.clearAllMocks()
        // eslint-disable-next-line global-require, @typescript-eslint/no-require-imports
        require('./setUpHealthChecks').default(applicationInfo)
      })
      expect(checkedApis()).toContain('permissions')
      expect(checkedApis()).not.toContain('curious')
    } finally {
      delete process.env.HIGH_PROFILE_PRISONERS_ENABLED
    }
  })
})
