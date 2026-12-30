import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase-server'

export async function GET() {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) {
        return NextResponse.json(
            { error: 'Oturum açmanız gerekiyor.' },
            { status: 401 }
        )
    }

    const { data: templates, error } = await supabase
        .from('templates')
        .select('id, name, system_prompt, icon, created_at')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })

    if (error) throw error

    return NextResponse.json({ templates })
  } catch (error) {
    console.error('Templates GET Error:', error)
    return NextResponse.json(
      { error: 'Şablonlar getirilirken bir hata oluştu.' },
      { status: 500 }
    )
  }
}

export async function POST(req: NextRequest) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) {
        return NextResponse.json(
            { error: 'Oturum açmanız gerekiyor.' },
            { status: 401 }
        )
    }

    let body: { name?: unknown; system_prompt?: unknown; icon?: unknown }
    try {
      body = await req.json()
    } catch {
      return NextResponse.json(
        { error: 'Geçersiz istek gövdesi.' },
        { status: 400 }
      )
    }

    const name = typeof body.name === 'string' ? body.name.trim() : ''
    const systemPrompt = typeof body.system_prompt === 'string' ? body.system_prompt.trim() : ''
    const icon = typeof body.icon === 'string' && body.icon.trim() ? body.icon.trim().slice(0, 16) : '🤖'

    if (name.length < 2 || name.length > 100 || systemPrompt.length < 10 || systemPrompt.length > 4000) {
      return NextResponse.json(
        { error: 'Şablon adı 2-100 karakter, sistem talimatı 10-4000 karakter arasında olmalıdır.' },
        { status: 400 }
      )
    }

    const { data, error } = await supabase
      .from('templates')
      .insert({
        user_id: user.id,
        name,
        system_prompt: systemPrompt,
        icon,
      })
      .select('id, name, system_prompt, icon, created_at')
      .single()

    if (error) throw error

    return NextResponse.json({ template: data })
  } catch (error) {
    console.error('Templates POST Error:', error)
    return NextResponse.json(
      { error: 'Şablon oluşturulurken bir hata oluştu.' },
      { status: 500 }
    )
  }
}
