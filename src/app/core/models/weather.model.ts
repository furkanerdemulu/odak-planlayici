export type WeatherCondition =
  | 'clear'
  | 'partly-cloudy'
  | 'cloudy'
  | 'rain'
  | 'snow'
  | 'storm'
  | 'night';

export interface DailyWeather {
  /** YYYY-MM-DD */
  date: string;
  tempMax: number;
  tempMin: number;
  tempCurrent?: number;
  /** Yağış olasılığı (%) */
  precipProb: number;
  /** Bağıl nem (%) */
  humidity: number;
  /** Rüzgar hızı (km/s) */
  windSpeed: number;
  condition: WeatherCondition;
  label: string;
  /** Hava durumuna uygun doğa fotoğrafı URL'si */
  photoUrl: string;
  /** Çevrimdışı veya resim yüklenemediğinde kullanılacak atmosferik gradyan */
  fallbackGradient: string;
}

export interface WeatherCity {
  id: string;
  name: string;
  lat: number;
  lon: number;
}
