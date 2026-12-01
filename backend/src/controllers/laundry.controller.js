import * as svc from '../services/laundryPortal.service.js'
import { inviteRiderSchema, assignRunSchema, intakeScanSchema, intakeSchema, moveStageSchema, validate } from '../utils/validation.js'

// Every handler works inside the caller's laundry (admins pick one with ?laundryId=).
const handle = (fn) => async (req, res, next) => {
  try {
    const laundry = await svc.laundryScope(req.user, req.query.laundryId)
    res.json({ data: await fn(req, laundry) })
  } catch (err) {
    next(err)
  }
}

export const today = handle((req, l) => svc.getToday(l))
export const riders = handle((req, l) => svc.listRiders(l))
export const inviteRider = handle((req, l) => svc.inviteRider(req.user, l, validate(inviteRiderSchema, req.body)))
export const cancelInvite = handle((req, l) => svc.cancelRiderInvite(req.user, l, req.params.id))
export const removeRider = handle((req, l) => svc.removeRider(req.user, l, req.params.id))
export const pickups = handle((req, l) => svc.getPickups(l))
export const assign = handle((req, l) => svc.assignRun(req.user, l, validate(assignRunSchema, req.body)))
export const intakeScan = handle((req, l) => svc.scanIntake(l, validate(intakeScanSchema, req.body)))
export const intake = handle((req, l) => svc.confirmIntake(req.user, l, req.params.ref, validate(intakeSchema, req.body)))
export const process = handle((req, l) => svc.getProcess(l))
export const move = handle((req, l) => svc.moveStage(req.user, l, req.params.ref, validate(moveStageSchema, req.body)))
export const dispatch = handle((req, l) => svc.getDispatch(l))
export const history = handle((req, l) => svc.getHistory(l))
