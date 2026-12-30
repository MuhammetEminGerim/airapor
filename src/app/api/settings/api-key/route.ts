import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase-server'
import { encryptSecret } from '@/lib/secrets'

export async function POST(req: NextRequest) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Oturum açmanız gerekiyor.' }, { status: 401 })
    }

    let body: { apiKey?: unknown }
    try {
      body = await req.json()
    } catch {
      return NextResponse.json({ error: 'Geçersiz istek gövdesi.' }, { status: 400 })
    }

    const { apiKey } = body
    if (typeof apiKey !== 'string') {
      return NextResponse.json({ error: 'Geçersiz API anahtarı.' }, { status: 400 })
    }

    const trimmed = apiKey.trim()
    if (trimmed && (!trimmed.startsWith('AIza') || trimmed.length < 25 || trimmed.length > 120 || /\s/.test(trimmed))) {
      return NextResponse.json(
        { error: 'Geçerli bir Gemini API anahtarı girin ("AIza..." ile başlamalıdır).' },
        { status: 400 }
      )
    }

    const encryptedValue = trimmed ? encryptSecret(trimmed) : null
    const updatedAt = new Date().toISOString()

    const { data: updatedProfile, error: updateError } = await supabase
      .from('profiles')
      .update({
        gemini_api_key: encryptedValue,
        updated_at: updatedAt,
      })
      .eq('id', user.id)
      .select('id')
      .maybeSingle()

    let error = updateError
    if (!error && !updatedProfile) {
      const insertRes = await supabase.from('profiles').insert({
        id: user.id,
        gemini_api_key: encryptedValue,
        updated_at: updatedAt,
      })
      error = insertRes.error
    }

    if (error) {
      throw error
    }

    return NextResponse.json({ success: true, hasApiKey: Boolean(encryptedValue) })
  } catch (error) {
    console.error('API Key update error:', error)
    return NextResponse.json(
      { error: 'API anahtarı güncellenemedi.' },
      { status: 500 }
    )
  }
}

