const params = new URLSearchParams(location.search);
if (location.pathname === '/embed') document.body.classList.add('embedded');
const chart = document.querySelector('ol');
const footer = document.querySelector('footer');
const time = document.querySelector('#time');
const refresh = document.querySelector('#refresh');
const period = document.querySelector('#period');
const assets = document.querySelectorAll('[data-asset]');
let asset = params.get('asset') === 'ETH' ? 'ETH' : 'BTC';

for (let i = 1; i <= 50; i++) {
  period.add(new Option(i === 1 ? 'Raw' : 'SMA ' + i, i));
}
period.value = params.get('period') || '14';
if (!period.value) period.value = '14';

const labels = {
  gateio: 'Gate.io',
  kucoin: 'KuCoin',
  coinbase: 'Coinbase',
  hyperliquid: 'Hyperliquid',
  kraken: 'Kraken',
  htx: 'HTX',
  binance: 'Binance',
  bybit: 'Bybit',
  okx: 'OKX',
  bitget: 'Bitget',
};

// Small inline marks keep the chart self-contained.
const marks = {
  binance:
    '<path fill="#ecac0a" d="M12 0l7 7-3 3-4-4-4 4-3-3ZM12 24l-7-7 3-3 4 4 4-4 3 3ZM0 12l3.5-3.5L7 12l-3.5 3.5ZM17 12l3.5-3.5L24 12l-3.5 3.5ZM8.5 12l3.5-3.5 3.5 3.5-3.5 3.5Z"/>',
  coinbase:
    '<circle cx="12" cy="12" r="11.5" fill="#1552ff"/><path d="M18 10a6.3 6.3 0 1 0 0 4h-4a3 3 0 1 1 0-4Z" fill="white"/>',
  hyperliquid:
    '<circle cx="12" cy="12" r="12" fill="#092928"/><path fill="#8df9da" d="M3 12c0-7 5-10 8-4s4 1 7 1c5 0 4 9-1 9-3 0-4-4-6-2-4 5-8 2-8-4"/>',
  gateio:
    '<circle cx="12" cy="12" r="8" fill="none" stroke="#2864ff" stroke-width="5"/><path fill="#2864ff" d="M10 10h12v12H10Z"/><path fill="white" d="M15 15h3v3h-3Z"/>',
  kucoin:
    '<path stroke="#11b99a" stroke-width="3.5" fill="none" d="M3 3v18M4 12l10-10 7 7M4 12l10 10 7-7"/><circle cx="14" cy="12" r="2.6" fill="#11b99a"/>',
  kraken:
    '<path fill="#713af7" d="M1 13a11 11 0 0 1 22 0v6a2 2 0 0 1-4 0v-5a1 1 0 0 0-2 0v5a2 2 0 0 1-4 0v-5a1 1 0 0 0-2 0v5a2 2 0 0 1-4 0v-5a1 1 0 0 0-2 0v5a2 2 0 0 1-4 0Z"/>',
  bybit:
    '<rect width="24" height="24" rx="6" fill="#191c23"/><path fill="#fff" d="M5 5h6a4 4 0 0 1 3 7 4 4 0 0 1-3 7H5Zm3 3v3h3a1.5 1.5 0 1 0 0-3Zm0 5v3h3a1.5 1.5 0 1 0 0-3Z"/><path stroke="#ffac11" stroke-width="3" d="M18 5v14"/>',
  okx: '<path d="M1 1h7v7H1Zm15 0h7v7h-7ZM1 16h7v7H1Zm15 0h7v7h-7ZM8.5 8.5h7v7h-7Z"/>',
  bitget: '<path stroke="#04bccb" fill="none" stroke-width="4" d="m13 2 7 7H5m6 13-7-7h15"/>',
  htx: '<path fill="#162844" d="M12 0C11 9-6 15 11 24c-5-8 11-11 1-24"/><path fill="#27aeed" d="M18 10c6 8 0 13-5 14-4-5 5-9 5-14"/>',
};

function element(tag, text, className) {
  const node = document.createElement(tag);
  node.textContent = text;
  if (className) node.className = className;
  return node;
}

function signed(value) {
  return (value > 0 ? '+' : '') + value.toFixed(3).replace('-', '−');
}

function row({ venue, market, raw, value, error }) {
  const item = element('li', '', 'grid');
  const label = element('div', '', 'venue');
  label.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24">' + marks[venue] + '</svg>';
  label.append(labels[venue], element('small', market));
  const track = element('div', '', 'track');
  if (value === null) {
    track.append(element('span', error.split(' at ')[0]));
    item.title = error;
  } else {
    item.title = 'Raw power ' + signed(raw);
    item.classList.add(value < 0 ? 'negative' : value > 0 ? 'positive' : 'flat');
    const bar = element('div', '', 'bar');
    bar.style.width = Math.abs(value) * 50 + '%';
    track.append(bar);
  }
  item.append(label, track, element('strong', value === null ? '—' : signed(value)));
  return item;
}

function render({ rows, openTime, closeTime, demo }) {
  const date = new Date(openTime).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
  const clock = (t) => new Date(t).toISOString().slice(11, 16);
  time.textContent = date + ' · ' + clock(openTime) + '–' + clock(closeTime) + ' UTC';
  document.querySelector('#mode').hidden = !demo;
  rows.sort((a, b) => (b.value ?? -2) - (a.value ?? -2));
  chart.replaceChildren(...rows.map(row));
  const valid = rows.filter((r) => r.value !== null);
  const positive = valid.filter((r) => r.value > 0).length;
  const negative = valid.filter((r) => r.value < 0).length;
  footer.replaceChildren(
    element('span', positive + ' positive', 'positive'),
    element('span', negative + ' negative', 'negative'),
    element('span', valid.length + '/' + rows.length + ' venues'),
  );
}

let timer;
async function load() {
  clearTimeout(timer);
  for (const button of assets) {
    button.setAttribute('aria-pressed', button.dataset.asset === asset);
    button.disabled = true;
  }
  refresh.disabled = period.disabled = true;
  chart.setAttribute('aria-busy', 'true');
  footer.textContent = 'Loading candles…';
  let delay = 30000;
  try {
    const response = await fetch(
      '/api/power?' + new URLSearchParams({ asset, period: period.value }),
    );
    if (!response.ok) throw new Error();
    const result = await response.json();
    render(result);
    if (result.demo) return;
    if (result.rows.every((r) => !r.error)) {
      delay = Math.max(1000, result.closeTime + 305000 - Date.now());
    }
  } catch {
    chart.replaceChildren();
    time.textContent = 'Candle unavailable';
    footer.textContent = 'Cannot reach the server. Retrying in 30 seconds.';
  } finally {
    chart.removeAttribute('aria-busy');
    refresh.disabled = period.disabled = false;
    for (const button of assets) button.disabled = false;
  }
  timer = setTimeout(load, delay);
}

for (const button of assets)
  button.onclick = () => {
    if (asset === button.dataset.asset) return;
    asset = button.dataset.asset;
    chart.replaceChildren();
    load();
  };
period.onchange = () => {
  chart.replaceChildren();
  load();
};
refresh.onclick = load;
load();
