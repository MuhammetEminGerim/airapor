import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase-server'
import { isValidUuid } from '@/lib/security'

export async function DELETE(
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
        { error: 'Geçersiz şablon kimliği.' },
        { status: 400 }
      )
    }

    const { data: deleted, error } = await supabase
      .from('templates')
      .delete()
      .eq('id', id)
      .eq('user_id', user.id)
      .select('id')
      .maybeSingle()

    if (error) throw error
    if (!deleted) {
      return NextResponse.json(
        { error: 'Şablon bulunamadı veya silme yetkiniz yok.' },
        { status: 404 }
      )
    }

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('Template DELETE Error:', error)
    return NextResponse.json(
      { error: 'Şablon silinirken bir hata oluştu.' },
      { status: 500 }
    )
  }
}
