'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { AlertCircle, CheckCircle2, HardHat, Loader2, RefreshCw } from 'lucide-react'
import { toast } from 'sonner'
import { supabase } from '@/lib/supabase'

export default function ResetPasswordPage() {
  const router = useRouter()
  const [sessionReady, setSessionReady] = useState(false)
  const [hasSession, setHasSession] = useState(false)
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [isSaving, setIsSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)

  useEffect(() => {
    let mounted = true
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (!mounted) return
      if (event === 'PASSWORD_RECOVERY' || session?.user) {
        setHasSession(true)
        setSessionReady(true)
      }
    })

    supabase.auth
      .getUser()
      .then(({ data: { user } }) => {
        if (mounted && user) setHasSession(true)
      })
      .catch(() => {
        if (mounted) setHasSession(false)
      })
      .finally(() => {
        if (mounted) setSessionReady(true)
      })

    return () => {
      mounted = false
      subscription.unsubscribe()
    }
  }, [])

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setFormError(null)

    if (password.length < 6) {
      setFormError('Şifre en az 6 karakter olmalıdır.')
      return
    }
    if (password !== confirmPassword) {
      setFormError('Şifreler birbiriyle uyuşmuyor.')
      return
    }

    setIsSaving(true)
    try {
      const { error } = await supabase.auth.updateUser({ password })
      if (error) throw error
      setSuccess(true)
      toast.success('Şifreniz güncellendi.')
      setTimeout(() => {
        router.push('/dashboard')
      }, 1500)
    } catch (err) {
      setFormError((err as Error).message || 'Şifre güncellenemedi. Bağlantıyı tekrar isteyin.')
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <div className="container relative min-h-screen grid items-center justify-center">
      <div className="w-full max-w-sm space-y-6 sm:px-8">
        <div className="flex flex-col space-y-2 text-center">
          <Link href="/" className="mx-auto mb-2 flex items-center gap-2 font-bold text-xl">
            <div className="h-8 w-8 rounded bg-amber-600 text-white flex items-center justify-center">
              <HardHat className="h-5 w-5" />
            </div>
            <span>İSG Asistanı</span>
          </Link>
          <h1 className="text-2xl font-semibold tracking-tight">Yeni Şifre Belirle</h1>
          <p className="text-sm text-muted-foreground">Şifrenizi belirlemek için aşağıdaki formu kullanın.</p>
        </div>

        {!sessionReady ? (
          <div className="flex items-center justify-center py-6">
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" aria-label="Oturum kontrol ediliyor" />
          </div>
        ) : !hasSession ? (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>Sıfırlama bağlantısı geçersiz</AlertTitle>
            <AlertDescription>
              Bağlantının süresi dolmuş veya geçersiz olabilir.{' '}
              <Link href="/login" className="font-medium underline underline-offset-4">
                Giriş sayfasından
              </Link>{' '}
              yeni bir sıfırlama bağlantısı isteyin.
            </AlertDescription>
          </Alert>
        ) : success ? (
          <Alert className="bg-green-50 text-green-900 border-green-200 dark:bg-green-950/20 dark:text-green-100 dark:border-green-900/40">
            <CheckCircle2 className="h-4 w-4 text-green-600" />
            <AlertTitle>Şifreniz güncellendi</AlertTitle>
            <AlertDescription>Kontrol paneline yönlendiriliyorsunuz…</AlertDescription>
          </Alert>
        ) : (
          <form onSubmit={handleSubmit} className="grid gap-4">
            <div className="grid gap-2">
              <Label htmlFor="new-password">Yeni Şifre</Label>
              <Input
                id="new-password"
                type="password"
                autoComplete="new-password"
                minLength={6}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="confirm-password">Yeni Şifre (Tekrar)</Label>
              <Input
                id="confirm-password"
                type="password"
                autoComplete="new-password"
                minLength={6}
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
              />
            </div>

            {formError ? (
              <Alert variant="destructive">
                <AlertCircle className="h-4 w-4" />
                <AlertDescription>{formError}</AlertDescription>
              </Alert>
            ) : null}

            <Button type="submit" disabled={isSaving}>
              {isSaving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
              Şifreyi Güncelle
            </Button>
          </form>
        )}
      </div>
    </div>
  )
}
