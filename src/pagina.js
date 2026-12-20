// Content script (document_start) que cambia dos cosas de la página antes de que cargue el reproductor de Prime Video.
//
// En Firefox, Prime usa Widevine por software, y Firefox no le confirma el HDCP
// (getStatusForPolicy da «output-restricted» desde HDCP 1.4). El reproductor
// recibe un error de licencia, guarda qualityOverride "SD" en localStorage
// (xp.drm_allowed_playback_quality) y se queda en SD.
// Con PlayReady (el DRM de Windows, que Zen tiene si media.eme.mfcdm.origin-filter.enabled = 3)
// el HDCP sí se cumple, pero Prime solo ofrece PlayReady a Edge, y aun así prueba Widevine primero.
// Por eso aquí el reproductor ve un Edge y no encuentra Widevine.
//
// Manifest V2 y no V3: en V3 Firefox no concede los permisos de sitio a una extensión cargada
// desde una carpeta (puntero en perfil\extensions), y el script no se ejecutaría.
// Los cambios se hacen desde el mundo aislado con wrappedJSObject/exportFunction (API de Firefox),
// que toca los objetos de la página al momento, antes que cualquier script suyo.
(() => {
  // PlayReady solo existe en Windows. En Linux o macOS, ocultar Widevine deja a Prime sin ningún DRM
  // y no reproduce nada: ahí la extensión no toca la página.
  if (!navigator.platform.startsWith("Win")) return;

  const EDGE =
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36 Edg/143.0.0.0";
  const pagina = window.wrappedJSObject;
  const prototipo = pagina.Navigator.prototype;

  Object.defineProperty(prototipo, "userAgent", {
    get: exportFunction(() => EDGE, window),
    configurable: true,
  });

  const original = prototipo.requestMediaKeySystemAccess;
  prototipo.requestMediaKeySystemAccess = exportFunction(function (keySystem, configuraciones) {
    if (String(keySystem).startsWith("com.widevine")) {
      return pagina.Promise.reject(
        new pagina.DOMException("Widevine oculto para que Prime use PlayReady", "NotSupportedError"),
      );
    }
    return original.call(this, keySystem, configuraciones);
  }, window);

  // Una bajada a SD guardada con Widevine no se olvida sola: que el reproductor empiece sin ella.
  localStorage.removeItem("xp.drm_allowed_playback_quality");
})();
