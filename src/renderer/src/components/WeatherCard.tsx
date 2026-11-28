import type { WeatherCard as W } from '../../../shared/types'

export function WeatherCard({ card }: { card: W }): JSX.Element {
  return (
    <div className="weather">
      <div className="weather-top">
        <div className="weather-now">
          <span className="weather-icon">{card.icon}</span>
          <div>
            <div className="weather-temp">{card.temp}°</div>
            <div className="weather-desc">{card.desc}</div>
          </div>
        </div>
        <div className="weather-meta">
          <strong>{card.city}</strong>
          <span>
            Máx {card.max}° · Mín {card.min}°
          </span>
          <span>
            Chuva {card.rain}% · Sensação {card.feels}°
          </span>
        </div>
      </div>
      <div className="weather-hours">
        {card.hours.map((h) => (
          <div key={h.label} className="weather-hour">
            <span>{h.label}</span>
            <span className="weather-hour-icon">{h.icon}</span>
            <strong>{h.temp}°</strong>
            <span className="weather-rain">{h.rain}%</span>
          </div>
        ))}
      </div>
    </div>
  )
}
