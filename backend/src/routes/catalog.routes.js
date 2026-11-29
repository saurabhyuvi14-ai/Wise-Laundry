import { Router } from 'express'
import * as catalogController from '../controllers/catalog.controller.js'

const router = Router()

router.get('/', catalogController.listServices)
router.get('/items', catalogController.listItems)
router.post('/area-check', catalogController.checkArea)

export default router

