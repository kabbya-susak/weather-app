'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { 
  Search, 
  MapPin, 
  Wind, 
  Droplets, 
  Sun, 
  Eye, 
  AlertTriangle, 
  Compass, 
  Loader2, 
  CloudRain, 
  Cloud, 
  CloudSnow, 
  CloudLightning, 
  CloudFog, 
  CloudSun, 
  CloudMoon, 
  Moon, 
  RefreshCw 
} from 'lucide-react';
import styles from './weather.module.css';

interface GeocodeLocation {
  name: string;
  lat: number;
  lon: number;
  country: string;
  state?: string;
}

interface WeatherData {
  source: string;
  timezone?: string;
  timezone_offset?: number;
  current: {
    dt: number;
    sunrise?: number;
    sunset?: number;
    temp: number;
    feels_like: number;
    humidity: number;
    wind_speed: number;
    wind_deg: number;
    uvi: number;
    visibility: number;
    clouds: number;
    description: string;
    icon: string;
    main: string;
  };
  hourly: Array<{
    dt: number;
    temp: number;
    icon: string;
    description: string;
    pop: number;
  }>;
  daily: Array<{
    dt: number;
    temp: {
      min: number;
      max: number;
    };
    icon: string;
    description: string;
    pop: number;
  }>;
  alerts: Array<{
    id: string;
    sender_name: string;
    event: string;
    start: number;
    end: number;
    description: string;
  }>;
}

export default function Home() {
  const [searchQuery, setSearchQuery] = useState('');
  const [suggestions, setSuggestions] = useState<GeocodeLocation[]>([]);
  const [weatherData, setWeatherData] = useState<WeatherData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [currentCity, setCurrentCity] = useState('');
  const [units, setUnits] = useState<'metric' | 'imperial'>('metric');
  const [lastCoords, setLastCoords] = useState<{ lat: number; lon: number } | null>(null);
  const [showDropdown, setShowDropdown] = useState(false);

  const dropdownRef = useRef<HTMLDivElement>(null);

  // Fetch weather data for specific coordinates
  const fetchWeather = useCallback(async (lat: number, lon: number, cityName: string, unitsOverride?: 'metric' | 'imperial') => {
    setIsLoading(true);
    setError(null);
    const activeUnits = unitsOverride || units;
    try {
      const res = await fetch(`/api/weather?lat=${lat}&lon=${lon}&units=${activeUnits}`);
      if (!res.ok) {
        throw new Error('Failed to retrieve weather records.');
      }
      const data: WeatherData = await res.json();
      setWeatherData(data);
      setCurrentCity(cityName);
      setLastCoords({ lat, lon });
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'An error occurred while loading weather data.';
      setError(errMsg);
    } finally {
      setIsLoading(false);
    }
  }, [units]);

  // Request browser geolocation to load local weather
  const handleUseGeolocation = useCallback(() => {
    setIsLoading(true);
    setError(null);

    if (typeof window !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        async (position) => {
          const { latitude, longitude } = position.coords;
          let resolvedCity = 'Your Location';
          try {
            const res = await fetch(`/api/geocode?lat=${latitude}&lon=${longitude}`);
            if (res.ok) {
              const data = await res.json();
              if (data && data.length > 0) {
                const loc = data[0];
                resolvedCity = `${loc.name}${loc.state ? ', ' + loc.state : ''}, ${loc.country}`;
              }
            }
          } catch (err) {
            console.error('Error reverse geocoding GPS coordinates:', err);
          }
          fetchWeather(latitude, longitude, resolvedCity);
        },
        (geoError) => {
          console.warn('Geolocation failed or denied, loading fallback London:', geoError);
          fetchWeather(51.5074, -0.1278, 'London, United Kingdom');
        },
        { timeout: 10000 }
      );
    } else {
      console.warn('Geolocation not supported, loading fallback London');
      fetchWeather(51.5074, -0.1278, 'London, United Kingdom');
    }
  }, [fetchWeather]);

  // Initial load: Geolocation lookup on mount (deferred to prevent synchronous setState lint warning)
  useEffect(() => {
    const deferTimer = setTimeout(() => {
      handleUseGeolocation();
    }, 0);
    
    // Setup click outside listener for search suggestions dropdown
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setShowDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    
    return () => {
      clearTimeout(deferTimer);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [handleUseGeolocation]);

  // Debounced search geocoding search
  useEffect(() => {
    if (searchQuery.trim().length < 3) {
      return;
    }

    const delayDebounce = setTimeout(async () => {
      try {
        const res = await fetch(`/api/geocode?q=${encodeURIComponent(searchQuery)}`);
        if (res.ok) {
          const data: GeocodeLocation[] = await res.json();
          setSuggestions(data);
          setShowDropdown(true);
        }
      } catch (err) {
        console.error('Error fetching suggestions:', err);
      }
    }, 450);

    return () => clearTimeout(delayDebounce);
  }, [searchQuery]);

  // Handle unit switcher click (fetches immediately with updated unit)
  const handleUnitToggle = () => {
    const nextUnits = units === 'metric' ? 'imperial' : 'metric';
    setUnits(nextUnits);
    if (lastCoords) {
      fetchWeather(lastCoords.lat, lastCoords.lon, currentCity, nextUnits);
    }
  };

  // Safe search query change
  const handleSearchQueryChange = (val: string) => {
    setSearchQuery(val);
    if (val.trim().length < 3) {
      setSuggestions([]);
      setShowDropdown(false);
    }
  };

  const handleSelectSuggestion = (loc: GeocodeLocation) => {
    const cityName = `${loc.name}, ${loc.state ? loc.state + ', ' : ''}${loc.country}`;
    fetchWeather(loc.lat, loc.lon, cityName);
    setSearchQuery('');
    setSuggestions([]);
    setShowDropdown(false);
  };

  const handleSearchSubmit = async () => {
    if (!searchQuery.trim()) return;

    setIsLoading(true);
    setError(null);
    setShowDropdown(false);

    try {
      const res = await fetch(`/api/geocode?q=${encodeURIComponent(searchQuery)}`);
      if (!res.ok) {
        throw new Error('Failed to resolve search query.');
      }
      const data: GeocodeLocation[] = await res.json();
      if (data && data.length > 0) {
        const loc = data[0];
        const cityName = `${loc.name}, ${loc.state ? loc.state + ', ' : ''}${loc.country}`;
        await fetchWeather(loc.lat, loc.lon, cityName);
        setSearchQuery('');
        setSuggestions([]);
      } else {
        throw new Error('No coordinates found for the requested location.');
      }
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'An error occurred while geocoding.';
      setError(errMsg);
    } finally {
      setIsLoading(false);
    }
  };

  // Maps OpenWeather API conditions to beautiful lucide icons
  const getWeatherIcon = (iconCode: string, sizeClass = 24) => {
    const isNight = iconCode.endsWith('n');
    const prefix = iconCode.substring(0, 2);

    switch (prefix) {
      case '01': // Clear
        return isNight ? <Moon size={sizeClass} /> : <Sun size={sizeClass} />;
      case '02': // Few clouds
        return isNight ? <CloudMoon size={sizeClass} /> : <CloudSun size={sizeClass} />;
      case '03': // Scattered clouds
      case '04': // Broken/Overcast clouds
        return <Cloud size={sizeClass} />;
      case '09': // Shower rain
      case '10': // Rain
        return <CloudRain size={sizeClass} />;
      case '11': // Thunderstorm
        return <CloudLightning size={sizeClass} />;
      case '13': // Snow
        return <CloudSnow size={sizeClass} />;
      case '50': // Mist/Fog
        return <CloudFog size={sizeClass} />;
      default:
        return <Cloud size={sizeClass} />;
    }
  };

  // Maps main weather type to the appropriate theme class
  const getThemeClass = () => {
    if (!weatherData) return styles.container;
    const main = weatherData.current.main?.toLowerCase() || '';

    let theme = '';
    if (main.includes('clear')) theme = styles.themeClear;
    else if (main.includes('cloud')) theme = styles.themeClouds;
    else if (main.includes('rain') || main.includes('drizzle')) theme = styles.themeRain;
    else if (main.includes('snow')) theme = styles.themeSnow;
    else if (main.includes('thunder')) theme = styles.themeThunderstorm;
    else if (main.includes('mist') || main.includes('fog') || main.includes('haze') || main.includes('smoke') || main.includes('dust')) {
      theme = styles.themeMist;
    } else {
      theme = styles.themeClouds;
    }

    const isNight = weatherData.current.icon?.endsWith('n');
    const nightTheme = isNight ? ` ${styles.themeNight}` : '';

    return `${styles.container} ${theme}${nightTheme}`;
  };

  const isLocationDaytime = () => {
    if (!weatherData) return true;
    const { dt, sunrise, sunset, icon } = weatherData.current;
    if (sunrise && sunset) {
      return dt >= sunrise && dt < sunset;
    }
    return !icon.endsWith('n');
  };

  // Convert wind degrees into cardinal direction
  const getWindDirection = (deg: number) => {
    const directions = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
    const index = Math.round(deg / 22.5) % 16;
    return directions[index];
  };

  // Format UTC dates nicely adjusted for location local time offset
  const formatDate = (unix: number, format: 'day' | 'full' | 'time' = 'full', offsetSeconds?: number) => {
    if (!unix) return '';
    
    if (offsetSeconds !== undefined) {
      const date = new Date((unix + offsetSeconds) * 1000);
      if (format === 'day') {
        return date.toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'long' });
      }
      if (format === 'time') {
        return date.toLocaleTimeString('en-US', { timeZone: 'UTC', hour: '2-digit', minute: '2-digit', hour12: true });
      }
      return date.toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'long', month: 'short', day: 'numeric' });
    } else {
      const date = new Date(unix * 1000);
      if (format === 'day') {
        return date.toLocaleDateString(undefined, { weekday: 'long' });
      }
      if (format === 'time') {
        return date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', hour12: true });
      }
      return date.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
    }
  };

  const renderBackgroundAnimation = (mainCondition: string) => {
    const condition = mainCondition.toLowerCase();
    const isNight = weatherData?.current.icon?.endsWith('n');

    if (condition.includes('clear')) {
      return (
        <div className={styles.animationContainer}>
          {isNight ? (
            <div className={styles.moonGlow} />
          ) : (
            <div className={styles.sunGlow} />
          )}
        </div>
      );
    }

    if (condition.includes('cloud')) {
      const clouds = Array.from({ length: 4 }).map((_, i) => ({
        id: i,
        top: `${10 + i * 20}%`,
        left: `${-200 - i * 150}px`,
        delay: `${i * -15}s`,
        duration: `${80 + i * 40}s`,
        scale: 0.8 + i * 0.3
      }));

      return (
        <div className={styles.animationContainer}>
          <div className={styles.cloudContainer}>
            {clouds.map((cloud) => (
              <div
                key={cloud.id}
                className={styles.cloudItem}
                style={{
                  top: cloud.top,
                  animationDelay: cloud.delay,
                  animationDuration: cloud.duration,
                  transform: `scale(${cloud.scale})`
                }}
              />
            ))}
          </div>
        </div>
      );
    }

    if (condition.includes('rain') || condition.includes('drizzle')) {
      const drops = Array.from({ length: 40 }).map((_, i) => ({
        id: i,
        left: `${(i * 2.5) + Math.random() * 2}%`,
        top: `${-60 - Math.random() * 200}px`,
        delay: `${Math.random() * 1.5}s`,
        duration: `${0.7 + Math.random() * 0.5}s`,
        opacity: 0.2 + Math.random() * 0.6
      }));

      return (
        <div className={styles.animationContainer}>
          <div className={styles.rainContainer}>
            {drops.map((drop) => (
              <div
                key={drop.id}
                className={styles.rainDrop}
                style={{
                  left: drop.left,
                  top: drop.top,
                  animationDelay: drop.delay,
                  animationDuration: drop.duration,
                  opacity: drop.opacity
                }}
              />
            ))}
          </div>
        </div>
      );
    }

    if (condition.includes('snow')) {
      const flakes = Array.from({ length: 30 }).map((_, i) => ({
        id: i,
        left: `${(i * 3.3) + Math.random() * 3}%`,
        delay: `${Math.random() * 4}s`,
        duration: `${4 + Math.random() * 5}s`,
        size: `${3 + Math.random() * 6}px`,
        opacity: 0.3 + Math.random() * 0.7
      }));

      return (
        <div className={styles.animationContainer}>
          <div className={styles.snowContainer}>
            {flakes.map((flake) => (
              <div
                key={flake.id}
                className={styles.snowFlake}
                style={{
                  left: flake.left,
                  top: `-20px`,
                  width: flake.size,
                  height: flake.size,
                  animationDelay: flake.delay,
                  animationDuration: flake.duration,
                  opacity: flake.opacity
                }}
              />
            ))}
          </div>
        </div>
      );
    }

    if (condition.includes('thunder')) {
      const drops = Array.from({ length: 50 }).map((_, i) => ({
        id: i,
        left: `${(i * 2) + Math.random() * 2}%`,
        top: `${-60 - Math.random() * 200}px`,
        delay: `${Math.random() * 1.2}s`,
        duration: `${0.6 + Math.random() * 0.4}s`,
        opacity: 0.3 + Math.random() * 0.7
      }));

      return (
        <div className={styles.animationContainer}>
          <div className={styles.lightningFlash} />
          <div className={styles.rainContainer}>
            {drops.map((drop) => (
              <div
                key={drop.id}
                className={styles.rainDrop}
                style={{
                  left: drop.left,
                  top: drop.top,
                  animationDelay: drop.delay,
                  animationDuration: drop.duration,
                  opacity: drop.opacity
                }}
              />
            ))}
          </div>
        </div>
      );
    }

    if (condition.includes('mist') || condition.includes('fog') || condition.includes('haze') || condition.includes('smoke') || condition.includes('dust')) {
      return (
        <div className={styles.animationContainer}>
          <div className={styles.fogContainer}>
            <div className={`${styles.fogLayer} ${styles.fog1}`} />
            <div className={`${styles.fogLayer} ${styles.fog2}`} />
          </div>
        </div>
      );
    }

    // Default cloud
    return (
      <div className={styles.animationContainer}>
        <div className={styles.cloudItem} style={{ top: '20%', left: '10%', transform: 'scale(1.2)', animationDuration: '100s' }} />
      </div>
    );
  };

  return (
    <div className={getThemeClass()}>
      {/* Background Weather Animation Layer */}
      {weatherData && renderBackgroundAnimation(weatherData.current.main)}
      {/* Search Header */}
      <header className={styles.searchSection} ref={dropdownRef}>
        <div className={styles.searchContainer}>
          <input
            type="text"
            className={styles.searchBar}
            placeholder="Search for cities..."
            value={searchQuery}
            onChange={(e) => handleSearchQueryChange(e.target.value)}
            onFocus={() => setShowDropdown(suggestions.length > 0)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                handleSearchSubmit();
              }
            }}
          />
          <button 
            type="button" 
            className={styles.searchIconBtn} 
            onClick={handleSearchSubmit}
            title="Search Location"
          >
            <Search size={20} />
          </button>
          
          {showDropdown && suggestions.length > 0 && (
            <div className={styles.suggestionsDropdown}>
              {suggestions.map((loc, idx) => (
                <button
                  key={`${loc.lat}-${loc.lon}-${idx}`}
                  className={styles.suggestionItem}
                  type="button"
                  onMouseDown={() => handleSelectSuggestion(loc)}
                >
                  <span className={styles.locationName}>{loc.name}</span>
                  <span className={styles.locationRegion}>
                    {loc.state ? `${loc.state}, ` : ''}{loc.country}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Current Location button */}
        <button 
          className={styles.geoButton} 
          onClick={handleUseGeolocation} 
          title="Use current location"
        >
          <MapPin size={20} />
        </button>

        {/* Unit toggle switch */}
        <button 
          className={styles.geoButton} 
          onClick={handleUnitToggle}
          title={`Switch to ${units === 'metric' ? 'Fahrenheit' : 'Celsius'}`}
        >
          <span style={{ fontWeight: 600 }}>{units === 'metric' ? '°C' : '°F'}</span>
        </button>
      </header>

      {isLoading ? (
        <div className={styles.loadingContainer}>
          <Loader2 className={styles.spinner} />
          <p>Gathering hyper-local weather intelligence...</p>
        </div>
      ) : error ? (
        <div className={styles.errorState}>
          <AlertTriangle className={styles.alertIcon} size={48} />
          <h2 className={styles.errorTitle}>Error Loading Weather</h2>
          <p className={styles.errorText}>{error}</p>
          <button className={styles.retryButton} onClick={handleUseGeolocation}>
            Try Geolocation Again
          </button>
        </div>
      ) : weatherData ? (
        <main className={styles.dashboard}>
          {/* Active Severe Weather Alerts */}
          {weatherData.alerts && weatherData.alerts.length > 0 && (
            <div className={styles.alertsContainer}>
              {weatherData.alerts.map((alert, index) => (
                <div key={alert.id || index} className={styles.alertCard}>
                  <AlertTriangle className={styles.alertIcon} size={24} />
                  <div className={styles.alertContent}>
                    <span className={styles.alertTitle}>Severe Weather Warning: {alert.event}</span>
                    <span className={styles.alertMeta}>
                      Issued by {alert.sender_name} | Active until {formatDate(alert.end, 'full', weatherData.timezone_offset)} at {formatDate(alert.end, 'time', weatherData.timezone_offset)}
                    </span>
                    <p className={styles.alertDesc}>{alert.description}</p>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className={styles.mainGrid}>
            {/* Left Panel: Current Weather & Stats */}
            <div className={styles.leftPanel}>
              
              {/* Core Info */}
              <section className={`${styles.glassCard} ${styles.currentWeatherCard}`}>
                <h1 className={styles.cityName}>{currentCity}</h1>
                <p className={styles.dateText}>
                  {formatDate(weatherData.current.dt, 'full', weatherData.timezone_offset)} • {formatDate(weatherData.current.dt, 'time', weatherData.timezone_offset)}
                </p>
                
                <div className={styles.weatherMain}>
                  <span className={styles.temperature}>
                    {Math.round(weatherData.current.temp)}°
                  </span>
                  <div className={styles.weatherIconWrapper}>
                    {getWeatherIcon(weatherData.current.icon, 72)}
                  </div>
                </div>
                
                <p className={styles.weatherDescription}>
                  {weatherData.current.description}
                </p>
                <p className={styles.feelsLike}>
                  Feels like {Math.round(weatherData.current.feels_like)}°
                </p>

                <div className={styles.dayNightIndicator}>
                  {isLocationDaytime() ? (
                    <>
                      <Sun size={14} className={styles.indicatorSun} />
                      <span>Daytime</span>
                    </>
                  ) : (
                    <>
                      <Moon size={14} className={styles.indicatorMoon} />
                      <span>Nighttime</span>
                    </>
                  )}
                </div>
              </section>

              {/* Extra Weather Metrics Grid */}
              <section className={styles.metricsGrid}>
                <div className={`${styles.glassCard} ${styles.metricCard}`}>
                  <div className={styles.metricHeader}>
                    <Wind size={16} />
                    <span className={styles.label}>Wind Speed</span>
                  </div>
                  <span className={styles.metricValue}>
                    {weatherData.current.wind_speed} {units === 'metric' ? 'm/s' : 'mph'}
                  </span>
                  <div className={styles.metricHeader} style={{ fontSize: '0.75rem', opacity: 0.6 }}>
                    <Compass size={12} />
                    <span>{getWindDirection(weatherData.current.wind_deg)} ({weatherData.current.wind_deg}°)</span>
                  </div>
                </div>

                <div className={`${styles.glassCard} ${styles.metricCard}`}>
                  <div className={styles.metricHeader}>
                    <Droplets size={16} />
                    <span className={styles.label}>Humidity</span>
                  </div>
                  <span className={styles.metricValue}>
                    {weatherData.current.humidity}%
                  </span>
                  <span className={styles.metricSubtitle}>
                    Cloud cover: {weatherData.current.clouds}%
                  </span>
                </div>

                <div className={`${styles.glassCard} ${styles.metricCard}`}>
                  <div className={styles.metricHeader}>
                    <Sun size={16} />
                    <span className={styles.label}>UV Index</span>
                  </div>
                  <span className={styles.metricValue}>
                    {weatherData.current.uvi}
                  </span>
                  <span className={styles.metricSubtitle}>
                    {weatherData.current.uvi <= 2 ? 'Low Risk' : weatherData.current.uvi <= 5 ? 'Moderate' : weatherData.current.uvi <= 7 ? 'High' : 'Very High'}
                  </span>
                </div>

                <div className={`${styles.glassCard} ${styles.metricCard}`}>
                  <div className={styles.metricHeader}>
                    <Eye size={16} />
                    <span className={styles.label}>Visibility</span>
                  </div>
                  <span className={styles.metricValue}>
                    {weatherData.current.visibility >= 10000 
                      ? '10+ km' 
                      : `${(weatherData.current.visibility / 1000).toFixed(1)} km`}
                  </span>
                  <span className={styles.metricSubtitle}>
                    Atmospheric clarity
                  </span>
                </div>
              </section>

            </div>

            {/* Right Panel: Forecasts */}
            <div className={styles.rightPanel}>
              
              {/* Hourly Forecast */}
              <section className={styles.glassCard}>
                <h3 className={styles.panelTitle}>
                  <RefreshCw size={16} />
                  Hourly Forecast (24h)
                </h3>
                <div className={styles.hourlyScroll}>
                  {weatherData.hourly.map((h, index) => (
                    <div key={index} className={styles.hourlyItem}>
                      <span className={styles.hourlyTime}>{formatDate(h.dt, 'time', weatherData.timezone_offset)}</span>
                      <div className={styles.hourlyIcon}>{getWeatherIcon(h.icon, 28)}</div>
                      <span className={styles.hourlyTemp}>{Math.round(h.temp)}°</span>
                      {h.pop > 0 && (
                        <span className={styles.hourlyPop}>{Math.round(h.pop * 100)}%</span>
                      )}
                    </div>
                  ))}
                </div>
              </section>

              {/* 7-Day Forecast */}
              <section className={styles.glassCard}>
                <h3 className={styles.panelTitle}>
                  <CloudRain size={16} />
                  7-Day Outlook
                </h3>
                <div className={styles.dailyList}>
                  {weatherData.daily.map((d, index) => (
                    <div key={index} className={styles.dailyItem}>
                      <span className={styles.dailyDay}>
                        {index === 0 ? 'Today' : formatDate(d.dt, 'day', weatherData.timezone_offset)}
                      </span>
                      
                      <div className={styles.dailyIconWeather}>
                        {getWeatherIcon(d.icon, 24)}
                        <span className={styles.dailyDesc}>{d.description}</span>
                      </div>
                      
                      {d.pop > 0 && (
                        <span className={styles.dailyPop}>{Math.round(d.pop * 100)}% pop</span>
                      )}

                      <div className={styles.dailyTemps}>
                        <span className={styles.dailyMax}>{Math.round(d.temp.max)}°</span>
                        <span className={styles.dailyMin}>{Math.round(d.temp.min)}°</span>
                      </div>
                    </div>
                  ))}
                </div>
              </section>

            </div>
          </div>
        </main>
      ) : null}

      <footer className={styles.footerContainer} style={{ marginTop: 'auto', paddingTop: '3rem', fontSize: '0.8rem', opacity: 0.5, textAlign: 'center' }}>
        Data provided via OpenWeather {weatherData?.source || 'API'} • Styled with Custom Glassmorphic CSS
      </footer>
    </div>
  );
}
