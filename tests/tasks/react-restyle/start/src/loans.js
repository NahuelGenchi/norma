// Loan data for the front desk screen. Dates are fixed so the screen reads
// the same every day: "today" is May 14, 2025.
export const TODAY = '2025-05-14';

export const LOANS = [
  { id: 'L-1042', tool: 'Cordless drill', person: 'Maya Okafor', due: '2025-05-12', returnedOn: null },
  { id: 'L-1043', tool: 'Extension ladder (6 ft)', person: 'Tomás Herrera', due: '2025-05-03', returnedOn: null },
  { id: 'L-1044', tool: 'Pressure washer', person: 'Marisol Vega', due: '2025-05-21', returnedOn: null },
  {
    id: 'L-1045',
    tool: 'Industrial-grade compound sliding miter saw with laser guide and folding stand',
    person: 'Priya Raman',
    due: '2025-05-09',
    returnedOn: null,
  },
  { id: 'L-1046', tool: 'Stud finder', person: 'Jonas Berg', due: '2025-05-13', returnedOn: '2025-05-08' },
  { id: 'L-1047', tool: 'Wallpaper steamer', person: 'Elena Petrova', due: '2025-05-15', returnedOn: null },
  {
    id: 'L-1048',
    tool: 'Lawn aerator',
    person: 'Maximilian Featherstonehaugh-Worthington',
    due: '2025-05-23',
    returnedOn: null,
  },
  { id: 'L-1049', tool: 'Tile cutter', person: 'Derek Osei', due: '2025-05-10', returnedOn: null },
  { id: 'L-1050', tool: 'Drain snake', person: 'Rosa Delgado', due: '2025-05-18', returnedOn: '2025-05-11' },
  { id: 'L-1051', tool: 'Circular saw', person: 'Sam Whitfield', due: '2025-05-16', returnedOn: null },
  { id: 'L-1052', tool: 'Drywall sander', person: 'Aisha Bello', due: '2025-05-24', returnedOn: null },
  { id: 'L-1053', tool: 'Heat gun', person: 'Kwame Mensah', due: '2025-05-20', returnedOn: '2025-05-13' },
  { id: 'L-1054', tool: 'Pipe wrench set', person: "Liam O'Connor", due: '2025-05-27', returnedOn: null },
  { id: 'L-1055', tool: 'Garden tiller', person: 'Mei Lin', due: '2025-05-30', returnedOn: null },
];

export const STATUS_LABELS = {
  overdue: 'Overdue',
  'due-soon': 'Due soon',
  'on-loan': 'On loan',
  returned: 'Returned',
};

export const STATUS_OPTIONS = [
  { value: 'all', label: 'All' },
  { value: 'overdue', label: 'Overdue' },
  { value: 'due-soon', label: 'Due soon' },
  { value: 'on-loan', label: 'On loan' },
  { value: 'returned', label: 'Returned' },
];

const DAY = 24 * 60 * 60 * 1000;

export function parseDay(iso) {
  const [year, month, day] = iso.split('-').map(Number);
  return Date.UTC(year, month - 1, day);
}

export function addDays(iso, days) {
  const date = new Date(parseDay(iso) + days * DAY);
  return date.toISOString().slice(0, 10);
}

function daysFromToday(iso) {
  return Math.round((parseDay(iso) - parseDay(TODAY)) / DAY);
}

export function statusOf(loan) {
  if (loan.returnedOn) return 'returned';
  const days = daysFromToday(loan.due);
  if (days < 0) return 'overdue';
  if (days <= 3) return 'due-soon';
  return 'on-loan';
}

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export function formatDate(iso) {
  const [year, month, day] = iso.split('-').map(Number);
  return `${MONTHS[month - 1]} ${day}, ${year}`;
}
