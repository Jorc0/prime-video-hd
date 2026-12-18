# Prime Video HD

Extensión para Firefox que consigue que Prime Video se vea en **1080p** en Firefox y Zen en Windows, en vez de en definición estándar.

[Read in English](README.md)

## Por qué Prime Video va en SD en Firefox

En Firefox, Prime Video usa Widevine, que funciona por software y no puede confirmarle el HDCP al reproductor. El reproductor recibe un error de licencia, guarda en el `localStorage` de la web una limitación «solo SD» y se queda en SD. Con PlayReady, el DRM de Windows, el HDCP sí se cumple, pero Prime Video solo ofrece PlayReady a Microsoft Edge, y aun así prueba Widevine primero.

## Qué hace

Antes de que cargue el reproductor de Prime Video, la extensión:

1. hace que la página vea el identificador (user agent) de Microsoft Edge en Windows;
2. le oculta Widevine al reproductor, para que elija PlayReady;
3. borra la limitación «solo SD» guardada, para que el reproductor empiece de cero.

Solo funciona en `www.primevideo.com` y `www.amazon.es/gp/video/`. No tiene ajustes ni botón en la barra.

## Requisitos

- **Windows**, Firefox o Zen 140 o posterior, con *Reproducir contenido controlado por DRM* activado.
- PlayReady tiene que estar disponible para la web. En `about:config`, pon `media.eme.mfcdm.origin-filter.enabled` a `3`.

## Instalación

1. Descarga `prime-video-hd-<versión>.xpi` de la [última release](https://github.com/Jorc0/prime-video-hd/releases/latest).
2. Ábrelo con el navegador (o arrástralo a una ventana) y acepta.

El archivo está firmado por Mozilla y la extensión **se actualiza sola**: el navegador consulta el [manifiesto de actualizaciones](https://jorc0.github.io/prime-video-hd/updates.json) de este repositorio e instala las versiones nuevas automáticamente. Solo se distribuye aquí, no en addons.mozilla.org.

## Úsala bajo tu responsabilidad

Esta extensión cambia cómo se identifica tu navegador ante la web (user agent y sistemas DRM disponibles). Puede dejar de funcionar en cualquier momento si Amazon cambia su reproductor, y Amazon no la respalda. Úsala bajo tu responsabilidad.

## Privacidad

La extensión no recoge ni envía nada: ni analíticas, ni telemetría, ni peticiones de red propias, ni datos guardados. Aparte de lo que la página ve del navegador, lo único que toca es la limitación de calidad que Prime Video guarda en el `localStorage` de la web, y la borra.

## Desarrollo

Para cargarla temporalmente: `about:debugging#/runtime/this-firefox` → **Cargar complemento temporal…** → `manifest.json`.

```sh
npx web-ext@8 lint --self-hosted      # revisa el paquete
node herramientas/publicar.mjs        # mantenedor: firma en AMO (sin publicar), release en GitHub, docs/updates.json
```

## Aviso

Es un proyecto independiente, sin relación con Amazon ni Prime Video, que no lo patrocinan ni lo respaldan. Las marcas pertenecen a sus dueños.

## Licencia

[MIT](LICENSE)
