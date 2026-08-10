import { getStorage, setStorage, removeStorage } from '../utils/storage'

const USERS_KEY = 'vaahay_users'
const SESSION_KEY = 'vaahay_session'
const SELLER_APPS_KEY = 'vaahay_seller_applications'

const delay = (ms = 400) => new Promise((resolve) => setTimeout(resolve, ms))

function seedUsers() {
  const existing = getStorage(USERS_KEY)
  if (existing?.length) return existing

  const seeded = [
    {
      id: 'u-customer',
      name: 'Aanya Raman',
      email: 'customer@vaahay.com',
      password: 'password123',
      role: 'customer',
      emailVerified: true,
      phone: '+1 555 0100',
      createdAt: '2026-01-10',
    },
    {
      id: 'u-seller',
      name: 'Priya Selvam',
      email: 'seller@vaahay.com',
      password: 'password123',
      role: 'seller',
      emailVerified: true,
      phone: '+1 555 0200',
      sellerStatus: 'approved',
      business: {
        businessName: 'Nilgiri Botanics',
        businessType: 'Wellness Brand',
        gstNumber: 'GSTIN29XXXXX',
        address: 'Coonoor, Tamil Nadu',
      },
      kyc: { idProof: 'uploaded', addressProof: 'uploaded', bankProof: 'uploaded' },
      createdAt: '2026-01-12',
    },
    {
      id: 'u-admin',
      name: 'Super Admin',
      email: 'admin@vaahay.com',
      password: 'password123',
      role: 'admin',
      emailVerified: true,
      createdAt: '2026-01-01',
    },
  ]

  setStorage(USERS_KEY, seeded)
  return seeded
}

function getUsers() {
  return seedUsers()
}

function saveUsers(users) {
  setStorage(USERS_KEY, users)
}

function publicUser(user) {
  if (!user) return null
  const { password, ...safe } = user
  return safe
}

export async function login({ email, password, expectedRole }) {
  await delay()
  const user = getUsers().find(
    (item) => item.email.toLowerCase() === email.toLowerCase(),
  )

  if (!user || user.password !== password) {
    throw new Error('Invalid email or password.')
  }

  if (expectedRole && user.role !== expectedRole) {
    throw new Error(`This login is for ${expectedRole} accounts only.`)
  }

  if (!user.emailVerified && user.role !== 'admin') {
    throw new Error('Please verify your email before logging in.')
  }

  const session = publicUser(user)
  setStorage(SESSION_KEY, session)
  return session
}

export async function registerCustomer({ name, email, password, phone }) {
  await delay()
  const users = getUsers()

  if (users.some((user) => user.email.toLowerCase() === email.toLowerCase())) {
    throw new Error('An account with this email already exists.')
  }

  const user = {
    id: `u-${Date.now()}`,
    name,
    email,
    password,
    phone: phone || '',
    role: 'customer',
    emailVerified: false,
    verificationCode: '123456',
    createdAt: new Date().toISOString().slice(0, 10),
  }

  users.push(user)
  saveUsers(users)
  return { email: user.email, message: 'Registered. Use verification code 123456.' }
}

export async function verifyEmail({ email, code }) {
  await delay()
  const users = getUsers()
  const index = users.findIndex(
    (user) => user.email.toLowerCase() === email.toLowerCase(),
  )

  if (index === -1) throw new Error('Account not found.')
  if (users[index].verificationCode !== code) {
    throw new Error('Invalid verification code.')
  }

  users[index].emailVerified = true
  delete users[index].verificationCode
  saveUsers(users)
  return { message: 'Email verified successfully.' }
}

export async function requestPasswordReset({ email }) {
  await delay()
  const users = getUsers()
  const index = users.findIndex(
    (user) => user.email.toLowerCase() === email.toLowerCase(),
  )

  if (index === -1) throw new Error('No account found with that email.')

  users[index].resetToken = 'reset-123456'
  saveUsers(users)
  return {
    email,
    message: 'Reset instructions sent. Use token reset-123456.',
  }
}

export async function resetPassword({ email, token, password }) {
  await delay()
  const users = getUsers()
  const index = users.findIndex(
    (user) => user.email.toLowerCase() === email.toLowerCase(),
  )

  if (index === -1) throw new Error('Account not found.')
  if (users[index].resetToken !== token) {
    throw new Error('Invalid or expired reset token.')
  }

  users[index].password = password
  delete users[index].resetToken
  saveUsers(users)
  return { message: 'Password updated successfully.' }
}

export async function updateProfile(userId, updates) {
  await delay()
  const users = getUsers()
  const index = users.findIndex((user) => user.id === userId)
  if (index === -1) throw new Error('User not found.')

  users[index] = {
    ...users[index],
    ...updates,
    password: users[index].password,
    role: users[index].role,
    id: users[index].id,
  }

  saveUsers(users)
  const session = publicUser(users[index])
  setStorage(SESSION_KEY, session)
  return session
}

export async function registerSeller({
  name,
  email,
  password,
  phone,
  business,
  kyc,
}) {
  await delay()
  const users = getUsers()

  if (users.some((user) => user.email.toLowerCase() === email.toLowerCase())) {
    throw new Error('An account with this email already exists.')
  }

  const user = {
    id: `s-${Date.now()}`,
    name,
    email,
    password,
    phone,
    role: 'seller',
    emailVerified: true,
    sellerStatus: 'pending',
    business,
    kyc,
    createdAt: new Date().toISOString().slice(0, 10),
  }

  users.push(user)
  saveUsers(users)

  const applications = getStorage(SELLER_APPS_KEY, [])
  applications.push({
    userId: user.id,
    businessName: business.businessName,
    status: 'pending',
    submittedAt: user.createdAt,
  })
  setStorage(SELLER_APPS_KEY, applications)

  const session = publicUser(user)
  setStorage(SESSION_KEY, session)
  return session
}

export function getSession() {
  return getStorage(SESSION_KEY)
}

export function logout() {
  removeStorage(SESSION_KEY)
}

export function getSellerApplication(userId) {
  const applications = getStorage(SELLER_APPS_KEY, [])
  return applications.find((item) => item.userId === userId) || null
}
