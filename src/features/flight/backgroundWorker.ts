// Hidden tabs can stop requesting frames. Keep at most one wake-up in flight.
let pending = false;
self.onmessage = () => {
  pending = false;
};
setInterval(() => {
  if (pending) return;
  pending = true;
  self.postMessage(null);
}, 50);
