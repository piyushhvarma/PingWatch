// Posts a message to a Discord or Slack incoming webhook. Discord reads `content`, Slack reads `text`.
async function sendAlert(webhookUrl, message) {
  if (!webhookUrl) return;
  try {
    const res = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: message, text: message }),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) console.warn(`[alert] webhook responded ${res.status}`);
  } catch (err) {
    // An alert failure must never break the checker loop.
    console.warn(`[alert] failed: ${err.message}`);
  }
}

function formatDuration(ms) {
  const min = Math.round(ms / 60000);
  if (min < 1) return 'under a minute';
  if (min < 60) return `${min} min`;
  return `${Math.floor(min / 60)} h ${min % 60} min`;
}

module.exports = { sendAlert, formatDuration };
