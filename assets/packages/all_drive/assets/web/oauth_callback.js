// Relay an OAuth popup response before starting the Flutter application.
(() => {
  const params = new URL(location.href).searchParams;
  const state = params.get('state');
  if (!state || (!params.has('code') && !params.has('error'))) return;
  try {
    if (localStorage.getItem('all_drive.oauth.state') !== state) return;
    const channel = new BroadcastChannel('all_drive.oauth.' + state);
    channel.postMessage(JSON.stringify({
      type: 'all_drive.oauth.response',
      state,
      code: params.get('code'),
      error: params.get('error'),
    }));
    channel.close();
    window.allDriveOAuthCallback = true;
    window.close();
  } catch (_) {
    // Leave the normal Flutter callback handling available as a fallback.
  }
})();
