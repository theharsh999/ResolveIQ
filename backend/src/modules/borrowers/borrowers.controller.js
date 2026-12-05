import * as borrowersService from './borrowers.service.js'

export async function list(req, res, next) {
  try {
    const result = await borrowersService.listBorrowers(req.db, req.auth, req.query)
    res.status(200).json(result)
  } catch (err) {
    next(err)
  }
}

export async function getById(req, res, next) {
  try {
    const data = await borrowersService.getBorrowerById(req.db, req.auth, req.params.id)
    res.status(200).json({ success: true, data })
  } catch (err) {
    next(err)
  }
}

export async function getDetails(req, res, next) {
  try {
    const data = await borrowersService.getBorrowerDetails(req.db, req.auth, req.params.id)
    res.status(200).json({ success: true, data })
  } catch (err) {
    next(err)
  }
}

export async function create(req, res, next) {
  try {
    const data = await borrowersService.createBorrower(req.db, req.auth, req.body)
    res.status(201).json({ success: true, data })
  } catch (err) {
    next(err)
  }
}

export async function update(req, res, next) {
  try {
    const data = await borrowersService.updateBorrower(req.db, req.auth, req.params.id, req.body)
    res.status(200).json({ success: true, data })
  } catch (err) {
    next(err)
  }
}

export async function cases(req, res, next) {
  try {
    const data = await borrowersService.getBorrowerCases(req.db, req.auth, req.params.id)
    res.status(200).json({ success: true, data })
  } catch (err) {
    next(err)
  }
}

export async function payments(req, res, next) {
  try {
    const data = await borrowersService.getBorrowerPayments(req.db, req.auth, req.params.id)
    res.status(200).json({ success: true, data })
  } catch (err) {
    next(err)
  }
}

export async function invite(req, res, next) {
  try {
    const data = await borrowersService.createBorrowerInvitation(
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

export async function myDashboard(req, res, next) {
  try {
    const data = await borrowersService.getBorrowerDashboard(req.db, req.auth)
    res.status(200).json({ success: true, data })
  } catch (err) {
    next(err)
  }
}

export async function myNotifications(req, res, next) {
  try {
    const data = await borrowersService.getBorrowerNotifications(req.db, req.auth)
    res.status(200).json({ success: true, data })
  } catch (err) {
    next(err)
  }
}

export async function updateMyProfile(req, res, next) {
  try {
    const data = await borrowersService.updateMyBorrowerProfile(req.db, req.auth, req.body)
    res.status(200).json({ success: true, data })
  } catch (err) {
    next(err)
  }
}

