import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { DailyWeather, WeatherCity, WeatherCondition } from '../models/weather.model';
import { StorageService } from './storage.service';
import { toLocalDateKey } from '../../shared/utils/date.utils';

const WEATHER_CACHE_KEY = 'kare_weather_cache_v2';
const CITY_KEY = 'kare_weather_city';

export const TURKISH_CITIES: WeatherCity[] = [
  { id: 'izmir', name: 'İzmir', lat: 38.4237, lon: 27.1428 },
  { id: 'istanbul', name: 'İstanbul', lat: 41.0082, lon: 28.9784 },
  { id: 'ankara', name: 'Ankara', lat: 39.9334, lon: 32.8597 },
  { id: 'bursa', name: 'Bursa', lat: 40.1885, lon: 29.061 },
  { id: 'antalya', name: 'Antalya', lat: 36.8969, lon: 30.7133 },
  { id: 'eskisehir', name: 'Eskişehir', lat: 39.7767, lon: 30.5206 },
];

interface WeatherCachePayload {
  cityId: string;
  fetchedAt: number;
  days: Record<string, DailyWeather>;
}

const WEATHER_VISUALS: Record<
  WeatherCondition,
  { label: string; photos: string[]; gradient: string }
> = {
  clear: {
    label: 'Açık',
    photos: [
      'https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=1200&q=80',
      'https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&w=1200&q=80',
      'https://images.unsplash.com/photo-1470071459604-3b5ec3a7fe05?auto=format&fit=crop&w=1200&q=80',
      'https://images.unsplash.com/photo-1472214103451-9374bd1c798e?auto=format&fit=crop&w=1200&q=80',
      'https://images.unsplash.com/photo-1441974231531-c6227db76b6e?auto=format&fit=crop&w=1200&q=80',
      'https://images.unsplash.com/photo-1469474968028-56623f02e42e?auto=format&fit=crop&w=1200&q=80',
      'https://images.unsplash.com/photo-1426604966848-d7adac402bff?auto=format&fit=crop&w=1200&q=80',
      'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=1200&q=80',
    ],
    gradient: 'linear-gradient(155deg, #1E3A8A 0%, #2563EB 52%, #93C5FD 100%)',
  },
  'partly-cloudy': {
    label: 'Parçalı Bulutlu',
    photos: [
      'https://images.unsplash.com/photo-1501785888041-af3ef285b470?auto=format&fit=crop&w=1200&q=80',
      'https://images.unsplash.com/photo-1454496522488-7a8e488e8606?auto=format&fit=crop&w=1200&q=80',
      'https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?auto=format&fit=crop&w=1200&q=80',
      'https://images.unsplash.com/photo-1475924156734-496f6cac6ec1?auto=format&fit=crop&w=1200&q=80',
      'https://images.unsplash.com/photo-1439853949127-fa647821eba0?auto=format&fit=crop&w=1200&q=80',
      'https://images.unsplash.com/photo-1465146344425-f00d5f5c8f07?auto=format&fit=crop&w=1200&q=80',
      'https://images.unsplash.com/photo-1493246507139-91e8fad9978e?auto=format&fit=crop&w=1200&q=80',
      'https://images.unsplash.com/photo-1509316975850-ff9c5deb0cd9?auto=format&fit=crop&w=1200&q=80',
    ],
    gradient: 'linear-gradient(155deg, #1E293B 0%, #3B82F6 58%, #BAE6FD 100%)',
  },
  cloudy: {
    label: 'Bulutlu',
    photos: [
      'https://images.unsplash.com/photo-1483728642387-6c3bdd6c93e5?auto=format&fit=crop&w=1200&q=80',
      'https://images.unsplash.com/photo-1518173946687-a4c8892bbd9f?auto=format&fit=crop&w=1200&q=80',
      'https://images.unsplash.com/photo-1534088568595-a066f410bcda?auto=format&fit=crop&w=1200&q=80',
      'https://images.unsplash.com/photo-1501691223387-dd0500403074?auto=format&fit=crop&w=1200&q=80',
      'https://images.unsplash.com/photo-1505533321630-975218a5f66f?auto=format&fit=crop&w=1200&q=80',
      'https://images.unsplash.com/photo-1499346030926-9a72daac6c63?auto=format&fit=crop&w=1200&q=80',
    ],
    gradient: 'linear-gradient(155deg, #334155 0%, #475569 55%, #94A3B8 100%)',
  },
  rain: {
    label: 'Yağmurlu',
    photos: [
      'https://images.unsplash.com/photo-1515694346937-94d85e41e6f0?auto=format&fit=crop&w=1200&q=80',
      'https://images.unsplash.com/photo-1433863448220-78aaa064ff47?auto=format&fit=crop&w=1200&q=80',
      'https://images.unsplash.com/photo-1428592953211-077101b2021b?auto=format&fit=crop&w=1200&q=80',
      'https://images.unsplash.com/photo-1519692933481-e162a57d6721?auto=format&fit=crop&w=1200&q=80',
      'https://images.unsplash.com/photo-1527482797697-8795b05a13fe?auto=format&fit=crop&w=1200&q=80',
    ],
    gradient: 'linear-gradient(155deg, #0F172A 0%, #1E293B 55%, #475569 100%)',
  },
  snow: {
    label: 'Karlı',
    photos: [
      'https://images.unsplash.com/photo-1491002052546-bf38f186af56?auto=format&fit=crop&w=1200&q=80',
      'https://images.unsplash.com/photo-1482784160316-6eb046863ece?auto=format&fit=crop&w=1200&q=80',
      'https://images.unsplash.com/photo-1418985991508-e47386d96a71?auto=format&fit=crop&w=1200&q=80',
      'https://images.unsplash.com/photo-1477601263568-180e2c6d046e?auto=format&fit=crop&w=1200&q=80',
      'https://images.unsplash.com/photo-1457269449834-928af64c684d?auto=format&fit=crop&w=1200&q=80',
      'https://images.unsplash.com/photo-1517299321609-52687d1bc55a?auto=format&fit=crop&w=1200&q=80',
    ],
    gradient: 'linear-gradient(155deg, #1E1B4B 0%, #4338CA 52%, #A5B4FC 100%)',
  },
  storm: {
    label: 'Fırtınalı',
    photos: [
      'https://images.unsplash.com/photo-1475274047050-1d0c0975c63e?auto=format&fit=crop&w=1200&q=80',
      'https://images.unsplash.com/photo-1527482797697-8795b05a13fe?auto=format&fit=crop&w=1200&q=80',
    ],
    gradient: 'linear-gradient(155deg, #090D16 0%, #1E1B4B 55%, #374151 100%)',
  },
  night: {
    label: 'Açık Gece',
    photos: [
      'https://images.unsplash.com/photo-1519681393784-d120267933ba?auto=format&fit=crop&w=1200&q=80',
      'https://images.unsplash.com/photo-1486870591958-9b9d0d1dda99?auto=format&fit=crop&w=1200&q=80',
    ],
    gradient: 'linear-gradient(155deg, #090D16 0%, #1E293B 60%, #312E81 100%)',
  },
};

@Injectable({ providedIn: 'root' })
export class WeatherService {
  private readonly http = inject(HttpClient);
  private readonly storage = inject(StorageService);

  readonly cities = TURKISH_CITIES;
  readonly selectedCity = signal<WeatherCity>(this.loadSavedCity());
  readonly forecastMap = signal<Record<string, DailyWeather>>({});
  readonly isLoading = signal(false);

  constructor() {
    const cached = this.storage.get<WeatherCachePayload | null>(WEATHER_CACHE_KEY, null);
    if (cached && cached.cityId === this.selectedCity().id) {
      this.forecastMap.set(cached.days);
    }
    this.refreshForecast();
  }

  selectCity(cityId: string): void {
    const city = TURKISH_CITIES.find((c) => c.id === cityId);
    if (!city) return;
    this.selectedCity.set(city);
    this.storage.set(CITY_KEY, city.id);
    this.refreshForecast(true);
  }

  refreshForecast(force = false): void {
    const city = this.selectedCity();
    const cached = this.storage.get<WeatherCachePayload | null>(WEATHER_CACHE_KEY, null);
    const twoHours = 2 * 60 * 60 * 1000;
    if (!force && cached && cached.cityId === city.id && Date.now() - cached.fetchedAt < twoHours) {
      return;
    }

    const url =
      `https://api.open-meteo.com/v1/forecast?latitude=${city.lat}&longitude=${city.lon}` +
      `&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,wind_speed_10m_max` +
      `&hourly=relative_humidity_2m&current=temperature_2m,weather_code,relative_humidity_2m,wind_speed_10m` +
      `&timezone=auto&forecast_days=14`;

    this.isLoading.set(true);
    this.http.get<any>(url).subscribe({
      next: (res) => {
        const days: Record<string, DailyWeather> = {};
        const todayKey = toLocalDateKey();
        const times: string[] = res?.daily?.time ?? [];
        const codes: number[] = res?.daily?.weather_code ?? [];
        const maxT: number[] = res?.daily?.temperature_2m_max ?? [];
        const minT: number[] = res?.daily?.temperature_2m_min ?? [];
        const precipArr: number[] = res?.daily?.precipitation_probability_max ?? [];
        const windArr: number[] = res?.daily?.wind_speed_10m_max ?? [];
        const hourlyHumidity: number[] = res?.hourly?.relative_humidity_2m ?? [];

        times.forEach((dateKey, idx) => {
          const isToday = dateKey === todayKey;
          const code =
            isToday && res?.current?.weather_code !== undefined
              ? Number(res.current.weather_code)
              : Number(codes[idx] ?? 0);
          const condition = this.mapWmoToCondition(code);
          const visuals = WEATHER_VISUALS[condition];
          const photoUrl = this.pickPhotoForDate(dateKey, visuals.photos);

          const dayHumSlice = hourlyHumidity.slice(idx * 24, idx * 24 + 24);
          const avgDayHumidity = dayHumSlice.length
            ? Math.round(dayHumSlice.reduce((a, b) => a + Number(b || 0), 0) / dayHumSlice.length)
            : 60;

          const humidity =
            isToday && res?.current?.relative_humidity_2m !== undefined
              ? Math.round(Number(res.current.relative_humidity_2m))
              : avgDayHumidity;

          const windSpeed =
            isToday && res?.current?.wind_speed_10m !== undefined
              ? Math.round(Number(res.current.wind_speed_10m))
              : Math.round(Number(windArr[idx] ?? 12));

          days[dateKey] = {
            date: dateKey,
            tempMax: Math.round(Number(maxT[idx] ?? 15)),
            tempMin: Math.round(Number(minT[idx] ?? 8)),
            tempCurrent:
              isToday && res?.current?.temperature_2m !== undefined
                ? Math.round(Number(res.current.temperature_2m))
                : undefined,
            precipProb: Math.round(Number(precipArr[idx] ?? 0)),
            humidity,
            windSpeed,
            condition,
            label: visuals.label,
            photoUrl,
            fallbackGradient: visuals.gradient,
          };
        });

        this.forecastMap.set(days);
        this.storage.set<WeatherCachePayload>(WEATHER_CACHE_KEY, {
          cityId: city.id,
          fetchedAt: Date.now(),
          days,
        });
        this.isLoading.set(false);
      },
      error: () => {
        this.isLoading.set(false);
      },
    });
  }

  /** Verilen tarih için gerçek tahmin varsa onu, yoksa deterministik şık bir hava durumu kartı döner. */
  getWeatherForDate(dateKey: string): DailyWeather {
    const existing = this.forecastMap()[dateKey];
    if (existing) return existing;

    const seed = this.dateSeed(dateKey);
    const fallbackConditions: WeatherCondition[] = ['clear', 'partly-cloudy', 'cloudy'];
    const condition = fallbackConditions[seed % fallbackConditions.length];
    const visuals = WEATHER_VISUALS[condition];

    return {
      date: dateKey,
      tempMax: 14 + (seed % 6),
      tempMin: 7 + (seed % 4),
      precipProb: condition === 'cloudy' ? 20 : 5,
      humidity: 55 + (seed % 18),
      windSpeed: 10 + (seed % 10),
      condition,
      label: visuals.label,
      photoUrl: this.pickPhotoForDate(dateKey, visuals.photos),
      fallbackGradient: visuals.gradient,
    };
  }

  private pickPhotoForDate(dateKey: string, photos: string[]): string {
    const seed = this.dateSeed(dateKey);
    return photos[seed % photos.length];
  }

  private dateSeed(dateKey: string): number {
    const [y, m, d] = dateKey.split('-').map(Number);
    return Math.abs((y || 2026) * 372 + (m || 1) * 31 + (d || 1));
  }

  private mapWmoToCondition(code: number): WeatherCondition {
    if (code === 0) return 'clear';
    if (code >= 1 && code <= 2) return 'partly-cloudy';
    if (code === 3 || code === 45 || code === 48) return 'cloudy';
    if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return 'rain';
    if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
    if (code >= 95) return 'storm';
    return 'partly-cloudy';
  }

  private loadSavedCity(): WeatherCity {
    const savedId = this.storage.get<string>(CITY_KEY, 'izmir');
    return TURKISH_CITIES.find((c) => c.id === savedId) ?? TURKISH_CITIES[0];
  }
}
