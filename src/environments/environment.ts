export const environment = {
  apiUrl: 'http://localhost:3000/api',
  socketUrl: 'http://localhost:3000',
  // Add a TURN server here for calls across strict NATs (e.g. coturn or a hosted provider)
  iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] as RTCIceServer[],
};
