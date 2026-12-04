// Ticks from a worker keep time when the page's own timers are slowed down, as browsers do to windows
// that are dimmed or in the background.
setInterval(() => postMessage(0), 250);
