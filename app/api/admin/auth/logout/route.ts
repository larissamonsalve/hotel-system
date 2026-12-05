import { NextResponse } from 'next/server';
import { ADMIN_COOKIE_NAME } from '@/lib/admin-auth';

export async function POST(request: Request) {
  const origin = request.headers.get('origin');
  const host =
    request.headers.get('x-forwarded-host') || request.headers.get('host');

  if (process.env.NODE_ENV === 'production' && origin && host) {
    try {
      if (new URL(origin).host !== host) {
        return NextResponse.json({ error: 'Não autorizado.' }, { status: 403 });
      }
    } catch {
      return NextResponse.json({ error: 'Não autorizado.' }, { status: 403 });
    }
  }

  const response = NextResponse.json(
    { success: true },
    {
      headers: {
        'Cache-Control': 'no-store, no-cache, must-revalidate',
      },
    }
  );

  response.cookies.set(ADMIN_COOKIE_NAME, '', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
    expires: new Date(0),
  });

  return response;
}