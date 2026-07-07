import { NextRequest, NextResponse } from 'next/server';

interface WeatherBrief {
  icon: string;
  description: string;
  main: string;
}

interface HourlyForecastInput {
  dt: number;
  temp: number;
  weather?: WeatherBrief[];
  pop?: number;
}

interface DailyForecastInput {
  dt: number;
  temp?: {
    min?: number;
    max?: number;
  };
  weather?: WeatherBrief[];
  pop?: number;
}

interface ForecastItemInput {
  dt: number;
  main?: {
    temp: number;
    temp_min?: number;
    temp_max?: number;
  };
  weather?: WeatherBrief[];
  pop?: number;
}

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const lat = searchParams.get('lat');
  const lon = searchParams.get('lon');
  const units = searchParams.get('units') || 'metric';

  if (!lat || !lon) {
    return NextResponse.json({ error: 'Latitude (lat) and Longitude (lon) are required' }, { status: 400 });
  }

  const apiKey = process.env.OPENWEATHER_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ error: 'API key is not configured' }, { status: 500 });
  }

  // Attempt 1: One Call API 4.0
  try {
    const currentUrl = `https://api.openweathermap.org/data/4.0/onecall/current?lat=${lat}&lon=${lon}&units=${units}&appid=${apiKey}`;
    const hourlyUrl = `https://api.openweathermap.org/data/4.0/onecall/timeline/1h?lat=${lat}&lon=${lon}&units=${units}&appid=${apiKey}`;
    const dailyUrl = `https://api.openweathermap.org/data/4.0/onecall/timeline/1day?lat=${lat}&lon=${lon}&units=${units}&appid=${apiKey}`;

    const [currentRes, hourlyRes, dailyRes] = await Promise.all([
      fetch(currentUrl),
      fetch(hourlyUrl),
      fetch(dailyUrl)
    ]);

    if (!currentRes.ok || !hourlyRes.ok || !dailyRes.ok) {
      console.warn('One Call 4.0 failed or not available for this key. Trying One Call 3.0...');
      return await fetchOneCall3(lat, lon, units, apiKey);
    }

    const currentData = await currentRes.json();
    const hourlyData = await hourlyRes.json();
    const dailyData = await dailyRes.json();

    const currentInfo = currentData.data?.[0] || {};
    
    // Fetch alert details if present
    let alertsDetails: unknown[] = [];
    if (currentInfo.alerts && Array.isArray(currentInfo.alerts) && currentInfo.alerts.length > 0) {
      try {
        const alertFetches = currentInfo.alerts.map((alertId: string) =>
          fetch(`https://api.openweathermap.org/data/4.0/onecall/alert/${alertId}?appid=${apiKey}`).then(r => r.ok ? r.json() : null)
        );
        const resolvedAlerts = await Promise.all(alertFetches);
        alertsDetails = resolvedAlerts.filter(Boolean);
      } catch (err) {
        console.error('Error fetching alerts:', err);
      }
    }

    return NextResponse.json({
      source: 'One Call 4.0',
      timezone: currentData.timezone || hourlyData.timezone || dailyData.timezone || '',
      timezone_offset: currentData.timezone_offset || hourlyData.timezone_offset || dailyData.timezone_offset || 0,
      current: {
        dt: currentInfo.dt,
        sunrise: currentInfo.sunrise,
        sunset: currentInfo.sunset,
        temp: currentInfo.temp,
        feels_like: currentInfo.feels_like,
        humidity: currentInfo.humidity,
        wind_speed: currentInfo.wind_speed,
        wind_deg: currentInfo.wind_deg,
        uvi: currentInfo.uvi,
        visibility: currentInfo.visibility,
        clouds: currentInfo.clouds,
        description: currentInfo.weather?.[0]?.description || '',
        icon: currentInfo.weather?.[0]?.icon || '',
        main: currentInfo.weather?.[0]?.main || ''
      },
      hourly: (hourlyData.data || []).map((h: HourlyForecastInput) => ({
        dt: h.dt,
        temp: h.temp,
        icon: h.weather?.[0]?.icon || '',
        description: h.weather?.[0]?.description || '',
        pop: h.pop || 0
      })),
      daily: (dailyData.data || []).map((d: DailyForecastInput) => ({
        dt: d.dt,
        temp: {
          min: d.temp?.min,
          max: d.temp?.max
        },
        icon: d.weather?.[0]?.icon || '',
        description: d.weather?.[0]?.description || '',
        pop: d.pop || 0
      })),
      alerts: alertsDetails
    });
  } catch (error) {
    console.warn('Exception with One Call 4.0. Trying One Call 3.0:', error);
    return await fetchOneCall3(lat, lon, units, apiKey);
  }
}

// Attempt 2: One Call 3.0 API
async function fetchOneCall3(lat: string, lon: string, units: string, apiKey: string) {
  try {
    const oneCall3Url = `https://api.openweathermap.org/data/3.0/onecall?lat=${lat}&lon=${lon}&units=${units}&exclude=minutely&appid=${apiKey}`;
    const response = await fetch(oneCall3Url);

    if (!response.ok) {
      console.warn('One Call 3.0 failed or not available for this key. Trying Free API 2.5 fallback...');
      return await fetchFree2_5(lat, lon, units, apiKey);
    }

    const data = await response.json();

    return NextResponse.json({
      source: 'One Call 3.0',
      timezone: data.timezone || '',
      timezone_offset: data.timezone_offset || 0,
      current: {
        dt: data.current?.dt,
        sunrise: data.current?.sunrise,
        sunset: data.current?.sunset,
        temp: data.current?.temp,
        feels_like: data.current?.feels_like,
        humidity: data.current?.humidity,
        wind_speed: data.current?.wind_speed,
        wind_deg: data.current?.wind_deg,
        uvi: data.current?.uvi,
        visibility: data.current?.visibility,
        clouds: data.current?.clouds,
        description: data.current?.weather?.[0]?.description || '',
        icon: data.current?.weather?.[0]?.icon || '',
        main: data.current?.weather?.[0]?.main || ''
      },
      hourly: (data.hourly || []).slice(0, 24).map((h: HourlyForecastInput) => ({
        dt: h.dt,
        temp: h.temp,
        icon: h.weather?.[0]?.icon || '',
        description: h.weather?.[0]?.description || '',
        pop: h.pop || 0
      })),
      daily: (data.daily || []).slice(0, 7).map((d: DailyForecastInput) => ({
        dt: d.dt,
        temp: {
          min: d.temp?.min,
          max: d.temp?.max
        },
        icon: d.weather?.[0]?.icon || '',
        description: d.weather?.[0]?.description || '',
        pop: d.pop || 0
      })),
      alerts: data.alerts || []
    });
  } catch (error) {
    console.warn('Exception with One Call 3.0. Trying Free API 2.5 fallback:', error);
    return await fetchFree2_5(lat, lon, units, apiKey);
  }
}

// Attempt 3: Free APIs 2.5 (Current + 5-Day/3-Hour Forecast)
async function fetchFree2_5(lat: string, lon: string, units: string, apiKey: string) {
  try {
    const currentUrl = `https://api.openweathermap.org/data/2.5/weather?lat=${lat}&lon=${lon}&units=${units}&appid=${apiKey}`;
    const forecastUrl = `https://api.openweathermap.org/data/2.5/forecast?lat=${lat}&lon=${lon}&units=${units}&appid=${apiKey}`;

    const [currentRes, forecastRes] = await Promise.all([
      fetch(currentUrl),
      fetch(forecastUrl)
    ]);

    if (!currentRes.ok || !forecastRes.ok) {
      const errStatus = !currentRes.ok ? currentRes.status : forecastRes.status;
      const errData = !currentRes.ok ? await currentRes.json().catch(() => ({})) : await forecastRes.json().catch(() => ({}));
      return NextResponse.json({
        error: errData.message || 'Unauthorized or failed OpenWeather API access.',
        details: 'Ensure your API key is fully activated (takes up to 2 hours) and correct.'
      }, { status: errStatus });
    }

    const currentData = await currentRes.json();
    const forecastData = await forecastRes.json();

    // Map hourly forecast (next 24h is 8 records of 3-hour periods)
    const hourlyList = (forecastData.list || []).slice(0, 8).map((h: ForecastItemInput) => ({
      dt: h.dt,
      temp: h.main?.temp || 0,
      icon: h.weather?.[0]?.icon || '',
      description: h.weather?.[0]?.description || '',
      pop: h.pop || 0
    }));

    // Group 3-hour forecast blocks into daily intervals
    const dailyList = buildDailyFromForecast(forecastData.list);

    return NextResponse.json({
      source: 'Free Weather API 2.5',
      timezone: currentData.name || 'UTC',
      timezone_offset: currentData.timezone || 0,
      current: {
        dt: currentData.dt,
        sunrise: currentData.sys?.sunrise,
        sunset: currentData.sys?.sunset,
        temp: currentData.main?.temp,
        feels_like: currentData.main?.feels_like,
        humidity: currentData.main?.humidity,
        wind_speed: currentData.wind?.speed,
        wind_deg: currentData.wind?.deg,
        uvi: 0, // Not available in 2.5
        visibility: currentData.visibility,
        clouds: currentData.clouds?.all || 0,
        description: currentData.weather?.[0]?.description || '',
        icon: currentData.weather?.[0]?.icon || '',
        main: currentData.weather?.[0]?.main || ''
      },
      hourly: hourlyList,
      daily: dailyList,
      alerts: [] // Not available in 2.5
    });
  } catch (error) {
    console.error('Free 2.5 API error:', error);
    return NextResponse.json({ error: 'Internal server error fetching fallback weather' }, { status: 500 });
  }
}

// Helpers for restructuring 3-hour forecasts into daily formats
function buildDailyFromForecast(list: ForecastItemInput[]): Array<{
  dt: number;
  temp: { min: number; max: number };
  icon: string;
  description: string;
  pop: number;
}> {
  const daysMap: Record<string, {
    dt: number;
    temps: number[];
    icons: string[];
    descriptions: string[];
    pops: number[];
  }> = {};

  (list || []).forEach((item) => {
    const dateStr = new Date(item.dt * 1000).toISOString().split('T')[0];
    if (!daysMap[dateStr]) {
      daysMap[dateStr] = {
        dt: item.dt,
        temps: [],
        icons: [],
        descriptions: [],
        pops: []
      };
    }
    if (item.main?.temp !== undefined) daysMap[dateStr].temps.push(item.main.temp);
    if (item.weather?.[0]?.icon) daysMap[dateStr].icons.push(item.weather[0].icon);
    if (item.weather?.[0]?.description) daysMap[dateStr].descriptions.push(item.weather[0].description);
    if (typeof item.pop === 'number') daysMap[dateStr].pops.push(item.pop);
  });

  return Object.keys(daysMap).slice(0, 7).map((dateStr) => {
    const dayData = daysMap[dateStr];
    const temps = dayData.temps;
    const minTemp = temps.length > 0 ? Math.min(...temps) : 0;
    const maxTemp = temps.length > 0 ? Math.max(...temps) : 0;
    
    const dominantIcon = getMostFrequent(dayData.icons) || '01d';
    const dominantDesc = getMostFrequent(dayData.descriptions) || '';
    const maxPop = dayData.pops.length > 0 ? Math.max(...dayData.pops) : 0;

    return {
      dt: dayData.dt,
      temp: {
        min: minTemp,
        max: maxTemp
      },
      icon: dominantIcon,
      description: dominantDesc,
      pop: maxPop
    };
  });
}

function getMostFrequent(arr: string[]): string | null {
  if (arr.length === 0) return null;
  const modeMap: Record<string, number> = {};
  let maxEl = arr[0], maxCount = 1;
  for (let i = 0; i < arr.length; i++) {
    const el = arr[i];
    if (modeMap[el] == null) modeMap[el] = 1;
    else modeMap[el]++;
    if (modeMap[el] > maxCount) {
      maxEl = el;
      maxCount = modeMap[el];
    }
  }
  return maxEl;
}
