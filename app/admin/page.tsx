import type { Metadata } from 'next'
import { AdminPanel } from '@/components/admin-panel'

export const metadata: Metadata = { title: 'Admin panel' }
export const dynamic = 'force-dynamic'

export default function AdminPage() {
  return (
    <main className="mx-auto min-h-[75vh] w-full max-w-3xl px-5 py-12">
      <p className="text-xs font-bold tracking-[0.3em] text-primary uppercase">J4 MOVIES</p>
      <h1 className="mt-3 text-4xl font-black">Admin panel</h1>
      <p className="mt-3 max-w-xl text-sm text-muted-foreground">
        Register and manage authorised movie files or individual TV episode sources. Source registration requires
        server-side administrator authorisation and explicit distribution rights.
      </p>
      <AdminPanel />
    </main>
  )
}
