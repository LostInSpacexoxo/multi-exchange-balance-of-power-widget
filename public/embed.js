(() => {
  const script = document.currentScript;
  const url = new URL('/embed', script.src);
  for (const key of ['asset', 'period']) {
    if (script.dataset[key]) url.searchParams.set(key, script.dataset[key]);
  }
  const frame = document.createElement('iframe');
  frame.title = 'Balance of power';
  frame.src = url.href;
  frame.style.cssText = 'display:block;border:0;width:100%;max-width:760px;height:720px';
  if (document.body?.contains(script)) script.after(frame);
  else if (document.body) document.body.append(frame);
  else
    document.addEventListener('DOMContentLoaded', () => document.body.append(frame), {
      once: true,
    });
})();
