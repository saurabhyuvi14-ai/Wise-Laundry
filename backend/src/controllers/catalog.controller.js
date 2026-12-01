import { getSettings } from '../services/settings.service.js'
import { reverseGeocodeSchema, validate } from '../utils/validation.js'
import { checkServiceArea } from '../services/location.service.js'
import * as catalogService from '../services/catalog.service.js'

export async function listServices(_req, res, next) {
  try {
    const services = await catalogService.listServices()
    return res.json({ data: services })
  } catch (err) {
    next(err)
  }
}


export async function listItems(_req, res, next) {
  try {
    return res.json({ data: await catalogService.listItems() })
  } catch (err) {
    next(err)
  }
}

/**
 * Is this spot inside our service area? Public, so it can run during sign-up.
 * Only a yes/no goes back: never the distance, which would give away where our centre is.
 */
export async function checkArea(req, res, next) {
  try {
    const { lat, lng } = validate(reverseGeocodeSchema, req.body)
    await getSettings()
    const result = checkServiceArea({ coordinates: { lat, lng } })
    return res.json({ data: { serviceable: result.supported, message: result.message } })
  } catch (err) {
    next(err)
  }
}
