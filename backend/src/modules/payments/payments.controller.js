import * as paymentsService from './payments.service.js'

export async function list(req, res, next) {
  try {
    const result = await paymentsService.listPayments(req.db, req.auth, req.query)
    res.status(200).json(result)
  } catch (err) {
    next(err)
  }
}

export async function getById(req, res, next) {
  try {
    const data = await paymentsService.getPaymentById(req.db, req.auth, req.params.id)
    res.status(200).json({ success: true, data })
  } catch (err) {
    next(err)
  }
}

export async function initiate(req, res, next) {
  try {
    const data = await paymentsService.initiatePayment(req.db, req.auth, req.body)
    res.status(201).json({ success: true, data })
  } catch (err) {
    next(err)
  }
}

