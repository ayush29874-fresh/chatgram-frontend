export const environment = {
  apiUrl: 'https://chatgram-backend-0van.onrender.com/api',
  socketUrl: 'https://chatgram-backend-0van.onrender.com',
  // Add a TURN server here for calls across strict NATs (e.g. coturn or a hosted provider)
  iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] as RTCIceServer[],
};
