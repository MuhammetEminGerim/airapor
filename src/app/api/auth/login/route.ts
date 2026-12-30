import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { checkRateLimit } from '@/lib/rate-limit'
import { getClientIp } from '@/lib/security'

function mapAuthErrorMessage(message: string, status?: number): { message: string; status: number } {
  const normalized = message.toLowerCase()
  if (normalized.includes('invalid login credentials')) {
    return { message: 'E-posta veya şifre hatalı.', status: 401 }
  }
  if (normalized.includes('email not confirmed')) {
    return { message: 'E-posta adresinizi henüz doğrulamadınız. Lütfen gelen kutunuzu kontrol edin.', status: 401 }
  }
  if (status === 429 || normalized.includes('rate limit') || normalized.includes('too many requests')) {
    return { message: 'Çok fazla giriş denemesi yapıldı. Lütfen birkaç dakika sonra tekrar deneyin.', status: 429 }
  }
  return { message: 'Giriş yapılamadı. Bilgilerinizi kontrol edip tekrar deneyin.', status: 401 }
}

export async function POST(request: NextRequest) {
  const ip = getClientIp(request)
  const limitResult = await checkRateLimit(`login:${ip}`, 10, 60 * 1000)
  if (!limitResult.success) {
    const retryAfter = limitResult.reset
      ? Math.max(1, Math.ceil((limitResult.reset - Date.now()) / 1000))
      : 60
    return NextResponse.json(
      { error: 'Çok fazla giriş denemesi. Lütfen bir dakika sonra tekrar deneyin.' },
      { status: 429, headers: { 'Retry-After': String(retryAfter) } }
    )
  }

  let credentials: { email?: unknown; password?: unknown }

  try {
    credentials = await request.json()
  } catch {
    return NextResponse.json({ error: 'Giriş bilgileri okunamadı.' }, { status: 400 })
  }

  const email = typeof credentials.email === 'string' ? credentials.email.trim() : ''
  const password = typeof credentials.password === 'string' ? credentials.password : ''

  if (!email || !password) {
    return NextResponse.json({ error: 'E-posta ve şifre alanları zorunludur.' }, { status: 400 })
  }

  if (email.length > 254 || password.length > 256) {
    return NextResponse.json({ error: 'E-posta veya şifre uzunluğu geçersiz.' }, { status: 400 })
  }

  let response = NextResponse.json({ ok: true })
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          response = NextResponse.json({ ok: true })
          cookiesToSet.forEach(({ name, value, options }) => {
            response.cookies.set(name, value, options)
          })
        },
      },
    },
  )

  const { data, error } = await supabase.auth.signInWithPassword({ email, password })

  if (error) {
    const mapped = mapAuthErrorMessage(error.message, error.status)
    return NextResponse.json({ error: mapped.message }, { status: mapped.status })
  }

  if (!data.session) {
    return NextResponse.json({ error: 'Oturum açılamadı. Lütfen tekrar deneyin.' }, { status: 401 })
  }

  return response
}
