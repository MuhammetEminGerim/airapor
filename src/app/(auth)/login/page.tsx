'use client'

import { Suspense, useEffect, useState } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { useSearchParams } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  HardHat,
  Loader2,
  AlertCircle,
  Mail,
  Lock,
  CheckCircle2,
  Circle,
  Eye,
  EyeOff,
  User,
  ArrowLeft,
  ShieldCheck,
  FileCheck2,
  Camera,
  RefreshCw,
} from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { getReadableErrorMessage, isValidEmail } from '@/lib/user-feedback'
import { sanitizeRedirectPath } from '@/lib/security'
import { StatusBanner } from '@/components/features/status-banner'

type AuthMode = 'login' | 'register'

type FormErrors = {
  fullName?: string
  email?: string
  password?: string
  confirmPassword?: string
}

function LoginPageContent() {
  const searchParams = useSearchParams()
  const initialTab: AuthMode = searchParams.get('tab') === 'register' ? 'register' : 'login'
  const rawNext = searchParams.get('next')
  const safeNext = sanitizeRedirectPath(rawNext, '/dashboard')
  const hasExplicitNext = Boolean(rawNext && rawNext.trim().startsWith('/'))
  const authRedirectIssue = searchParams.get('auth') === 'session'

  const [isHydrated, setIsHydrated] = useState(false)
  const [activeTab, setActiveTab] = useState<AuthMode>(initialTab)
  const [authLoading, setAuthLoading] = useState(false)
  const [oauthLoading, setOauthLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const [formErrors, setFormErrors] = useState<FormErrors>({})

  // Controlled inputs for cleaner feedback & live password checks
  const [loginEmail, setLoginEmail] = useState('')
  const [loginPassword, setLoginPassword] = useState('')
  const [showLoginPassword, setShowLoginPassword] = useState(false)

  const [registerFullName, setRegisterFullName] = useState('')
  const [registerEmail, setRegisterEmail] = useState('')
  const [registerPassword, setRegisterPassword] = useState('')
  const [registerConfirmPassword, setRegisterConfirmPassword] = useState('')
  const [showRegisterPassword, setShowRegisterPassword] = useState(false)
  const [showRegisterConfirm, setShowRegisterConfirm] = useState(false)

  // Resend verification email state
  const [pendingVerificationEmail, setPendingVerificationEmail] = useState<string | null>(null)
  const [resendLoading, setResendLoading] = useState(false)
  const [resendSuccess, setResendSuccess] = useState<string | null>(null)

  // Dedicated forgot-password view
  const [showForgot, setShowForgot] = useState(false)
  const [forgotEmail, setForgotEmail] = useState('')
  const [forgotError, setForgotError] = useState<string | null>(null)
  const [forgotLoading, setForgotLoading] = useState(false)
  const [forgotSent, setForgotSent] = useState(false)

  useEffect(() => {
    setIsHydrated(true)
  }, [])

  useEffect(() => {
    setActiveTab(initialTab)
  }, [initialTab])

  const resetMessages = () => {
    setError(null)
    setSuccess(null)
    setFormErrors({})
    setForgotError(null)
    setResendSuccess(null)
  }

  const handleTabChange = (nextTab: string) => {
    const mode: AuthMode = nextTab === 'register' ? 'register' : 'login'
    setActiveTab(mode)
    setShowForgot(false)
    setForgotSent(false)
    setPendingVerificationEmail(null)
    resetMessages()
  }

  const validateLoginForm = (): FormErrors => {
    const nextErrors: FormErrors = {}
    if (!isValidEmail(loginEmail)) {
      nextErrors.email = 'Geçerli bir e-posta adresi girin.'
    }
    if (!loginPassword) {
      nextErrors.password = 'Şifre alanı zorunludur.'
    } else if (loginPassword.length < 6) {
      nextErrors.password = 'Şifre en az 6 karakter olmalıdır.'
    }
    return nextErrors
  }

  const validateRegisterForm = (): FormErrors => {
    const nextErrors: FormErrors = {}
    const trimmedName = registerFullName.trim()

    if (trimmedName.length < 2) {
      nextErrors.fullName = 'Ad Soyad en az 2 karakter olmalıdır.'
    } else if (trimmedName.length > 80) {
      nextErrors.fullName = 'Ad Soyad en fazla 80 karakter olabilir.'
    }

    if (!isValidEmail(registerEmail)) {
      nextErrors.email = 'Geçerli bir e-posta adresi girin.'
    }

    if (!registerPassword || registerPassword.length < 6) {
      nextErrors.password = 'Şifre en az 6 karakter olmalıdır.'
    }

    if (!registerConfirmPassword) {
      nextErrors.confirmPassword = 'Şifrenizi tekrar girin.'
    } else if (registerPassword !== registerConfirmPassword) {
      nextErrors.confirmPassword = 'Şifreler birbiriyle uyuşmuyor.'
    }

    return nextErrors
  }

  const handleForgotPassword = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setForgotError(null)

    const trimmed = forgotEmail.trim()
    if (!isValidEmail(trimmed)) {
      setForgotError('Geçerli bir e-posta adresi girin.')
      return
    }

    setForgotLoading(true)
    try {
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(trimmed, {
        redirectTo: `${window.location.origin}/auth/callback?next=/reset-password`,
      })
      if (resetError) throw resetError
      setForgotSent(true)
    } catch (err) {
      setForgotError(getReadableErrorMessage(err, 'Sıfırlama bağlantısı gönderilemedi.'))
    } finally {
      setForgotLoading(false)
    }
  }

  const handleResendVerification = async () => {
    if (!pendingVerificationEmail || resendLoading) return
    setResendLoading(true)
    setResendSuccess(null)
    setError(null)
    try {
      const { error: resendError } = await supabase.auth.resend({
        type: 'signup',
        email: pendingVerificationEmail,
        options: {
          emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(safeNext)}`,
        },
      })
      if (resendError) throw resendError
      setResendSuccess('Doğrulama bağlantısı e-posta adresinize tekrar gönderildi. Spam/Gereksiz klasörünü de kontrol edin.')
    } catch (err) {
      setError(getReadableErrorMessage(err, 'Doğrulama e-postası tekrar gönderilemedi.'))
    } finally {
      setResendLoading(false)
    }
  }

  const handleGoogleLogin = async () => {
    setOauthLoading(true)
    resetMessages()

    try {
      const callbackUrl = new URL('/auth/callback', window.location.origin)
      if (safeNext !== '/dashboard') {
        callbackUrl.searchParams.set('next', safeNext)
      }

      const { error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: callbackUrl.toString(),
          queryParams: {
            access_type: 'offline',
            prompt: 'consent',
          },
        },
      })

      if (oauthError) throw oauthError
    } catch (err) {
      setError(getReadableErrorMessage(err, 'Google ile giriş sırasında bir sorun oluştu.'))
      setOauthLoading(false)
    }
  }

  const handleAuth = async (e: React.FormEvent<HTMLFormElement>, type: AuthMode) => {
    e.preventDefault()
    setAuthLoading(true)
    setError(null)
    setSuccess(null)
    setResendSuccess(null)
    setPendingVerificationEmail(null)

    const nextErrors = type === 'login' ? validateLoginForm() : validateRegisterForm()
    setFormErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) {
      setAuthLoading(false)
      return
    }

    const email = (type === 'login' ? loginEmail : registerEmail).trim()
    const password = type === 'login' ? loginPassword : registerPassword

    try {
      if (type === 'login') {
        const response = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password }),
        })
        const result = (await response.json().catch(() => null)) as { ok?: boolean; error?: string } | null

        if (!response.ok) {
          throw new Error(result?.error || 'Giriş yapılamadı. Lütfen tekrar deneyin.')
        }
        if (!result?.ok) throw new Error('Oturum açılamadı. Lütfen tekrar deneyin.')

        window.location.assign(safeNext)
        return
      }

      const callbackUrl = new URL('/auth/callback', window.location.origin)
      if (safeNext !== '/dashboard') {
        callbackUrl.searchParams.set('next', safeNext)
      }

      const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: callbackUrl.toString(),
          data: {
            full_name: registerFullName.trim(),
          },
        },
      })

      if (signUpError) throw signUpError

      if (signUpData?.session) {
        window.location.assign(safeNext)
        return
      }

      const isRepeatedSignup =
        Array.isArray(signUpData?.user?.identities) && signUpData.user.identities.length === 0

      if (isRepeatedSignup) {
        setError(
          'Bu e-posta adresiyle daha önce oluşturulmuş bir hesap bulunuyor olabilir. Mevcut şifrenizle giriş yapın veya "Şifremi unuttum?" bağlantısıyla şifrenizi yenileyin.',
        )
        setFormErrors({})
        return
      }

      setPendingVerificationEmail(email)
      setSuccess(
        'Kayıt başarılı. E-posta adresinize gönderilen doğrulama bağlantısını onayladıktan sonra giriş yapabilirsiniz.',
      )
      setFormErrors({})
    } catch (err) {
      setError(getReadableErrorMessage(err))
    } finally {
      setAuthLoading(false)
    }
  }

  const passwordHasMinLength = registerPassword.length >= 6
  const passwordsMatch =
    registerPassword.length > 0 && registerConfirmPassword.length > 0 && registerPassword === registerConfirmPassword

  return (
    <div className="min-h-screen w-full grid lg:grid-cols-2 bg-[#f5f1e7] text-[#20271f]">
      {/* Sol Marka ve Fotoğraf Paneli (Masaüstü) */}
      <aside className="relative hidden lg:flex flex-col justify-between bg-[#1b2d22] text-[#f5f1e7] p-10 xl:p-12 overflow-hidden">
        <Image
          src="/auth/isg-saha-panel.jpg"
          alt="Endüstriyel tesis içinde korkuluk ve saha güvenliği kontrolü yapan İSG uzmanı"
          fill
          priority
          sizes="(min-width: 1024px) 50vw, 0vw"
          className="object-cover object-[center_42%]"
        />
        {/* Üst ve alt okunabilirlik degrade katmanları; orta karedeki uzman net kalır */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#15241c]/85 via-transparent via-35% to-[#15241c]/95"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-[44%] bg-gradient-to-t from-[#132119]/95 via-[#16271d]/75 to-transparent"
        />

        <div className="relative z-10 flex items-center justify-between">
          <Link href="/" className="inline-flex items-center gap-2.5 text-sm tracking-wide">
            <span className="h-9 w-9 rounded-[50%_50%_4px_4px] bg-[#f2c82d] text-[#20271f] flex items-center justify-center shadow-sm">
              <HardHat className="h-5 w-5" />
            </span>
            <span className="drop-shadow-xs">
              İSG <strong className="font-extrabold">SAHA ASİSTANI</strong>
            </span>
          </Link>
          <span className="rounded-full border border-[#f5f1e7]/25 bg-[#15241c]/65 backdrop-blur-sm px-3 py-1 text-[11px] font-mono tracking-wider text-[#f2c82d]">
            6331 UYUMLU
          </span>
        </div>

        <div className="relative z-10 mt-auto max-w-lg space-y-5">
          <div className="space-y-2.5">
            <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#f2c82d]">
              SAHADAN RAPORA · TEK AKIŞ
            </p>
            <h2 className="font-serif text-3xl xl:text-[38px] font-medium leading-[1.08] tracking-tight text-[#fbf9f2]">
              Şantiye ve tesis bulgularını dakikalar içinde resmi rapora dönüştürün.
            </h2>
            <p className="text-sm leading-relaxed text-[#dde4db]">
              Fotoğrafları yükleyin; 6331 mevzuat taslaklarını inceleyin, kurumsal logonuzla imzaya hazır PDF alın.
            </p>
          </div>

          <div className="flex flex-wrap gap-2 pt-1 text-xs text-[#f0f3ee]">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#f5f1e7]/20 bg-[#15241c]/65 backdrop-blur-sm px-3 py-1.5">
              <Camera className="h-3.5 w-3.5 text-[#f2c82d]" />
              Fotoğraflı işaretleme
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#f5f1e7]/20 bg-[#15241c]/65 backdrop-blur-sm px-3 py-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-[#f2c82d]" />
              Mevzuat eşleşmesi
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#f5f1e7]/20 bg-[#15241c]/65 backdrop-blur-sm px-3 py-1.5">
              <FileCheck2 className="h-3.5 w-3.5 text-[#f2c82d]" />
              Kurumsal A4 PDF
            </span>
          </div>

          <div className="flex items-center justify-between border-t border-[#f5f1e7]/20 pt-4 text-xs text-[#c7d1c4]">
            <span>İSG Uzmanları ve OSGB Ekipleri için</span>
            <span>© 2026 İSG Saha Asistanı</span>
          </div>
        </div>
      </aside>

      {/* Sağ Form Paneli */}
      <main className="flex flex-col justify-center px-5 py-10 sm:px-10 lg:px-12">
        <div className="mx-auto w-full max-w-[400px] space-y-6">
          {/* Mobil Marka Başlığı */}
          <div className="flex justify-center lg:hidden">
            <Link href="/" className="inline-flex items-center gap-2.5 text-sm tracking-wide text-[#20271f]">
              <span className="h-9 w-9 rounded-[50%_50%_4px_4px] bg-[#314a3a] text-[#faf8ef] flex items-center justify-center">
                <HardHat className="h-5 w-5" />
              </span>
              <span>
                İSG <strong className="font-extrabold">SAHA ASİSTANI</strong>
              </span>
            </Link>
          </div>

          <div className="rounded-2xl border border-[#d9d2c2] bg-[#fbf9f2] p-6 sm:p-8 shadow-sm space-y-6">
            {showForgot ? (
              <div className="space-y-5">
                <div className="space-y-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setShowForgot(false)
                      setForgotSent(false)
                      setForgotError(null)
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#405344] hover:text-[#20271f] transition-colors mb-1"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Giriş ekranına dön
                  </button>
                  <h1 className="text-2xl font-semibold tracking-tight text-[#20271f]">Şifrenizi Sıfırlayın</h1>
                  <p className="text-sm text-[#5b5e53]">
                    Hesabınıza bağlı e-posta adresini girin; size şifre sıfırlama bağlantısı gönderelim.
                  </p>
                </div>

                {forgotSent ? (
                  <Alert className="bg-emerald-50 text-emerald-950 border-emerald-200">
                    <CheckCircle2 className="h-4 w-4 text-emerald-700" />
                    <AlertDescription className="text-xs leading-5">
                      <strong>{forgotEmail.trim()}</strong> adresi sistemde kayıtlıysa şifre sıfırlama bağlantısı
                      gönderildi. Gelen kutunuzu ve spam klasörünü kontrol edin.
                    </AlertDescription>
                  </Alert>
                ) : (
                  <form noValidate onSubmit={handleForgotPassword} className="grid gap-4">
                    <div className="grid gap-2">
                      <Label htmlFor="forgot-email">E-posta Adresi</Label>
                      <div className="relative">
                        <Mail className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                        <Input
                          id="forgot-email"
                          name="forgot-email"
                          type="email"
                          placeholder="ornek@sirket.com"
                          value={forgotEmail}
                          onChange={(e) => {
                            setForgotEmail(e.target.value)
                            if (forgotError) setForgotError(null)
                          }}
                          className="pl-9 bg-white"
                          autoComplete="email"
                          required
                        />
                      </div>
                    </div>

                    {forgotError && (
                      <Alert variant="destructive">
                        <AlertCircle className="h-4 w-4" />
                        <AlertDescription>{forgotError}</AlertDescription>
                      </Alert>
                    )}

                    <Button
                      type="submit"
                      disabled={forgotLoading}
                      className="w-full bg-[#314a3a] hover:bg-[#22382b] text-[#fbf9f2]"
                    >
                      {forgotLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                      Sıfırlama Bağlantısı Gönder
                    </Button>
                  </form>
                )}
              </div>
            ) : (
              <>
                <div className="space-y-1.5 text-center">
                  <h1 className="text-2xl font-semibold tracking-tight text-[#20271f]">
                    {activeTab === 'register' ? 'Ücretsiz Hesap Oluşturun' : 'Hesabınıza Giriş Yapın'}
                  </h1>
                  <p className="text-sm text-[#5b5e53]">
                    {activeTab === 'register'
                      ? 'Saha denetimlerinizi saniyeler içinde raporlamaya başlayın.'
                      : 'Denetim arşivinize ve çalışma alanınıza erişin.'}
                  </p>
                </div>

                {authRedirectIssue ? (
                  <Alert variant="destructive">
                    <AlertCircle className="h-4 w-4" />
                    <AlertDescription>
                      Oturum doğrulaması tamamlanamadı. Lütfen bilgilerinizi girerek tekrar oturum açın.
                    </AlertDescription>
                  </Alert>
                ) : hasExplicitNext ? (
                  <StatusBanner
                    state="info"
                    title="Oturum gerekiyor"
                    message="İstediğiniz sayfaya devam etmek için hesabınıza giriş yapın."
                  />
                ) : null}

                {(authLoading || oauthLoading) && (
                  <StatusBanner
                    state="loading"
                    title="İşlem sürüyor"
                    message="Kimlik doğrulama işlemi tamamlanana kadar lütfen bekleyin."
                  />
                )}

                <Tabs value={activeTab} onValueChange={handleTabChange} className="w-full">
                  <TabsList className="grid w-full grid-cols-2 mb-5 bg-[#efeae0]">
                    <TabsTrigger value="login">Giriş Yap</TabsTrigger>
                    <TabsTrigger value="register">Kayıt Ol</TabsTrigger>
                  </TabsList>

                  <TabsContent value="login" className="space-y-4 mt-0">
                    <form method="post" noValidate onSubmit={(e) => handleAuth(e, 'login')} className="grid gap-4">
                      <div className="grid gap-2">
                        <Label htmlFor="login-email">E-posta</Label>
                        <div className="relative">
                          <Mail className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                          <Input
                            id="login-email"
                            name="email"
                            type="email"
                            placeholder="ornek@sirket.com"
                            value={loginEmail}
                            onChange={(e) => {
                              setLoginEmail(e.target.value)
                              if (formErrors.email) setFormErrors((prev) => ({ ...prev, email: undefined }))
                            }}
                            className="pl-9 bg-white"
                            required
                            autoComplete="email"
                          />
                        </div>
                        {formErrors.email ? <p className="text-xs text-red-600">{formErrors.email}</p> : null}
                      </div>

                      <div className="grid gap-2">
                        <div className="flex items-center justify-between">
                          <Label htmlFor="login-password">Şifre</Label>
                          <button
                            type="button"
                            className="text-xs font-medium text-[#314a3a] underline underline-offset-4 hover:text-[#20271f]"
                            onClick={() => {
                              setForgotEmail(loginEmail.trim())
                              setForgotSent(false)
                              setForgotError(null)
                              resetMessages()
                              setShowForgot(true)
                            }}
                          >
                            Şifremi unuttum?
                          </button>
                        </div>
                        <div className="relative">
                          <Lock className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                          <Input
                            id="login-password"
                            name="password"
                            type={showLoginPassword ? 'text' : 'password'}
                            value={loginPassword}
                            onChange={(e) => {
                              setLoginPassword(e.target.value)
                              if (formErrors.password) setFormErrors((prev) => ({ ...prev, password: undefined }))
                            }}
                            className="pl-9 pr-10 bg-white"
                            required
                            autoComplete="current-password"
                          />
                          <button
                            type="button"
                            onClick={() => setShowLoginPassword((prev) => !prev)}
                            className="absolute right-2.5 top-2.5 p-0.5 text-muted-foreground hover:text-foreground"
                            aria-label={showLoginPassword ? 'Şifreyi gizle' : 'Şifreyi göster'}
                          >
                            {showLoginPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                          </button>
                        </div>
                        {formErrors.password ? <p className="text-xs text-red-600">{formErrors.password}</p> : null}
                      </div>

                      <Button
                        type="submit"
                        disabled={!isHydrated || authLoading || oauthLoading}
                        className="w-full bg-[#314a3a] hover:bg-[#22382b] text-[#fbf9f2]"
                      >
                        {authLoading || !isHydrated ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                        {isHydrated ? 'Giriş Yap' : 'Hazırlanıyor…'}
                      </Button>
                    </form>
                  </TabsContent>

                  <TabsContent value="register" className="space-y-4 mt-0">
                    <form method="post" noValidate onSubmit={(e) => handleAuth(e, 'register')} className="grid gap-4">
                      <div className="grid gap-2">
                        <Label htmlFor="register-fullname">Ad Soyad</Label>
                        <div className="relative">
                          <User className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                          <Input
                            id="register-fullname"
                            name="fullName"
                            type="text"
                            placeholder="Örn: Ahmet Yılmaz"
                            value={registerFullName}
                            onChange={(e) => {
                              setRegisterFullName(e.target.value)
                              if (formErrors.fullName) setFormErrors((prev) => ({ ...prev, fullName: undefined }))
                            }}
                            className="pl-9 bg-white"
                            maxLength={80}
                            required
                            autoComplete="name"
                          />
                        </div>
                        {formErrors.fullName ? <p className="text-xs text-red-600">{formErrors.fullName}</p> : null}
                      </div>

                      <div className="grid gap-2">
                        <Label htmlFor="register-email">E-posta</Label>
                        <div className="relative">
                          <Mail className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                          <Input
                            id="register-email"
                            name="email"
                            type="email"
                            placeholder="ornek@sirket.com"
                            value={registerEmail}
                            onChange={(e) => {
                              setRegisterEmail(e.target.value)
                              if (formErrors.email) setFormErrors((prev) => ({ ...prev, email: undefined }))
                            }}
                            className="pl-9 bg-white"
                            required
                            autoComplete="email"
                          />
                        </div>
                        {formErrors.email ? <p className="text-xs text-red-600">{formErrors.email}</p> : null}
                      </div>

                      <div className="grid gap-2">
                        <Label htmlFor="register-password">Şifre</Label>
                        <div className="relative">
                          <Lock className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                          <Input
                            id="register-password"
                            name="password"
                            type={showRegisterPassword ? 'text' : 'password'}
                            value={registerPassword}
                            onChange={(e) => {
                              setRegisterPassword(e.target.value)
                              if (formErrors.password) setFormErrors((prev) => ({ ...prev, password: undefined }))
                            }}
                            className="pl-9 pr-10 bg-white"
                            required
                            minLength={6}
                            autoComplete="new-password"
                          />
                          <button
                            type="button"
                            onClick={() => setShowRegisterPassword((prev) => !prev)}
                            className="absolute right-2.5 top-2.5 p-0.5 text-muted-foreground hover:text-foreground"
                            aria-label={showRegisterPassword ? 'Şifreyi gizle' : 'Şifreyi göster'}
                          >
                            {showRegisterPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                          </button>
                        </div>
                        {formErrors.password ? <p className="text-xs text-red-600">{formErrors.password}</p> : null}
                      </div>

                      <div className="grid gap-2">
                        <Label htmlFor="register-confirm-password">Şifre (Tekrar)</Label>
                        <div className="relative">
                          <Lock className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                          <Input
                            id="register-confirm-password"
                            name="confirmPassword"
                            type={showRegisterConfirm ? 'text' : 'password'}
                            value={registerConfirmPassword}
                            onChange={(e) => {
                              setRegisterConfirmPassword(e.target.value)
                              if (formErrors.confirmPassword) {
                                setFormErrors((prev) => ({ ...prev, confirmPassword: undefined }))
                              }
                            }}
                            className="pl-9 pr-10 bg-white"
                            required
                            minLength={6}
                            autoComplete="new-password"
                          />
                          <button
                            type="button"
                            onClick={() => setShowRegisterConfirm((prev) => !prev)}
                            className="absolute right-2.5 top-2.5 p-0.5 text-muted-foreground hover:text-foreground"
                            aria-label={showRegisterConfirm ? 'Şifreyi gizle' : 'Şifreyi göster'}
                          >
                            {showRegisterConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                          </button>
                        </div>
                        {formErrors.confirmPassword ? (
                          <p className="text-xs text-red-600">{formErrors.confirmPassword}</p>
                        ) : null}
                      </div>

                      {/* Canlı şifre kriterleri */}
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

                      <Button
                        type="submit"
                        disabled={!isHydrated || authLoading || oauthLoading}
                        className="w-full bg-[#314a3a] hover:bg-[#22382b] text-[#fbf9f2]"
                      >
                        {authLoading || !isHydrated ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                        {isHydrated ? 'Ücretsiz Hesap Oluştur' : 'Hazırlanıyor…'}
                      </Button>
                    </form>
                  </TabsContent>
                </Tabs>

                {error && (
                  <Alert variant="destructive">
                    <AlertCircle className="h-4 w-4" />
                    <AlertDescription>{error}</AlertDescription>
                  </Alert>
                )}

                {success && (
                  <Alert className="bg-emerald-50 text-emerald-950 border-emerald-200">
                    <CheckCircle2 className="h-4 w-4 text-emerald-700" />
                    <AlertDescription className="space-y-2.5">
                      <p>{success}</p>
                      {pendingVerificationEmail ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={handleResendVerification}
                          disabled={resendLoading}
                          className="h-8 text-xs border-emerald-300 bg-white text-emerald-900 hover:bg-emerald-100"
                        >
                          {resendLoading ? (
                            <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
                          )}
                          Doğrulama e-postasını tekrar gönder
                        </Button>
                      ) : null}
                      {resendSuccess ? <p className="text-xs text-emerald-800">{resendSuccess}</p> : null}
                    </AlertDescription>
                  </Alert>
                )}

                <div className="relative">
                  <div className="absolute inset-0 flex items-center">
                    <span className="w-full border-t border-[#ded7c7]" />
                  </div>
                  <div className="relative flex justify-center text-xs uppercase">
                    <span className="bg-[#fbf9f2] px-2.5 text-[#73766b]">veya</span>
                  </div>
                </div>

                <Button
                  variant="outline"
                  type="button"
                  disabled={!isHydrated || authLoading || oauthLoading}
                  onClick={handleGoogleLogin}
                  className="w-full bg-white border-[#d9d2c2] hover:bg-[#f5f1e7]"
                >
                  {oauthLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                  Google ile devam et
                </Button>
              </>
            )}
          </div>

          <p className="px-4 text-center text-xs leading-5 text-[#5b5e53]">
            Devam ederek{' '}
            <Link href="/kullanim-sartlari" className="underline underline-offset-4 hover:text-[#20271f]">
              Kullanım Şartları
            </Link>{' '}
            ve{' '}
            <Link href="/gizlilik-politikasi" className="underline underline-offset-4 hover:text-[#20271f]">
              Gizlilik Politikası
            </Link>{' '}
            metinlerini kabul etmiş olursunuz.
          </p>
        </div>
      </main>
    </div>
  )
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#f5f1e7]">
          <Loader2 className="h-6 w-6 animate-spin text-[#314a3a]" />
        </div>
      }
    >
      <LoginPageContent />
    </Suspense>
  )
}
