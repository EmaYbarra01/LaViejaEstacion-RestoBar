const DAYS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
const MONTHS = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
const pad = (value) => String(value).padStart(2, '0');

export const formatClockDate = (date) => `${DAYS[date.getDay()]}, ${date.getDate()} ${MONTHS[date.getMonth()]}`;

export const formatClockTime = (date) => {
    const hours = date.getHours();
    return `${pad(hours)}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
};

export const formatClockTimeWithMeridiem = (date) => {
    const hours = date.getHours();
    return `${pad(hours)}:${pad(date.getMinutes())} ${hours < 12 ? 'am' : 'pm'}`;
};

export const formatClockDateTime = (date, locale = 'es-AR') => {
    const datePart = date.toLocaleDateString(locale, { day: '2-digit', month: '2-digit' });
    return `${datePart}, ${formatClockTimeWithMeridiem(date)}`;
};
