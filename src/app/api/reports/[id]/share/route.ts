import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase-server'
import { randomUUID } from 'crypto'
import { isValidUuid } from '@/lib/security'

const SHARE_LINK_TTL_DAYS = 7

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json(
        { error: 'Oturum açmanız gerekiyor.' },
        { status: 401 }
      )
    }

    const { id } = await params
    if (!isValidUuid(id)) {
      return NextResponse.json(
        { error: 'Geçersiz rapor kimliği.' },
        { status: 400 }
      )
    }

    let body: { action?: unknown }
    try {
      body = await req.json()
    } catch {
      return NextResponse.json(
        { error: 'Geçersiz istek gövdesi.' },
        { status: 400 }
      )
    }

    const { action } = body // 'enable' or 'disable'
    const shouldEnable = action === 'enable'
    const shouldDisable = action === 'disable'

    if (!shouldEnable && !shouldDisable) {
      return NextResponse.json(
        { error: 'Geçersiz paylaşım aksiyonu.' },
        { status: 400 }
      )
    }

    if (shouldEnable) {
      const newShareToken = randomUUID()
      const shareExpiresAt = new Date(Date.now() + SHARE_LINK_TTL_DAYS * 24 * 60 * 60 * 1000).toISOString()
      const { data, error } = await supabase
        .from('reports')
        .update({ is_public: true, share_token: newShareToken, share_expires_at: shareExpiresAt })
        .eq('id', id)
        .eq('user_id', user.id)
        .select('share_token, share_expires_at')
        .maybeSingle()

      if (error) throw error
      if (!data) {
        return NextResponse.json(
          { error: 'Rapor bulunamadı veya bu işlem için yetkiniz yok.' },
          { status: 404 }
        )
      }

      return NextResponse.json({
        success: true,
        share_token: data.share_token,
        share_expires_at: data.share_expires_at,
        ttl_days: SHARE_LINK_TTL_DAYS,
      })
    } else {
      // Rotate token on disable so previously shared links are revoked.
      const newShareToken = randomUUID()
      const { data, error } = await supabase
        .from('reports')
        .update({ is_public: false, share_token: newShareToken, share_expires_at: null })
        .eq('id', id)
        .eq('user_id', user.id)
        .select('id')
        .maybeSingle()

      if (error) throw error
      if (!data) {
        return NextResponse.json(
          { error: 'Rapor bulunamadı veya bu işlem için yetkiniz yok.' },
          { status: 404 }
        )
      }

      return NextResponse.json({ success: true })
    }
  } catch (error) {
    console.error('Share Action Error:', error)
    return NextResponse.json(
      { error: 'Paylaşım ayarları güncellenirken hata oluştu.' },
      { status: 500 }
    )
  }
}
