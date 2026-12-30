'use client'

import { useCallback, useEffect, useState } from 'react'
import { LogOutIcon, ShieldCheckIcon } from 'lucide-react'
import { AdminSourceList } from '@/components/admin-source-list'
import { Button } from '@/components/ui/button'

export type AdminLimits = {
  maxUploadBytes: number
  maxDownloadBytes: number
  videoExtensions: string[]
  uploadMode: 'blob' | 'local'
}

type SessionInfo = {
  authenticated: boolean
  configured: boolean
  weakToken?: boolean
  recommendedTokenLength?: number
  limits?: AdminLimits
}

export function AdminPanel() {
  const [session, setSession] = useState<SessionInfo | null>(null)
  const [checkError, setCheckError] = useState('')
  const [token, setToken] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  const refresh = useCallback(async () => {
    try {
      const response = await fetch('/api/admin/session', { cache: 'no-store' })
      if (!response.ok) throw new Error('The admin session could not be checked.')
      setSession((await response.json()) as SessionInfo)
      setCheckError('')
    } catch (reason) {
      setCheckError(reason instanceof Error ? reason.message : 'The admin session could not be checked.')
    }
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  async function signIn(event: React.FormEvent) {
    event.preventDefault()
    if (!token.trim() || busy) return
    setBusy(true)
    setMessage('')
    try {
      const response = await fetch('/api/admin/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: token.trim() }),
        cache: 'no-store',
      })
      const body = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(body?.error || `Sign-in failed (${response.status}).`)
      setToken('')
      await refresh()
    } catch (reason) {
      setMessage(reason instanceof Error ? reason.message : 'Sign-in failed.')
    } finally {
      setBusy(false)
    }
  }

  async function signOut() {
    setBusy(true)
    try {
      await fetch('/api/admin/session', { method: 'DELETE', cache: 'no-store' })
    } catch {
      // The cookie is also cleared when it expires; surface nothing else here.
    }
    setBusy(false)
    await refresh()
  }

  if (!session) {
    return (
      <p className="mt-8 text-sm text-muted-foreground" role="status">
        {checkError || 'Checking admin session…'}
      </p>
    )
  }

  if (!session.configured) {
    return (
      <div className="mt-8 rounded-2xl border border-border bg-card p-5 text-sm text-muted-foreground">
        <h2 className="font-semibold text-foreground">Admin access is not configured</h2>
        <p className="mt-2">
          Set <code className="font-mono text-foreground">J4_ADMIN_UPLOAD_TOKEN</code> (at least 8 characters) in the
          server environment, then reload this page. A longer random value is safer — generate one with{' '}
          <code className="font-mono text-foreground">openssl rand -base64 32</code>.
        </p>
      </div>
    )
  }

  if (!session.authenticated) {
    return (
      <form onSubmit={signIn} className="mt-8 space-y-4 rounded-2xl border border-border bg-card p-5">
        <div>
          <h2 className="flex items-center gap-2 font-semibold">
            <ShieldCheckIcon aria-hidden="true" className="size-4 text-primary" />
            Administrator sign in
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Enter the server-side admin token. It is exchanged for a signed, HttpOnly session cookie that lasts eight
            hours.
          </p>
        </div>
        <div>
          <label htmlFor="admin-token" className="text-sm font-medium">
            Admin access token
          </label>
          <input
            id="admin-token"
            type="password"
            autoComplete="current-password"
            value={token}
            onChange={(event) => setToken(event.target.value)}
            className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
            required
          />
        </div>
        <Button type="submit" disabled={busy || !token.trim()}>
          {busy ? 'Signing in…' : 'Sign in'}
        </Button>
        {message && (
          <p role="alert" className="text-sm text-destructive">
            {message}
          </p>
        )}
      </form>
    )
  }

  return (
    <div className="mt-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card p-4">
        <p className="flex items-center gap-2 text-sm">
          <ShieldCheckIcon aria-hidden="true" className="size-4 text-primary" />
          Signed in as administrator
        </p>
        <Button type="button" variant="outline" size="sm" onClick={signOut} disabled={busy}>
          <LogOutIcon aria-hidden="true" />
          Sign out
        </Button>
      </div>
      {session.weakToken && (
        <p className="rounded-xl border border-border bg-card p-4 text-xs text-muted-foreground">
          Your <code className="font-mono text-foreground">J4_ADMIN_UPLOAD_TOKEN</code> is shorter than the recommended{' '}
          {session.recommendedTokenLength ?? 24} characters. Sign-in works, but replace it with a long random value (for
          example from <code className="font-mono text-foreground">openssl rand -base64 32</code>) before exposing this
          server publicly.
        </p>
      )}
      <AdminSourceList limits={session.limits} />
    </div>
  )
}
