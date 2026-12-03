import { eventDateParts } from '../lib/date'
import styles from './NextShowCard.module.css'

export default function NextShowCard({ event, kicker }) {
  const { day, month, year } = eventDateParts(event.date)

  return (
    <div className={styles.card}>
      <p className={styles.kicker}>{kicker || 'Next Show'}</p>
      <div className={styles.dateBlock}>
        <span className={styles.day}>{day}</span>
        <span className={styles.month}>{month}</span>
        <span className={styles.year}>{year}</span>
      </div>
      <p className={styles.location}>{event.city}, {event.country}</p>
      <p className={styles.venue}>{event.venue}</p>
      {event.note && <p className={styles.note}>{event.note}</p>}
      {event.ticket_url && event.ticket_status === 'available' && (
        <a
          href={event.ticket_url}
          className={styles.ticketsLink}
          target="_blank"
          rel="noopener noreferrer"
        >
          Tickets →
        </a>
      )}
    </div>
  )
}
