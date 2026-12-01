import * as svc from '../services/admin.service.js'
import { inviteTeamSchema, updateMemberSchema, moveOrderSchema, laundrySchema, addBagsSchema, itemSchema, settingsSchema, validate } from '../utils/validation.js'

const handle = (fn) => async (req, res, next) => {
  try {
    res.json({ data: await fn(req) })
  } catch (err) {
    next(err)
  }
}
const page = (req) => Math.max(1, Math.min(1000, Number(req.query.page) || 1))

export const overview = handle(() => svc.getOverview())
export const orders = handle((req) => svc.listOrders({ laundryId: req.query.laundryId, stage: req.query.stage, day: req.query.day, q: req.query.q, page: page(req) }))
export const order = handle((req) => svc.getOrder(req.params.ref))
export const moveOrder = handle((req) => svc.moveOrder(req.user, req.params.ref, validate(moveOrderSchema, req.body)))
export const alerts = handle(() => svc.getAlerts())
export const resolve = handle((req) => svc.resolveMismatch(req.user, req.params.ref))
export const laundries = handle(() => svc.listLaundries())
export const addLaundry = handle((req) => svc.saveLaundry(req.user, null, validate(laundrySchema, req.body)))
export const updateLaundry = handle((req) => svc.saveLaundry(req.user, req.params.id, validate(laundrySchema, req.body)))
export const team = handle(() => svc.listTeam())
export const invite = handle((req) => svc.invite(req.user, validate(inviteTeamSchema, req.body)))
export const cancelInvite = handle((req) => svc.cancelTeamInvite(req.user, req.params.id))
export const updateMember = handle((req) => svc.updateMember(req.user, req.params.id, validate(updateMemberSchema, req.body)))
export const removeMember = handle((req) => svc.removeMember(req.user, req.params.id))
export const bags = handle((req) => svc.listBags({ status: req.query.status, q: req.query.q }))
export const addBags = handle((req) => svc.addBags(req.user, validate(addBagsSchema, req.body)))
export const lostBag = handle((req) => svc.markBagLost(req.user, req.params.code))
export const items = handle(() => svc.listItems())
export const addItem = handle((req) => svc.saveItem(req.user, null, validate(itemSchema, req.body)))
export const updateItem = handle((req) => svc.saveItem(req.user, req.params.id, validate(itemSchema, req.body)))
export const payments = handle((req) => svc.listPayments({ status: req.query.status }))
export const settings = handle(() => svc.readSettings())
export const saveSettings = handle((req) => svc.saveSettings(req.user, validate(settingsSchema, req.body)))
export const activity = handle((req) => svc.listActivity({ page: page(req), laundryId: req.query.laundryId }))
