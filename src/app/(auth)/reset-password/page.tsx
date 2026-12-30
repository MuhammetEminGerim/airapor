'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { AlertCircle, CheckCircle2, Circle, Eye, EyeOff, HardHat, Loader2, RefreshCw } from 'lucide-react'
import { toast } from 'sonner'
import { supabase } from '@/lib/supabase'
import { getReadableErrorMessage } from '@/lib/user-feedback'

export default function ResetPasswordPage() {
  const router = useRouter()
  const [sessionReady, setSessionReady] = useState(false)
  const [hasSession, setHasSession] = useState(false)
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)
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
      setFormError(getReadableErrorMessage(err, 'Şifre güncellenemedi. Bağlantıyı tekrar isteyin.'))
    } finally {
      setIsSaving(false)
    }
  }

  const passwordHasMinLength = password.length >= 6
  const passwordsMatch = password.length > 0 && confirmPassword.length > 0 && password === confirmPassword

  const subtitle = !sessionReady
    ? 'Sıfırlama bağlantınız doğrulanıyor…'
    : !hasSession
      ? 'Bu şifre sıfırlama bağlantısı artık kullanılamıyor.'
      : success
        ? 'Yeni şifreniz kaydedildi.'
        : 'Hesabınız için yeni bir şifre belirleyin.'

  return (
    <div className="min-h-screen w-full flex items-center justify-center bg-[#f5f1e7] px-5 py-10 text-[#20271f]">
      <div className="w-full max-w-[400px] rounded-2xl border border-[#d9d2c2] bg-[#fbf9f2] p-6 sm:p-8 shadow-sm space-y-6">
        <div className="flex flex-col space-y-2 text-center">
          <Link href="/" className="mx-auto mb-2 inline-flex items-center gap-2.5 text-sm tracking-wide">
            <span className="h-9 w-9 rounded-[50%_50%_4px_4px] bg-[#314a3a] text-[#faf8ef] flex items-center justify-center">
              <HardHat className="h-5 w-5" />
            </span>
            <span>
              İSG <strong className="font-extrabold">SAHA ASİSTANI</strong>
            </span>
          </Link>
          <h1 className="text-2xl font-semibold tracking-tight">Yeni Şifre Belirle</h1>
          <p className="text-sm text-[#5b5e53]">{subtitle}</p>
        </div>

        {!sessionReady ? (
          <div className="flex items-center justify-center py-6">
            <Loader2 className="h-5 w-5 animate-spin text-[#314a3a]" aria-label="Oturum kontrol ediliyor" />
          </div>
        ) : !hasSession ? (
          <div className="space-y-4">
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertTitle>Sıfırlama bağlantısı geçersiz</AlertTitle>
              <AlertDescription>
                Bağlantının süresi dolmuş veya daha önce kullanılmış olabilir. Giriş ekranından yeni bir
                sıfırlama bağlantısı isteyebilirsiniz.
              </AlertDescription>
            </Alert>
            <Button asChild className="w-full bg-[#314a3a] hover:bg-[#22382b] text-[#fbf9f2]">
              <Link href="/login">Giriş Sayfasına Dön</Link>
            </Button>
          </div>
        ) : success ? (
          <Alert className="bg-emerald-50 text-emerald-950 border-emerald-200">
            <CheckCircle2 className="h-4 w-4 text-emerald-700" />
            <AlertTitle>Şifreniz güncellendi</AlertTitle>
            <AlertDescription>Kontrol paneline yönlendiriliyorsunuz…</AlertDescription>
          </Alert>
        ) : (
          <form noValidate onSubmit={handleSubmit} className="grid gap-4">
            <div className="grid gap-2">
              <Label htmlFor="new-password">Yeni Şifre</Label>
              <div className="relative">
                <Input
                  id="new-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  minLength={6}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="pr-10 bg-white"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-2.5 top-2.5 p-0.5 text-muted-foreground hover:text-foreground"
                  aria-label={showPassword ? 'Şifreyi gizle' : 'Şifreyi göster'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="confirm-password">Yeni Şifre (Tekrar)</Label>
              <div className="relative">
                <Input
                  id="confirm-password"
                  type={showConfirm ? 'text' : 'password'}
                  autoComplete="new-password"
                  minLength={6}
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="pr-10 bg-white"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirm((prev) => !prev)}
                  className="absolute right-2.5 top-2.5 p-0.5 text-muted-foreground hover:text-foreground"
                  aria-label={showConfirm ? 'Şifreyi gizle' : 'Şifreyi göster'}
                >
                  {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div className="rounded-lg border border-[#e3ddd0] bg-[#f5f1e7]/70 px-3 py-2.5 text-xs space-y-1.5">
              <div
                className={`flex items-center gap-1.5 ${
                  passwordHasMinLength ? 'text-emerald-700 font-medium' : 'text-[#66695e]'
                }`}
              >
                {passwordHasMinLength ? (
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                ) : (
                  <Circle className="h-3.5 w-3.5 text-[#a1a094] shrink-0" />
                )}
                En az 6 karakter
              </div>
              <div
                className={`flex items-center gap-1.5 ${
                  passwordsMatch ? 'text-emerald-700 font-medium' : 'text-[#66695e]'
                }`}
              >
                {passwordsMatch ? (
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                ) : (
                  <Circle className="h-3.5 w-3.5 text-[#a1a094] shrink-0" />
                )}
                Şifreler eşleşiyor
              </div>
            </div>

            {formError ? (
              <Alert variant="destructive">
                <AlertCircle className="h-4 w-4" />
                <AlertDescription>{formError}</AlertDescription>
              </Alert>
            ) : null}

            <Button
              type="submit"
              disabled={isSaving}
              className="w-full bg-[#314a3a] hover:bg-[#22382b] text-[#fbf9f2]"
            >
              {isSaving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
              Şifreyi Güncelle
            </Button>
          </form>
        )}
      </div>
    </div>
  )
}
