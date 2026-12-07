import { NextResponse } from 'next/server';
import { getOpenApiSpec } from '@/lib/openapi';

export async function GET(request: Request) {
  const { origin } = new URL(request.url);
  const spec = getOpenApiSpec(origin);

  return NextResponse.json(spec, {
    status: 200,
    headers: {
      'Cache-Control': 'public, max-age=60',
    },
  });
}