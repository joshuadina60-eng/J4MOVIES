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
        The primary streaming catalogue comes from the configured authorised media sources. Use this panel only to add
        titles that are missing from that catalogue — with optional poster, description, season/episode details and
        subtitle files. Administrator actions require server-side authorisation and explicit distribution rights.
      </p>
      <AdminPanel />
    </main>
  )
}
