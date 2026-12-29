import { AdminMovieUpload } from '@/components/admin-movie-upload'

export const dynamic = 'force-dynamic'

export default function AdminPage() {
  return <main className="mx-auto min-h-screen w-full max-w-3xl px-5 py-12">
    <p className="text-xs font-semibold uppercase tracking-[0.3em] text-primary">J4 MOVIES</p>
    <h1 className="mt-3 font-serif text-4xl">Movie server</h1>
    <p className="mt-3 max-w-xl text-sm text-muted-foreground">Upload a movie file you own or are licensed to distribute. It is stored on this server and registered in the download catalogue.</p>
    <AdminMovieUpload />
  </main>
}
