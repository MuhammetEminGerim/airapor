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
  ArrowRight,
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
    <div className="min-h-screen w-full grid lg:grid-cols-[minmax(460px,45%)_1fr] bg-[#f5f1e7] text-[#20271f]">
      {/* Sol Tam Boy Editoryal Fotoğraf Paneli (Masaüstünde sabit — sekme geçişinde oynamaz) */}
      <aside className="hidden lg:flex lg:sticky lg:top-0 lg:h-screen p-4 xl:p-5">
        <div className="relative w-full h-full rounded-[24px] overflow-hidden bg-[#1c2f24] shadow-[0_24px_60px_-24px_rgba(24,38,29,0.42)]">
          <Image
            src="/auth/isg-saha-panel.jpg"
            alt="Endüstriyel tesis yürüyüş yolu, şantiye iskele denetimi ve yüksekte çalışma KKD güvenliğini gösteren 3'lü İSG saha kolajı"
            fill
            priority
            unoptimized
            sizes="(min-width: 1024px) 46vw, 0vw"
            className="object-cover object-center"
          />

          {/* Sol üst: ana sayfa ile aynı buzlu cam marka rozeti */}
          <Link
            href="/"
            className="absolute top-5 left-5 z-10 inline-flex items-center gap-2.5 rounded-full border border-white/70 bg-[#f9f8f0]/88 backdrop-blur-md px-3.5 py-2 text-xs tracking-wide text-[#20271f] shadow-sm transition-colors hover:bg-[#f9f8f0]"
          >
            <span className="h-7 w-7 rounded-[50%_50%_4px_4px] bg-[#314a3a] text-[#faf8ef] flex items-center justify-center">
              <HardHat className="h-4 w-4" />
            </span>
            <span>
              İSG <strong className="font-extrabold">SAHA ASİSTANI</strong>
            </span>
          </Link>

          {/* Alt ince degrade üzerinde minimal editoryal başlık ve 3 alan göstergesi */}
          <div className="absolute inset-x-0 bottom-0 z-10 bg-gradient-to-t from-[#101c15]/92 via-[#101c15]/55 to-transparent pt-28 pb-7 px-7 xl:px-9">
            <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#f2c82d] mb-2">
              TESİS · ŞANTİYE · KKD DENETİMİ
            </p>
            <h2 className="font-serif text-[26px] xl:text-[32px] font-medium leading-[1.12] tracking-[-0.025em] text-[#fbf9f2] max-w-md">
              Sahadaki her bulgu, dakikalar içinde resmi rapora dönüşsün.
            </h2>
            <p className="mt-2.5 pt-2.5 border-t border-white/15 text-xs text-[#dbe2d9]">
              6331 sayılı Kanun · Fotoğraflı tespit · İmzaya hazır kurumsal PDF
            </p>
          </div>
        </div>
      </aside>

      {/* Sağ Editoryal Form Kolonu — Saha Defteri dokusuyla */}
      <main
        className="flex flex-col justify-between px-6 py-7 sm:px-12 lg:px-14 xl:px-20"
        style={{
          backgroundImage: 'radial-gradient(rgba(49, 74, 58, 0.11) 0.85px, transparent 0.85px)',
          backgroundSize: '20px 20px',
        }}
      >
        {/* Üst gezinti */}
        <div className="flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-full border border-[#d9d2c2] bg-[#fbf9f2]/85 backdrop-blur-xs px-3.5 py-1.5 text-xs font-medium text-[#444a40] hover:text-[#20271f] hover:bg-[#fbf9f2] transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Ana sayfa
          </Link>

          <span className="hidden lg:inline-flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-[#596151]">
            <span className="h-2 w-2 rounded-full bg-[#c9a520] ring-4 ring-[#eae0bd]" />
            ÜCRETSİZ BETA
          </span>

          <Link href="/" className="inline-flex items-center gap-2 text-xs tracking-wide text-[#20271f] lg:hidden">
            <span className="h-7 w-7 rounded-[50%_50%_4px_4px] bg-[#314a3a] text-[#faf8ef] flex items-center justify-center">
              <HardHat className="h-4 w-4" />
            </span>
            <span>
              İSG <strong className="font-extrabold">SAHA ASİSTANI</strong>
            </span>
          </Link>
        </div>

        <div className="mx-auto my-auto w-full max-w-[464px] py-4">
          <div className="flex flex-col lg:min-h-[620px] rounded-2xl border border-[#dcd4c3] bg-[#fbf9f2]/95 backdrop-blur-xs p-6 sm:p-8 shadow-[0_20px_50px_-24px_rgba(32,39,31,0.2)]">
            {showForgot ? (
              <div className="space-y-6">
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowForgot(false)
                      setForgotSent(false)
                      setForgotError(null)
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#405344] hover:text-[#20271f] transition-colors"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Giriş ekranına dön
                  </button>
                  <h1 className="font-serif text-[32px] font-medium leading-[1.08] tracking-[-0.03em] text-[#20271f]">
                    Şifrenizi <em className="not-italic font-semibold [box-shadow:inset_0_-7px_0_#f2c82d]">sıfırlayın</em>
                  </h1>
                  <p className="text-sm leading-relaxed text-[#5b5e53]">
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
                      <Label htmlFor="forgot-email" className="text-xs font-semibold text-[#343a31]">
                        E-posta Adresi
                      </Label>
                      <div className="relative">
                        <Mail className="absolute left-3.5 top-3.5 h-4 w-4 text-[#7b8075]" />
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
                          className="h-11 pl-10 rounded-lg bg-white border-[#d6cfc0] focus-visible:border-[#314a3a]"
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
                      className="h-11 w-full rounded-lg bg-[#314a3a] hover:bg-[#22382b] text-[#fbf9f2] font-medium"
                    >
                      {forgotLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                      Sıfırlama Bağlantısı Gönder
                    </Button>
                  </form>
                )}
              </div>
            ) : (
              <div className="flex flex-1 flex-col space-y-5">
                <div className="space-y-1.5">
                  <p className="font-mono text-[10px] font-bold uppercase tracking-[0.13em] text-[#596151]">
                    SAHA ÇALIŞMA ALANI
                  </p>
                  <h1 className="font-serif text-[30px] sm:text-[33px] font-medium leading-[1.08] tracking-[-0.03em] text-[#20271f]">
                    {activeTab === 'register' ? (
                      <>
                        Hesabınızı <em className="not-italic font-semibold [box-shadow:inset_0_-7px_0_#f2c82d]">oluşturun</em>
                      </>
                    ) : (
                      <>
                        Tekrar <em className="not-italic font-semibold [box-shadow:inset_0_-7px_0_#f2c82d]">hoş geldiniz</em>
                      </>
                    )}
                  </h1>
                  <p className="text-sm text-[#5b5e53]">
                    {activeTab === 'register'
                      ? 'Saha denetimlerinizi dakikalar içinde resmi rapora dönüştürün.'
                      : 'Denetim arşivinize ve çalışma alanınıza kaldığınız yerden devam edin.'}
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
                  <TabsList className="grid w-full grid-cols-2 h-11 p-1 mb-5 rounded-xl bg-[#efe9dc] border border-[#e0d9c9]">
                    <TabsTrigger
                      value="login"
                      className="rounded-lg text-sm font-medium text-[#5b5e53] data-[state=active]:bg-white data-[state=active]:text-[#20271f] data-[state=active]:shadow-xs"
                    >
                      Giriş Yap
                    </TabsTrigger>
                    <TabsTrigger
                      value="register"
                      className="rounded-lg text-sm font-medium text-[#5b5e53] data-[state=active]:bg-white data-[state=active]:text-[#20271f] data-[state=active]:shadow-xs"
                    >
                      Kayıt Ol
                    </TabsTrigger>
                  </TabsList>

                  <TabsContent value="login" className="space-y-4 mt-0">
                    <form method="post" noValidate onSubmit={(e) => handleAuth(e, 'login')} className="grid gap-4">
                      <div className="grid gap-1.5">
                        <Label htmlFor="login-email" className="text-xs font-semibold text-[#343a31]">
                          E-posta
                        </Label>
                        <div className="relative">
                          <Mail className="absolute left-3.5 top-3.5 h-4 w-4 text-[#7b8075]" />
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
                            className="h-11 pl-10 rounded-lg bg-white border-[#d6cfc0] focus-visible:border-[#314a3a]"
                            required
                            autoComplete="email"
                          />
                        </div>
                        {formErrors.email ? <p className="text-xs text-red-600">{formErrors.email}</p> : null}
                      </div>

                      <div className="grid gap-1.5">
                        <div className="flex items-center justify-between">
                          <Label htmlFor="login-password" className="text-xs font-semibold text-[#343a31]">
                            Şifre
                          </Label>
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
                          <Lock className="absolute left-3.5 top-3.5 h-4 w-4 text-[#7b8075]" />
                          <Input
                            id="login-password"
                            name="password"
                            type={showLoginPassword ? 'text' : 'password'}
                            value={loginPassword}
                            onChange={(e) => {
                              setLoginPassword(e.target.value)
                              if (formErrors.password) setFormErrors((prev) => ({ ...prev, password: undefined }))
                            }}
                            className="h-11 pl-10 pr-11 rounded-lg bg-white border-[#d6cfc0] focus-visible:border-[#314a3a]"
                            required
                            autoComplete="current-password"
                          />
                          <button
                            type="button"
                            onClick={() => setShowLoginPassword((prev) => !prev)}
                            className="absolute right-3 top-3 p-0.5 text-[#7b8075] hover:text-[#20271f]"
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
                        className="h-11 mt-1 w-full rounded-lg bg-[#314a3a] hover:bg-[#22382b] text-[#fbf9f2] font-medium shadow-xs"
                      >
                        {authLoading || !isHydrated ? (
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        ) : null}
                        {isHydrated ? 'Giriş Yap' : 'Hazırlanıyor…'}
                        {isHydrated && !authLoading ? <ArrowRight className="ml-2 h-4 w-4" /> : null}
                      </Button>
                    </form>
                  </TabsContent>

                  <TabsContent value="register" className="space-y-3.5 mt-0">
                    <form method="post" noValidate onSubmit={(e) => handleAuth(e, 'register')} className="grid gap-3">
                      <div className="grid gap-1.5">
                        <Label htmlFor="register-fullname" className="text-xs font-semibold text-[#343a31]">
                          Ad Soyad
                        </Label>
                        <div className="relative">
                          <User className="absolute left-3.5 top-3.5 h-4 w-4 text-[#7b8075]" />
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
                            className="h-10.5 pl-10 rounded-lg bg-white border-[#d6cfc0] focus-visible:border-[#314a3a]"
                            maxLength={80}
                            required
                            autoComplete="name"
                          />
                        </div>
                        {formErrors.fullName ? <p className="text-xs text-red-600">{formErrors.fullName}</p> : null}
                      </div>

                      <div className="grid gap-1.5">
                        <Label htmlFor="register-email" className="text-xs font-semibold text-[#343a31]">
                          E-posta
                        </Label>
                        <div className="relative">
                          <Mail className="absolute left-3.5 top-3.5 h-4 w-4 text-[#7b8075]" />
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
                            className="h-10.5 pl-10 rounded-lg bg-white border-[#d6cfc0] focus-visible:border-[#314a3a]"
                            required
                            autoComplete="email"
                          />
                        </div>
                        {formErrors.email ? <p className="text-xs text-red-600">{formErrors.email}</p> : null}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="grid gap-1.5">
                          <Label htmlFor="register-password" className="text-xs font-semibold text-[#343a31]">
                            Şifre
                          </Label>
                          <div className="relative">
                            <Lock className="absolute left-3 top-3 h-4 w-4 text-[#7b8075]" />
                            <Input
                              id="register-password"
                              name="password"
                              type={showRegisterPassword ? 'text' : 'password'}
                              value={registerPassword}
                              onChange={(e) => {
                                setRegisterPassword(e.target.value)
                                if (formErrors.password) setFormErrors((prev) => ({ ...prev, password: undefined }))
                              }}
                              className="h-10.5 pl-9 pr-9 rounded-lg bg-white border-[#d6cfc0] focus-visible:border-[#314a3a]"
                              required
                              minLength={6}
                              autoComplete="new-password"
                            />
                            <button
                              type="button"
                              onClick={() => setShowRegisterPassword((prev) => !prev)}
                              className="absolute right-2.5 top-2.5 p-0.5 text-[#7b8075] hover:text-[#20271f]"
                              aria-label={showRegisterPassword ? 'Şifreyi gizle' : 'Şifreyi göster'}
                            >
                              {showRegisterPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                            </button>
                          </div>
                          {formErrors.password ? <p className="text-xs text-red-600">{formErrors.password}</p> : null}
                        </div>

                        <div className="grid gap-1.5">
                          <Label htmlFor="register-confirm-password" className="text-xs font-semibold text-[#343a31]">
                            Şifre (Tekrar)
                          </Label>
                          <div className="relative">
                            <Lock className="absolute left-3 top-3 h-4 w-4 text-[#7b8075]" />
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
                              className="h-10.5 pl-9 pr-9 rounded-lg bg-white border-[#d6cfc0] focus-visible:border-[#314a3a]"
                              required
                              minLength={6}
                              autoComplete="new-password"
                            />
                            <button
                              type="button"
                              onClick={() => setShowRegisterConfirm((prev) => !prev)}
                              className="absolute right-2.5 top-2.5 p-0.5 text-[#7b8075] hover:text-[#20271f]"
                              aria-label={showRegisterConfirm ? 'Şifreyi gizle' : 'Şifreyi göster'}
                            >
                              {showRegisterConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                            </button>
                          </div>
                          {formErrors.confirmPassword ? (
                            <p className="text-xs text-red-600">{formErrors.confirmPassword}</p>
                          ) : null}
                        </div>
                      </div>

                      {/* Canlı şifre kriterleri */}
                      <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs">
                        <span
                          className={`inline-flex items-center gap-1.5 ${
                            passwordHasMinLength ? 'text-emerald-700 font-medium' : 'text-[#6c7064]'
                          }`}
                        >
                          {passwordHasMinLength ? (
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                          ) : (
                            <Circle className="h-3.5 w-3.5 text-[#a9a79b] shrink-0" />
                          )}
                          En az 6 karakter
                        </span>
                        <span
                          className={`inline-flex items-center gap-1.5 ${
                            passwordsMatch ? 'text-emerald-700 font-medium' : 'text-[#6c7064]'
                          }`}
                        >
                          {passwordsMatch ? (
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                          ) : (
                            <Circle className="h-3.5 w-3.5 text-[#a9a79b] shrink-0" />
                          )}
                          Şifreler eşleşiyor
                        </span>
                      </div>

                      <Button
                        type="submit"
                        disabled={!isHydrated || authLoading || oauthLoading}
                        className="h-11 mt-0.5 w-full rounded-lg bg-[#314a3a] hover:bg-[#22382b] text-[#fbf9f2] font-medium shadow-xs"
                      >
                        {authLoading || !isHydrated ? (
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        ) : null}
                        {isHydrated ? 'Ücretsiz Hesap Oluştur' : 'Hazırlanıyor…'}
                        {isHydrated && !authLoading ? <ArrowRight className="ml-2 h-4 w-4" /> : null}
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

                <div className="mt-auto pt-3 space-y-4">
                  <div className="relative">
                    <div className="absolute inset-0 flex items-center">
                      <span className="w-full border-t border-[#e2dccd]" />
                    </div>
                    <div className="relative flex justify-center text-[11px] uppercase tracking-wider">
                      <span className="bg-[#fbf9f2] px-3 text-[#7a7d71]">veya</span>
                    </div>
                  </div>

                  <Button
                    variant="outline"
                    type="button"
                    disabled={!isHydrated || authLoading || oauthLoading}
                    onClick={handleGoogleLogin}
                    className="h-11 w-full rounded-lg bg-white border-[#d6cfc0] hover:bg-[#f5f1e7] text-[#20271f] font-medium"
                  >
                    {oauthLoading ? (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    ) : (
                      <svg className="mr-2 h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                        <path
                          d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                          fill="#4285F4"
                        />
                        <path
                          d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                          fill="#34A853"
                        />
                        <path
                          d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                          fill="#FBBC05"
                        />
                        <path
                          d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                          fill="#EA4335"
                        />
                      </svg>
                    )}
                    Google ile devam et
                  </Button>
                </div>
              </div>
            )}
          </div>
        </div>

        <p className="text-center text-xs leading-5 text-[#6b6f63]">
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
