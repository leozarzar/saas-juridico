// Calendar view
import { getState } from '../store.js';

const WEEKDAYS = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];

export function renderCalendar() {
  const view = document.getElementById('view');
  const { calendarEvents } = getState();
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
  const monthName = now.toLocaleString('en-US', { month: 'long', year: 'numeric' });

  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const daysInPrev = new Date(year, month, 0).getDate();

  // Build grid (42 cells = 6 weeks)
  const cells = [];
  for (let i = firstDay - 1; i >= 0; i--) cells.push({ day: daysInPrev - i, muted: true });
  for (let d = 1; d <= daysInMonth; d++) cells.push({ day: d, muted: false, current: d === now.getDate() });
  while (cells.length < 42) cells.push({ day: cells.length - daysInMonth - firstDay + 1, muted: true });

  const eventsByDay = {};
  calendarEvents.forEach(e => {
    // Parse as local time (date-only strings are UTC by default, causing off-by-one in UTC-N zones)
    const d = new Date(e.date + 'T00:00:00');
    if (d.getMonth() === month && d.getFullYear() === year) {
      const day = d.getDate();
      (eventsByDay[day] ||= []).push(e);
    }
  });

  view.innerHTML = `
    <div class="view-header">
      <h1 class="view-title">Calendar</h1>
      <div class="view-actions">
        <div class="tabs">
          <button class="tab active">Month</button>
          <button class="tab">Week</button>
          <button class="tab">Day</button>
        </div>
        <button class="btn btn--primary btn--sm">+ New event</button>
      </div>
    </div>
    <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 12px;">
      <h2 style="font-size: 16px; font-weight: 600;">${monthName}</h2>
      <div style="display: flex; gap: 4px;">
        <button class="icon-btn">‹</button>
        <button class="btn btn--sm">Today</button>
        <button class="icon-btn">›</button>
      </div>
    </div>
    <div class="calendar">
      <div class="calendar__head">${WEEKDAYS.map(d => `<div>${d}</div>`).join('')}</div>
      ${Array.from({ length: 6 }, (_, w) => `
        <div class="calendar__row">
          ${cells.slice(w*7, w*7+7).map(c => {
            const events = c.muted ? [] : (eventsByDay[c.day] || []);
            return `<div class="calendar__cell ${c.muted ? 'muted' : ''} ${c.current ? 'today' : ''}">
              <span class="day-num">${c.day}</span>
              ${events.map(e => `<span class="event-pill" title="${e.title} — ${e.leadName}">${e.time} ${e.title}</span>`).join('')}
            </div>`;
          }).join('')}
        </div>
      `).join('')}
    </div>
  `;
}
