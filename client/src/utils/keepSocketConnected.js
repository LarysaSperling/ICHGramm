import api from "../api/axios";
import {
  getServerStatus,
  subscribeServerStatus,
} from "../api/serverStatus";
import socket from "../socket";

const canConnect = () =>
  !document.hidden && navigator.onLine !== false;

// Connects the socket, but makes no attempts while nobody can see the
// result (hidden tab) or they cannot succeed (browser offline).
//
// While the server is down, socket.io itself retries less and less often
// (up to 60 s, see socket.js). An attempt is made at once when there is a
// reason to expect an answer or a user waiting for it:
// - the wake-up check got an answer ("woke", then "ready");
// - any API request got an answer. The wake-up check runs only on page
//   load, so this covers a server that fell asleep or restarted while
//   the page was open;
// - the tab is visible again, the window gets focus, or the browser is
//   online again.
//
// A connection that is open stays open in a hidden tab, so messages and
// notifications still arrive there. Only if it breaks, it is restored
// when the user comes back; what was missed is loaded on "connect"
// (REVIEW H-11).
//
// Returns a function that removes the listeners. It does not disconnect.
const keepSocketConnected = () => {
  // The server ended or refused this session: no new attempts until the
  // next login (REVIEW H-13).
  let isEnded = false;

  // An attempt is running: it must not be cut off by the next signal.
  let isAttempting = false;

  // The server answered something else during that attempt: if the
  // attempt fails, the next one does not wait for the delay.
  let retryAfterFailure = false;

  let retryTimer = null;

  const tryNow = () => {
    clearTimeout(retryTimer);

    if (socket.connected || isEnded) {
      return;
    }

    // Also while not connected: disconnect() ends the reconnect loop of
    // socket.io. Without that connect() would do nothing until the
    // current delay is over.
    if (!canConnect()) {
      isAttempting = false;
      retryAfterFailure = false;
      socket.disconnect();
      return;
    }

    if (isAttempting) {
      return;
    }

    isAttempting = true;
    socket.disconnect();
    socket.connect();
  };

  const handleServerAnswer = () => {
    if (isAttempting) {
      retryAfterFailure = true;
    }

    tryNow();
  };

  const handleServerStatus = () => {
    const status = getServerStatus();

    if (status === "woke" || status === "ready") {
      handleServerAnswer();
    }
  };

  const handleReconnectAttempt = () => {
    isAttempting = true;
  };

  const handleConnect = () => {
    isAttempting = false;
    retryAfterFailure = false;
  };

  const handleConnectError = () => {
    isAttempting = false;

    // Rejected by the auth middleware, not a network error.
    if (!socket.active) {
      isEnded = true;
    }

    if (retryAfterFailure) {
      retryAfterFailure = false;

      // Not inside the event: socket.io is still about to schedule its
      // own next attempt.
      retryTimer = setTimeout(tryNow, 0);
    }
  };

  const handleDisconnect = (reason) => {
    isAttempting = false;

    // "sessionExpired"
    if (reason === "io server disconnect") {
      isEnded = true;
    }

    if (!canConnect()) {
      socket.disconnect();
    }
  };

  const interceptor = api.interceptors.response.use(
    (response) => {
      handleServerAnswer();

      return response;
    },
    (error) => {
      const status = error.response?.status;

      // 5xx may come from the proxy of a server that is still starting,
      // 401 has just logged the user out (axios.js).
      if (status < 500 && status !== 401) {
        handleServerAnswer();
      }

      return Promise.reject(error);
    },
  );

  const unsubscribe = subscribeServerStatus(
    handleServerStatus,
  );

  document.addEventListener("visibilitychange", tryNow);
  window.addEventListener("focus", tryNow);
  window.addEventListener("online", tryNow);
  window.addEventListener("offline", tryNow);
  socket.io.on("reconnect_attempt", handleReconnectAttempt);
  socket.on("connect", handleConnect);
  socket.on("connect_error", handleConnectError);
  socket.on("disconnect", handleDisconnect);

  tryNow();

  return () => {
    clearTimeout(retryTimer);
    api.interceptors.response.eject(interceptor);
    unsubscribe();

    document.removeEventListener("visibilitychange", tryNow);
    window.removeEventListener("focus", tryNow);
    window.removeEventListener("online", tryNow);
    window.removeEventListener("offline", tryNow);
    socket.io.off("reconnect_attempt", handleReconnectAttempt);
    socket.off("connect", handleConnect);
    socket.off("connect_error", handleConnectError);
    socket.off("disconnect", handleDisconnect);
  };
};

export default keepSocketConnected;
