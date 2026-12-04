// Configuration réservée à l'application native Capacitor.
// Sur Chrome, les requêtes restent relatives et utilisent exactement le même domaine que le jeu.
(() => {
  const isCapacitor = !!(window.Capacitor && typeof window.Capacitor.isNativePlatform === "function" && window.Capacitor.isNativePlatform());
  const isCapacitorOrigin = location.protocol === "capacitor:";
  const isAndroidWebView = location.hostname === "localhost" && !location.port;
  window.ZM_NATIVE_SERVER = (isCapacitor || isCapacitorOrigin || isAndroidWebView)
    ? "https://zone-morte-game-1.onrender.com"
    : "";
  window.ZM_API = path => window.ZM_NATIVE_SERVER ? window.ZM_NATIVE_SERVER + path : path;
})();
