import * as grievancesService from './grievances.service.js'

export async function create(req, res, next) {
  try {
    const data = await grievancesService.createGrievance(req.db, req.auth, req.body)
    res.status(201).json({ success: true, data })
  } catch (err) {
    next(err)
  }
}

export async function list(req, res, next) {
  try {
    const result = await grievancesService.listGrievances(req.db, req.auth, req.query)
    res.status(200).json(result)
  } catch (err) {
    next(err)
  }
}

export async function getById(req, res, next) {
  try {
    const data = await grievancesService.getGrievanceById(req.db, req.auth, req.params.id)
    res.status(200).json({ success: true, data })
  } catch (err) {
    next(err)
  }
}

export async function update(req, res, next) {
  try {
    const data = await grievancesService.updateGrievance(req.db, req.auth, req.params.id, req.body)
    res.status(200).json({ success: true, data })
  } catch (err) {
    next(err)
  }
}

