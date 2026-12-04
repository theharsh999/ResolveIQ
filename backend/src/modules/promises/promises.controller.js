import * as promisesService from './promises.service.js'

export async function createForCase(req, res, next) {
  try {
    const data = await promisesService.createPromiseForCase(req.db, req.auth, req.params.id, req.body)
    res.status(201).json({ success: true, data })
  } catch (err) {
    next(err)
  }
}

export async function listForCase(req, res, next) {
  try {
    const data = await promisesService.listPromisesForCase(req.db, req.auth, req.params.id)
    res.status(200).json({ success: true, data })
  } catch (err) {
    next(err)
  }
}

export async function update(req, res, next) {
  try {
    const data = await promisesService.updatePromiseStatus(req.db, req.auth, req.params.id, req.body)
    res.status(200).json({ success: true, data })
  } catch (err) {
    next(err)
  }
}

