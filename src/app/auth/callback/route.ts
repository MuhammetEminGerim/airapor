import { NextResponse } from 'next/server'
import type { EmailOtpType } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase-server'
import { resolveSafeRedirectOrigin, sanitizeRedirectPath } from '@/lib/security'

const VALID_OTP_TYPES = new Set<EmailOtpType>([
  'signup',
  'invite',
  'magiclink',
  'recovery',
  'email_change',
  'email',
])

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const code = searchParams.get('code')
  const tokenHash = searchParams.get('token_hash')
  const rawType = searchParams.get('type')
  const safeNext = sanitizeRedirectPath(searchParams.get('next'), '/dashboard')
  const safeOrigin = resolveSafeRedirectOrigin(request)

  if (code) {
    const supabase = await createClient()
    const { error } = await supabase.auth.exchangeCodeForSession(code)
    if (!error) {
      return NextResponse.redirect(`${safeOrigin}${safeNext}`)
    }
  }

  if (tokenHash && rawType && VALID_OTP_TYPES.has(rawType as EmailOtpType)) {
    const supabase = await createClient()
    const { error } = await supabase.auth.verifyOtp({
      type: rawType as EmailOtpType,
      token_hash: tokenHash,
    })
    if (!error) {
      const target = rawType === 'recovery' && !searchParams.get('next') ? '/reset-password' : safeNext
      return NextResponse.redirect(`${safeOrigin}${target}`)
    }
  }

  // return the user to an error page with instructions
  return NextResponse.redirect(`${safeOrigin}/auth/auth-code-error`)
}
