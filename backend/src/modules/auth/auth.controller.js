import * as authService from './auth.service.js'

export async function login(req, res, next) {
  try {
    const result = await authService.loginWithPassword(req.body)
    res.status(200).json({ success: true, data: result })
  } catch (err) {
    next(err)
  }
}

export async function register(req, res, next) {
  try {
    const result = await authService.registerBorrower(req.body)
    res.status(201).json({ success: true, data: result })
  } catch (err) {
    next(err)
  }
}

export async function createUser(req, res, next) {
  try {
    const result = await authService.createStaffUser({
      adminAuth: req.auth,
      ...req.body,
    })
    res.status(201).json({ success: true, data: result })
  } catch (err) {
    next(err)
  }
}

export async function logout(req, res, next) {
  try {
    const result = await authService.logoutSession(req.auth)
    res.status(200).json({ success: true, data: result })
  } catch (err) {
    next(err)
  }
}

export function me(req, res) {
  res.status(200).json({
    success: true,
    data: {
      userId: req.auth.userId,
      organizationId: req.auth.organizationId,
      role: req.auth.role,
      agentId: req.auth.agentId,
      borrowerId: req.auth.borrowerId,
      profile: req.auth.profile,
    },
  })
}

