import { NextRequest, NextResponse } from 'next/server';

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const q = searchParams.get('q');
  const lat = searchParams.get('lat');
  const lon = searchParams.get('lon');

  const apiKey = process.env.OPENWEATHER_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ error: 'API key is not configured' }, { status: 500 });
  }

  try {
    // If lat and lon are provided, perform reverse geocoding to resolve address
    if (lat && lon) {
      const response = await fetch(
        `https://api.openweathermap.org/geo/1.0/reverse?lat=${lat}&lon=${lon}&limit=1&appid=${apiKey}`
      );
      if (!response.ok) {
        return NextResponse.json({ error: 'Failed to fetch reverse geocoding data' }, { status: response.status });
      }
      const data = await response.json();
      return NextResponse.json(data);
    }

    // Otherwise, perform direct geocoding
    if (!q) {
      return NextResponse.json({ error: 'Query parameter "q" or both "lat" and "lon" are required' }, { status: 400 });
    }

    const response = await fetch(
      `https://api.openweathermap.org/geo/1.0/direct?q=${encodeURIComponent(q)}&limit=5&appid=${apiKey}`
    );

    if (!response.ok) {
      return NextResponse.json({ error: 'Failed to fetch geocoding data' }, { status: response.status });
    }

    const data = await response.json();
    return NextResponse.json(data);
  } catch (error) {
    console.error('Geocoding error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
