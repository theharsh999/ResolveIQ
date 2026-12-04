import * as interactionsService from './interactions.service.js'

export async function createForCase(req, res, next) {
  try {
    const data = await interactionsService.createInteraction(
      req.db,
      req.auth,
      req.params.id,
      req.body,
    )
    res.status(201).json({ success: true, data })
  } catch (err) {
    next(err)
  }
}

export async function list(req, res, next) {
  try {
    const result = await interactionsService.listInteractions(req.db, req.auth, req.query)
    res.status(200).json(result)
  } catch (err) {
    next(err)
  }
}

