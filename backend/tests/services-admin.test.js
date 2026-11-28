import { test, describe, before, after, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import app from '../src/app.js'
import { setupTestDb, teardownTestDb, clearTestDb } from './helpers/testDb.js'
import { Service } from '../src/models/Service.js'
import { DEFAULT_SERVICES } from '../src/utils/seed.js'
import { User } from '../src/models/User.js'

async function resetCatalogue() {
  await Service.deleteMany({})
  await Service.insertMany(DEFAULT_SERVICES)
}

describe('Admin services', () => {
  let server, baseUrl
  before(async () => { await setupTestDb(); server = app.listen(0); baseUrl = `http://127.0.0.1:${server.address().port}/api/v1` })
  after(async () => { await resetCatalogue(); server.close(); await teardownTestDb() }) // leave the shared catalogue as it was
  beforeEach(async () => { await clearTestDb(); await resetCatalogue() })

  const headers = (cookie) => ({ 'Content-Type': 'application/json', cookie, 'x-test-bypass-csrf': '1' })
  const get = (cookie, path) => fetch(`${baseUrl}${path}`, { headers: headers(cookie) })
  const post = (cookie, path, body) => fetch(`${baseUrl}${path}`, { method: 'POST', headers: headers(cookie), body: JSON.stringify(body ?? {}) })
  const patch = (cookie, path, body) => fetch(`${baseUrl}${path}`, { method: 'PATCH', headers: headers(cookie), body: JSON.stringify(body ?? {}) })

  async function signup(email, role) {
    const reg = await fetch(`${baseUrl}/auth/register`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'x-test-bypass-csrf': '1' },
      body: JSON.stringify({ fullName: 'Svc Tester', email, phone: '9876543210', password: 'Password123!' }),
    })
    const cookie = reg.headers.getSetCookie().find((c) => c.startsWith('wise_session=')).split(';')[0]
    if (role) await User.updateOne({ email }, { $set: { role } })
    return cookie
  }
  const pub = async () => (await (await fetch(`${baseUrl}/services`)).json()).data

  test('admin lists the whole catalogue', async () => {
    const admin = await signup('admin@example.com', 'ADMIN')
    const list = (await (await get(admin, '/staff/services')).json()).data
    assert.equal(list.length, 3)
  })

  test('editing a price shows up for customers', async () => {
    const admin = await signup('admin@example.com', 'ADMIN')
    const res = await patch(admin, '/staff/services/service_wash_fold', { unitPricePaise: 7000 })
    assert.equal(res.status, 200)
    const wf = (await pub()).find((s) => s.id === 'service_wash_fold')
    assert.equal(wf.unitPricePaise, 7000)
  })

  test('hiding a service removes it for customers but admin still sees it', async () => {
    const admin = await signup('admin@example.com', 'ADMIN')
    await patch(admin, '/staff/services/service_iron_only', { active: false })
    assert.equal((await pub()).some((s) => s.id === 'service_iron_only'), false)
    const adminList = (await (await get(admin, '/staff/services')).json()).data
    const iron = adminList.find((s) => s.id === 'service_iron_only')
    assert.equal(iron.active, false)
  })

  test('admin adds a new service; it reaches the customer catalogue', async () => {
    const admin = await signup('admin@example.com', 'ADMIN')
    const res = await post(admin, '/staff/services', { name: 'Dry Clean', description: 'Professional dry cleaning for delicate clothes.', pricingUnit: 'PIECE', unitPricePaise: 15000, turnaroundHours: 72 })
    const created = (await res.json()).data
    assert.equal(res.status, 200)
    assert.equal(created.id, 'service_dry_clean')
    assert.equal(created.code, 'DRY_CLEAN')
    assert.equal((await pub()).some((s) => s.id === 'service_dry_clean'), true)
  })

  test('a duplicate name is rejected', async () => {
    const admin = await signup('admin@example.com', 'ADMIN')
    const body = { name: 'Wash & Fold', description: 'Duplicate of the default.', pricingUnit: 'KG', unitPricePaise: 5000, turnaroundHours: 48 }
    assert.equal((await post(admin, '/staff/services', body)).status, 400)
  })

  test('a price below ₹1 is rejected', async () => {
    const admin = await signup('admin@example.com', 'ADMIN')
    assert.equal((await patch(admin, '/staff/services/service_wash_fold', { unitPricePaise: 0 })).status, 400)
  })

  test('only admins can manage services', async () => {
    const staff = await signup('staff@example.com', 'STAFF')
    const customer = await signup('asha@example.com')
    assert.equal((await get(staff, '/staff/services')).status, 403)
    assert.equal((await patch(staff, '/staff/services/service_wash_fold', { unitPricePaise: 7000 })).status, 403)
    assert.equal((await get(customer, '/staff/services')).status, 403)
  })
})
