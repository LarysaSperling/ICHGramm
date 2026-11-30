// setTimeout cannot wait longer than 2^31-1 ms (~24.8 days): a longer
// delay overflows and fires at once.
const MAX_TIMEOUT_MS = 2 ** 31 - 1;

// Calls callback at the given time (ms since epoch). A long wait is
// split into several timers. Returns a function that cancels it.
const runAt = (timestamp, callback) => {
  let timer;

  const arm = () => {
    const remaining = timestamp - Date.now();

    timer =
      remaining > MAX_TIMEOUT_MS
        ? setTimeout(arm, MAX_TIMEOUT_MS)
        : setTimeout(callback, Math.max(remaining, 0));
  };

  arm();

  return () => clearTimeout(timer);
};

export default runAt;
