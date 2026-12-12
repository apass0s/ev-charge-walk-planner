import { addMinutes } from './engine/planner.js';
import { formatDay, formatDuration, formatSoc, formatTime, roundToMinute, spansDays } from './datetime.js';

/**
 * Returns a clock formatter for running text. When the plan spans days, it
 * names the day on first mention and again whenever the day changes.
 */
function clockFor(plan, now) {
  let lastDay = plansSpanDays(plan, now) ? null : formatDay(now);
  return (date) => {
    const day = formatDay(date);
    if (day === lastDay) return formatTime(date);
    lastDay = day;
    return `${formatTime(date)} (${day})`;
  };
}

export const plansSpanDays = (plan, now) =>
  spansDays(now, plan.input.start, plan.window?.leaveFrom, plan.window?.leaveBy, plan.min.reachedAt, plan.max.reachedAt);

/** The plain-language summary under the headline time. */
export function recommendation(plan, now) {
  const at = clockFor(plan, now);
  const { min, max, window, input } = plan;
  const lo = formatSoc(min.targetSoc);
  const hi = formatSoc(max.targetSoc);
  const current = formatSoc(input.currentSoc);

  switch (plan.status) {
    case 'above-range':
      return `Your vehicle is at ${current}, which already meets your ${hi} maximum. There is nothing to wait for: collect it when it suits you, or raise the target range.`;
    case 'too-close':
      return `Your vehicle should reach ${hi} around ${at(max.reachedAt)}, only ${formatDuration(max.chargingMinutes)} after charging starts. The walk alone takes ${formatDuration(input.walkingMinutes)}, so you would arrive too late.`;
    case 'in-range':
      return `Your vehicle is at ${current}, already past your ${lo} minimum. Leave home by ${at(window.leaveBy)} to arrive before it passes ${hi} around ${at(max.reachedAt)}. Walking time is included.`;
    default: {
      const leave = window.opensAtStart
        ? `Leave home by ${at(window.leaveBy)}.`
        : `Leave home between ${at(window.leaveFrom)} and ${at(window.leaveBy)}.`;
      return `${leave} Your vehicle is expected to reach ${lo} around ${at(min.reachedAt)} and ${hi} around ${at(max.reachedAt)}. Walking time is included.`;
    }
  }
}

/** Secondary remarks: [{ level: 'info' | 'notice' | 'warning' | 'critical', text }]. */
export function notices(plan) {
  const list = [];
  const { window, input } = plan;
  const add = (level, text) => list.push({ level, text });

  // Measured between the displayed times, so the text agrees with what is on screen.
  const opens = plan.min.reachedAt ?? input.start;
  const shownMinutes = plan.max.reachedAt && (roundToMinute(plan.max.reachedAt) - roundToMinute(opens)) / 60_000;
  const width = shownMinutes > 0 ? formatDuration(shownMinutes) : 'under 1 min';
  if (plan.tightness === 'critical') {
    add('critical', `The window is ${width} wide. These estimates are not that precise, so treat it as a single target time or widen the range.`);
  } else if (plan.tightness === 'warning') {
    add('warning', `The window is only ${width} wide. A small change in charging speed could make you miss it. Consider a wider range.`);
  } else if (plan.tightness === 'notice') {
    add('notice', `The window is ${width} wide, which leaves little slack.`);
  }

  if (window && input.walkingMinutes > 0) {
    if (window.leaveBy < plan.homeAt) {
      add('warning', `Walking home and back takes ${formatDuration(input.walkingMinutes * 2)}, longer than the charge itself. Consider waiting near the vehicle.`);
    } else if (plan.status === 'charging' && window.leaveFrom < plan.homeAt) {
      add('info', `If you walk home after plugging in, you get there around ${formatTime(plan.homeAt)}, after the window has opened.`);
    }
  }

  if (plan.status !== 'above-range') {
    if (input.powerKw > 22) {
      add('notice', 'Above about 22 kW you are likely on a DC fast charger, where power drops as the battery fills. Expect it to take longer than shown.');
    }
    if (input.maxSoc > 95) {
      add('info', 'Many vehicles slow down or balance cells close to 100%, so the last few percent may take longer than shown.');
    }
  }
  return list;
}

/** Where the present moment sits relative to the window. */
export function countdown(plan, now) {
  if (!plan.window) return null;
  const { leaveBy } = plan.window;
  const leaveFrom = roundToMinute(plan.window.leaveFrom);
  const until = (date) => formatDuration(Math.max(1, Math.ceil((roundToMinute(date) - now) / 60_000)));

  if (now < leaveFrom) return { state: 'waiting', text: `Window opens in ${until(leaveFrom)}` };
  // Open through the whole displayed minute.
  if (now < addMinutes(roundToMinute(leaveBy), 1)) {
    return { state: 'open', text: now < roundToMinute(leaveBy) ? `You can leave now. Closes in ${until(leaveBy)}` : 'Leave now. The window is closing' };
  }
  return { state: 'missed', text: 'This window has passed. Check the start time, or collect your vehicle' };
}
