/* Prepares the single admin account named by ADMIN_EMAIL.

     npm run setup-admin

   - Creates the Firebase Auth user if it doesn't exist — WITHOUT a password (none is ever hardcoded).
   - Marks the email as verified: whoever runs this holds the service-account key and vouches for the
     address, and the password can only be set through a reset email sent to that inbox.
   - Removes any student profile accidentally created for that address.

   Then: open /login → "Forgot password", enter the admin email, and choose a password from the email. */

import { scriptAuth, scriptDb, runScript } from './_firebase'

runScript(async () => {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase()
  if (!email || !email.includes('@')) throw new Error('ADMIN_EMAIL is missing in .env.local.')

  const auth = scriptAuth()
  let user = await auth.getUserByEmail(email).catch(() => null)
  if (!user) {
    user = await auth.createUser({ email, emailVerified: true })
    console.log(`Created the admin account for ${email} (no password yet).`)
  } else if (!user.emailVerified) {
    await auth.updateUser(user.uid, { emailVerified: true })
    console.log(`Marked ${email} as verified.`)
  } else {
    console.log(`Admin account for ${email} already exists and is verified.`)
  }

  const profile = await scriptDb().doc(`users/${user.uid}`).get()
  if (profile.exists) {
    await scriptDb().recursiveDelete(profile.ref)
    console.log('Removed a student profile that belonged to the admin address.')
  }

  const hasPassword = user.providerData.some((p) => p.providerId === 'password')
  console.log(
    hasPassword
      ? 'The admin can sign in at /login.'
      : 'Next: open /login → "Forgot password", enter this email, and choose a password from the email you receive.',
  )
})
