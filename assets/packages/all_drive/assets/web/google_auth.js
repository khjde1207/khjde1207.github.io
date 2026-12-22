// This page must remain non-isolated so Google can communicate with its popup.
(() => {
  const params = new URLSearchParams(location.hash.slice(1));
  const state = params.get('state');
  const clientId = params.get('client_id');
  const scope = params.get('scope');
  const button = document.getElementById('authorize');
  const status = document.getElementById('status');
  if (navigator.language.toLowerCase().startsWith('ko')) {
    button.textContent = 'Google로 계속';
    status.textContent = 'Google 로그인 연결 중…';
  }
  let finished = false;
  const channel = state ? new BroadcastChannel('all_drive.oauth.' + state) : null;
  const send = (result) => {
    if (finished || !channel) return;
    finished = true;
    channel.postMessage(JSON.stringify({
      type: 'all_drive.oauth.google',
      state,
      ...result,
    }));
    channel.close();
    window.close();
  };
  window.driveGoogleAuthFailed = () => {
    status.textContent = 'Google authorization could not be loaded.';
    send({error: 'Google authorization could not be loaded.'});
  };
  if (window.crossOriginIsolated) {
    // An older installed worker may still be adding isolation headers.
    const workers = navigator.serviceWorker;
    if (workers) {
      workers.addEventListener('controllerchange', () => location.reload(), {once: true});
      workers.getRegistration().then(registration => registration?.update()).catch(() => {});
    }
    setTimeout(() => send({error: 'Google authorization requires a non-isolated page.'}), 8000);
    window.initializeDriveGoogleAuth = () => {};
    return;
  }
  window.initializeDriveGoogleAuth = () => {
    if (!state || !clientId || !scope) {
      send({error: 'Invalid Google authorization request.'});
      return;
    }
    const showRetry = () => {
      if (finished) return;
      button.hidden = false;
      button.disabled = false;
      status.textContent = navigator.language.toLowerCase().startsWith('ko')
        ? '브라우저에서 로그인 창이 차단되었을 수 있습니다.'
        : 'Your browser may have blocked the sign-in window.';
    };
    let retryTimer;
    const client = google.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope,
      prompt: '',
      callback: (response) => {
        clearTimeout(retryTimer);
        if (response.error || !response.access_token) {
          send({error: response.error || 'Google authorization failed.'});
        } else if (!google.accounts.oauth2.hasGrantedAllScopes(response, ...scope.split(/\s+/))) {
          send({error: 'Required Google permissions were not granted.'});
        } else {
          send({
            accessToken: response.access_token,
            expiresIn: Number(response.expires_in),
          });
        }
      },
      error_callback: (error) => {
        clearTimeout(retryTimer);
        if (error.type === 'popup_failed_to_open') {
          showRetry();
        } else {
          send({error: error.type || 'Google authorization failed.'});
        }
      },
    });
    const request = () => {
      button.hidden = true;
      button.disabled = true;
      status.textContent = navigator.language.toLowerCase().startsWith('ko')
        ? 'Google 로그인 연결 중…' : 'Connecting to Google…';
      try {
        client.requestAccessToken();
        retryTimer = setTimeout(() => {
          if (document.hasFocus()) showRetry();
        }, 3000);
      } catch (_) {
        showRetry();
      }
    };
    button.addEventListener('click', request);
    request();
  };
  window.addEventListener('pagehide', () => {
    if (!finished && channel) {
      channel.postMessage(JSON.stringify({
        type: 'all_drive.oauth.google', state, error: 'Google authorization was closed.',
      }));
      channel.close();
    }
  });
})();
