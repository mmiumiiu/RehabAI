import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { auth, demoData } from '../lib/services.js'
import { BIG_EXERCISES } from '../lib/mockData.js'
import { garden } from '../lib/garden.js'

// Demo seeding lives here because this is the one place that can see both the
// service layer and mockData without creating an import cycle.
const bigIds = () => BIG_EXERCISES.map((e) => e.id)

// The garden keeps its own day log (lib/garden.js). Give the demo account the
// matching presentation garden whenever its training history is (re)seeded.
async function seedDemo(force = false) {
  const seeded = force
    ? await demoData.reset({ bigIds: bigIds() })
    : await demoData.seed({ bigIds: bigIds() })
  if (seeded || (demoData.isDemoAccount() && garden.stats().trees === 0)) garden.seedDemo()
  return seeded
}

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => auth.current())

  // Already signed in as the demo account (page reload) — make sure the
  // presentation data is there. No-op when it already has history.
  useEffect(() => {
    if (user?.email) seedDemo()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.email])

  const value = useMemo(
    () => ({
      user,
      async signIn(args) {
        const u = await auth.signIn(args)
        setUser(u)
        await seedDemo()
        return u
      },
      async register(args) {
        const u = await auth.register(args)
        setUser(u)
        return u
      },
      async signOut() {
        await auth.signOut()
        setUser(null)
      },
      updateUser(patch) {
        setUser(auth.update(patch))
      },
      // Profile → "รีเซ็ตข้อมูลตัวอย่าง"
      resetDemoData() {
        return seedDemo(true)
      },
      isDemoAccount: () => demoData.isDemoAccount(),
    }),
    [user],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
