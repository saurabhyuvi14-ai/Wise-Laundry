import { z } from 'zod'
import { ApiError } from './errors.js'

const phoneRegex = /^[6-9]\d{9}$/
const postalCodeRegex = /^\d{6}$/

// Block the handful of passwords attackers guess first, so an 8-char minimum can't be "password".
const COMMON_PASSWORDS = new Set([
  'password', 'password1', 'password123', 'passw0rd', '12345678', '123456789', '1234567890',
  'qwertyuiop', 'qwerty123', 'abcd1234', 'abc12345', '11111111', '00000000', 'iloveyou',
  'admin123', 'welcome1', 'letmein1', 'changeme', 'football', 'baseball', 'trustno1',
  'sunshine', 'princess', 'whatever', 'starwars', 'mypassword', 'wiselaundry',
])
const isStrongPassword = (p) => {
  const v = String(p).toLowerCase()
  if (COMMON_PASSWORDS.has(v)) return false              // a known-common password
  if (/^(.)\1+$/.test(p)) return false                   // all one repeated character
  if (/^(?:0?123456789?0?|9876543210?)$/.test(p)) return false // a simple digit sequence
  return true
}
const PASSWORD_MSG = 'That password is too common — pick a less guessable one.'

export const registerSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Name must be at least 2 characters').max(100).optional(),
    name: z.string().trim().min(2, 'Name must be at least 2 characters').max(100).optional(),
    email: z.string().trim().email('Enter a valid email address').toLowerCase(),
    phone: z.string().trim().regex(phoneRegex, 'Enter a valid 10-digit mobile number'),
    password: z.string().min(8, 'Password must be at least 8 characters').max(128).refine(isStrongPassword, PASSWORD_MSG),
    // The emailed sign-up code (required outside tests).
    code: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit code.').optional(),
    role: z.undefined({ invalid_type_error: 'Role assignment is not allowed at registration' }),
  })
  .transform((data) => ({
    ...data,
    fullName: data.fullName || data.name || '',
  }))
  .refine((data) => Boolean(data.fullName), {
    message: 'Enter your full name.',
    path: ['fullName'],
  })

export const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address').toLowerCase(),
  password: z.string().min(1, 'Password is required'),
})

export const googleSignInSchema = z.object({
  credential: z.string().trim().min(20, 'Google sign-in failed. Please try again.'),
  phone: z.string().trim().regex(phoneRegex, 'Enter a valid 10-digit mobile number').optional(),
})

export const updateMeSchema = z.object({
  fullName: z.string().trim().min(2, 'Name must be at least 2 characters').max(100).optional(),
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(100).optional(),
  phone: z.string().trim().regex(phoneRegex, 'Enter a valid 10-digit mobile number').optional(),
  role: z.undefined({ invalid_type_error: 'Role cannot be changed' }),
}).transform((data) => ({
  ...data,
  fullName: data.fullName || data.name,
}))

const coordinatesSchema = z
  .object({
    lat: z.number().min(-90).max(90),
    lng: z.number().min(-180).max(180),
  })
  .nullable()
  .optional()

export const reverseGeocodeSchema = z.object({
  lat: z.coerce.number().min(-90, 'Invalid latitude').max(90, 'Invalid latitude'),
  lng: z.coerce.number().min(-180, 'Invalid longitude').max(180, 'Invalid longitude'),
})

export const geocodeAddressSchema = z.object({
  addressLine2: z.string().trim().max(200).optional().default(''),
  city: z.string().trim().min(2, 'City is required').max(100),
  state: z.string().trim().max(100).optional().default(''),
  postalCode: z.string().trim().max(12).optional().default(''),
})

export const addressSchema = z.object({
  label: z.enum(['HOME', 'WORK', 'OTHER']).default('HOME'),
  recipientName: z.string().trim().min(2, 'Contact name is required').max(100),
  phone: z.string().trim().regex(phoneRegex, 'Enter a valid 10-digit mobile number'),
  addressLine1: z.string().trim().min(3, 'Address line 1 is required').max(200),
  addressLine2: z.string().trim().min(2, 'Street/area is required').max(200),
  landmark: z.string().trim().max(150).optional().default(''),
  city: z.string().trim().min(2, 'City is required').max(100).default('Bengaluru'),
  state: z.string().trim().max(100).optional().default(''),
  postalCode: z.string().trim().regex(postalCodeRegex, 'Pincode must be 6 digits').optional(),
  pincode: z.string().trim().regex(postalCodeRegex, 'Pincode must be 6 digits').optional(),
  coordinates: coordinatesSchema,
  locationAccuracyMeters: z.number().nonnegative().nullable().optional(),
  locationSource: z.enum(['GEOLOCATION', 'GEOCODED', 'MANUAL']).optional().default('MANUAL'),
  instructions: z.string().trim().max(300).optional().default(''),
  isDefault: z.boolean().optional().default(false),
}).transform((data) => ({
  ...data,
  postalCode: data.postalCode || data.pincode || '',
})).refine((data) => Boolean(data.postalCode), {
  message: 'Pincode must be 6 digits',
  path: ['postalCode'],
})

export const updateAddressSchema = z.object({
  label: z.enum(['HOME', 'WORK', 'OTHER']).optional(),
  recipientName: z.string().trim().min(2, 'Contact name is required').max(100).optional(),
  phone: z.string().trim().regex(phoneRegex, 'Enter a valid 10-digit mobile number').optional(),
  addressLine1: z.string().trim().min(3, 'Address line 1 is required').max(200).optional(),
  addressLine2: z.string().trim().min(2, 'Street/area is required').max(200).optional(),
  landmark: z.string().trim().max(150).optional(),
  city: z.string().trim().min(2, 'City is required').max(100).optional(),
  state: z.string().trim().max(100).optional(),
  postalCode: z.string().trim().regex(postalCodeRegex, 'Pincode must be 6 digits').optional(),
  pincode: z.string().trim().regex(postalCodeRegex, 'Pincode must be 6 digits').optional(),
  coordinates: coordinatesSchema,
  locationAccuracyMeters: z.number().nonnegative().nullable().optional(),
  locationSource: z.enum(['GEOLOCATION', 'GEOCODED', 'MANUAL']).optional(),
  instructions: z.string().trim().max(300).optional(),
  isDefault: z.boolean().optional(),
}).transform((data) => ({
  ...data,
  postalCode: data.postalCode || data.pincode,
}))

export const createOrderSchema = z.object({
  items: z
    .array(
      z.object({
        serviceId: z.string().min(1, 'Choose a service.'),
        quantity: z.number().nullable().optional(),
      }),
    )
    .min(1, 'Choose a service.'),
  addressId: z.string().min(1, 'Choose a pickup address.'),
  pickupScheduledAt: z.string().refine((val) => {
    const d = new Date(val)
    return !isNaN(d.getTime()) && d > new Date()
  }, 'Pick a future time.'),
  pickupSlotHours: z.number().min(1).max(6).default(2),
  instructions: z.string().trim().max(500).optional().default(''),
  express: z.boolean().optional().default(false),
  // Clothes the customer says are in the bag, for the estimate and the rider's count.
  bookedItems: z
    .array(z.object({ itemId: z.string().min(1).max(40), count: z.number().int().min(1).max(200) }))
    .max(30)
    .optional()
    .default([]),
  // What the customer scanned off their bag (repeat customers only).
  bagCode: z.string().trim().max(200).optional().default(''),
})

export const checkBagSchema = z.object({
  code: z.string().trim().min(1, 'Scan your bag.').max(200),
})

export const cancelOrderSchema = z.object({
  reason: z.enum(['CHANGE_OF_PLANS', 'NOT_AVAILABLE_AT_PICKUP', 'BOOKED_BY_MISTAKE', 'WANT_DIFFERENT_SERVICE', 'OTHER'], {
    errorMap: () => ({ message: 'Choose a reason.' }),
  }),
  note: z.string().trim().max(300).optional().default(''),
})

export const rescheduleOrderSchema = z.object({
  pickupScheduledAt: z.string().refine((val) => !isNaN(new Date(val).getTime()), 'Pick a valid time.'),
  pickupSlotHours: z.number().min(1).max(6).optional(),
})

export const saveBillSchema = z.object({
  quantity: z.coerce.number({ invalid_type_error: 'Enter a number.' }),
  note: z.string().trim().max(200).optional().default(''),
})

export const listOrdersQuerySchema = z.object({
  status: z.enum(['all', 'active', 'past']).default('all'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(10),
})

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Enter a valid email address').toLowerCase(),
})

export const resetPasswordSchema = z.object({
  token: z.string().min(1, 'Reset token is required'),
  newPassword: z.string().min(8, 'Password must be at least 8 characters').max(128).refine(isStrongPassword, PASSWORD_MSG),
})

export const requestEmailCodeSchema = z.object({
  email: z.string().trim().email('Enter a valid email address').toLowerCase(),
  // 'signup' refuses an email that already has an account.
  purpose: z.enum(['login', 'signup']).default('login'),
})

export const checkSignupCodeSchema = z.object({
  email: z.string().trim().email('Enter a valid email address').toLowerCase(),
  code: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit code.'),
})

export const verifyEmailCodeSchema = z.object({
  email: z.string().trim().email('Enter a valid email address').toLowerCase(),
  code: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit code.'),
  // Sent only when a brand-new email needs an account.
  fullName: z.string().trim().min(2, 'Enter your name.').max(100).optional(),
  phone: z.string().trim().regex(phoneRegex, 'Enter a valid 10-digit mobile number').optional(),
})

// Admin: add / edit a service. Prices are in paise (₹1 = 100).
export const createServiceSchema = z.object({
  name: z.string().trim().min(2, 'Enter a service name').max(60),
  description: z.string().trim().min(5, 'Enter a short description').max(200),
  pricingUnit: z.enum(['KG', 'PIECE']),
  unitPricePaise: z.coerce.number().int('Price must be a whole number of paise').min(100, 'Price must be at least ₹1').max(10_000_000),
  turnaroundHours: z.coerce.number().int().min(1).max(336),
})

export const updateServiceSchema = z.object({
  name: z.string().trim().min(2, 'Enter a service name').max(60).optional(),
  description: z.string().trim().min(5, 'Enter a short description').max(200).optional(),
  unitPricePaise: z.coerce.number().int().min(100, 'Price must be at least ₹1').max(10_000_000).optional(),
  turnaroundHours: z.coerce.number().int().min(1).max(336).optional(),
  active: z.boolean().optional(),
}).refine((d) => Object.keys(d).length > 0, { message: 'Nothing to change.' })

/**
 * Validates data against a Zod schema and throws a structured ApiError on failure.
 */
export function validate(schema, data) {
  const result = schema.safeParse(data)
  if (!result.success) {
    const fields = {}
    for (const issue of result.error.issues) {
      const path = issue.path.join('.') || 'root'
      if (!fields[path]) {
        fields[path] = issue.message
      }
    }
    const firstMsg = Object.values(fields)[0] || 'Validation failed.'
    throw ApiError.badRequest(firstMsg, fields)
  }
  return result.data
}


export const FEEDBACK_TAGS = ['CLEAN_FRESH', 'NEATLY_FOLDED', 'ON_TIME', 'POLITE_RIDER', 'GOOD_VALUE', 'STAINS_LEFT', 'ITEM_MISSING', 'DAMAGED', 'LATE', 'WRONG_ITEMS']
export const ISSUE_TYPES = ['ITEM_MISSING', 'DAMAGED', 'STAINS_LEFT', 'WRONG_ITEMS', 'LATE_DELIVERY', 'BILLING', 'OTHER']

export const feedbackSchema = z
  .object({
    rating: z.number({ invalid_type_error: 'Pick a star rating.', required_error: 'Pick a star rating.' }).int().min(1, 'Pick a star rating.').max(5),
    tags: z.array(z.enum(FEEDBACK_TAGS)).max(FEEDBACK_TAGS.length).optional().default([]),
    comment: z.string().trim().max(500).optional().default(''),
    issue: z
      .object({
        type: z.enum(ISSUE_TYPES, { errorMap: () => ({ message: 'Choose what went wrong.' }) }),
        note: z.string().trim().max(500).optional().default(''),
      })
      .nullable()
      .optional()
      .default(null),
  })
  .refine((d) => !d.issue || d.issue.type !== 'OTHER' || d.issue.note.length > 0, { message: 'Tell us what went wrong.', path: ['issue', 'note'] })

export const expressSwitchSchema = z.object({
  express: z.boolean({ required_error: 'Choose standard or express.', invalid_type_error: 'Choose standard or express.' }),
})

export const advanceStatusSchema = z.object({
  from: z.string({ required_error: 'Missing current status.' }).min(1),
  quantity: z.coerce.number({ invalid_type_error: 'Enter a number.' }).optional(),
  code: z.string().trim().regex(/^\d{4}$/, 'Enter the 4-digit code.').optional(),
})

export const assignRiderSchema = z.object({
  riderId: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Pick a rider.').nullable(),
})

export const setRoleSchema = z.object({
  email: z.string().trim().email('Enter a valid email.'),
  role: z.enum(['CUSTOMER', 'RIDER', 'STAFF', 'ADMIN'], { errorMap: () => ({ message: 'Pick a role.' }) }),
})

export const payNowSchema = z.object({
  upiRef: z.string().trim().max(30).regex(/^[A-Za-z0-9]*$/, 'Letters and numbers only.').optional().default(''),
})

export const setPaymentSchema = z
  .object({
    status: z.enum(['PAID', 'UNPAID'], { errorMap: () => ({ message: 'Pick paid or unpaid.' }) }),
    method: z.enum(['UPI', 'CASH']).optional(),
  })
  .refine((d) => d.status !== 'PAID' || Boolean(d.method), { message: 'How was it paid?', path: ['method'] })

// ---------- Delivery partner (rider) portal ----------

export const riderPickupSchema = z.object({
  bagCode: z.string().trim().min(1, 'Scan the bag.').max(200),
  countedCount: z.number().int().min(0).max(500),
  matched: z.boolean(),
  note: z.string().trim().max(300).optional().default(''),
  photo: z.string().max(900_000, 'Photo too large.'),
})

export const riderStartDeliverySchema = z.object({
  bagCodes: z.array(z.string().trim().max(200)).min(1, 'Scan at least one bag.').max(60),
})

export const riderPaymentSchema = z.object({ method: z.enum(['UPI', 'CASH']) })

export const riderDeliverSchema = z.object({ qr: z.string().trim().min(1, 'Scan the customer’s QR.').max(200) })

// ---------- Laundry and admin portals ----------

const objectId = z.string().regex(/^[0-9a-f]{24}$/i, 'Pick one.')
const ref = z.string().trim().regex(/^WL-\d+$/i, 'Order number like WL-1042.')

export const inviteRiderSchema = z.object({ email: z.string().trim().email('Enter a valid email.').max(200) })
export const inviteTeamSchema = z.object({
  email: z.string().trim().email('Enter a valid email.').max(200),
  role: z.enum(['RIDER', 'STAFF', 'ADMIN']),
  laundryId: objectId.optional().nullable(),
})
export const updateMemberSchema = z.object({ role: z.enum(['RIDER', 'STAFF', 'ADMIN']), laundryId: objectId.optional().nullable() })
export const assignRunSchema = z.object({ riderId: objectId, references: z.array(ref).min(1, 'Pick at least one order.').max(60), stage: z.enum(['PICKUP', 'DELIVERY']).optional().default('PICKUP') })
export const intakeScanSchema = z.object({ code: z.string().trim().min(1).max(200) })
export const intakeSchema = z.object({ quantity: z.number().positive('Enter the weight.').max(200), photo: z.string().max(900_000, 'Photo too large.') })
export const moveStageSchema = z.object({ from: z.enum(['RECEIVED', 'WASHING', 'IRONING']) })
export const moveOrderSchema = z.object({ laundryId: objectId })
export const laundrySchema = z.object({
  name: z.string().trim().min(2, 'Enter a name.').max(60),
  area: z.string().trim().max(80).optional().default(''),
  phone: z.string().trim().max(20).optional().default(''),
  active: z.boolean().optional(),
})
export const addBagsSchema = z.object({ from: z.number().int().min(1).max(999999), to: z.number().int().min(1).max(999999) })
export const itemSchema = z.object({ name: z.string().trim().min(2).max(40), avgWeightGrams: z.number().int().min(20).max(5000), active: z.boolean().optional().default(true) })
export const settingsSchema = z.object({
  blockSize: z.number().int().min(1).max(1000).optional(),
  rotationStartLaundryId: objectId.optional(),
  serviceRadiusKm: z.number().min(0.5).max(50).optional(),
  bookingCutoffMinutes: z.number().int().min(0).max(1440).optional(),
  lostBagFeePaise: z.number().int().min(0).max(1_000_000).optional(),
})
