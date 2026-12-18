// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Jorc0
// Publica la versión de manifest.json solo en GitHub:
//   1. Empaqueta la extensión con web-ext (lo que entra lo decide web-ext-config.mjs).
//   2. La sube a AMO (addons.mozilla.org) en el canal sin publicar (unlisted): Mozilla solo la firma, no sale
//      en la tienda. AMO no deja repetir un número de versión, ni entre canales ni de una versión borrada; si
//      esta versión ya está subida y firmada, se baja esa y no se gasta otro número.
//   3. Crea la release v<versión> en GitHub sobre HEAD (que tiene que estar ya en GitHub) con el .xpi firmado.
//   4. Escribe docs/updates.json, la lista que Firefox lee por update_url para actualizar el .xpi instalado.
//      Después hay que subirla (commit y push) para que GitHub Pages la sirva.
// Claves de AMO (API JWT): WEB_EXT_API_KEY y WEB_EXT_API_SECRET, del entorno o del archivo .env que diga
// AMO_ENV (por defecto B:/Apps/config/secretos/amo-frisson.env). El token de GitHub es el de git
// (git credential fill). Las claves nunca van al repo.
// Uso:
//   node herramientas/publicar.mjs [--notas "texto de la release"]
//   node herramientas/publicar.mjs --estado         solo lista las versiones subidas a AMO
import { execFileSync, execSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';

const RAIZ = path.resolve(import.meta.dirname, '..');
const MANIFIESTO = JSON.parse(fs.readFileSync(path.join(RAIZ, 'manifest.json'), 'utf8'));
const VERSION = MANIFIESTO.version;
const ID = MANIFIESTO.browser_specific_settings.gecko.id;
const REPO = new URL(MANIFIESTO.homepage_url).pathname.slice(1); // Jorc0/<repo>
const NOMBRE = REPO.split('/')[1];
const ARTEFACTOS = path.join(RAIZ, 'web-ext-artifacts');
const ZIP = path.join(ARTEFACTOS, `${NOMBRE}-${VERSION}.zip`);
const XPI = path.join(ARTEFACTOS, `${NOMBRE}-${VERSION}.xpi`);
const esperar = ms => new Promise(r => setTimeout(r, ms));

const { values: op } = parseArgs({ options: { estado: { type: 'boolean' }, notas: { type: 'string' } } });

function clavesAmo() {
  let { WEB_EXT_API_KEY, WEB_EXT_API_SECRET } = process.env;
  if (!WEB_EXT_API_KEY || !WEB_EXT_API_SECRET) {
    const ruta = process.env.AMO_ENV ?? 'B:/Apps/config/secretos/amo-frisson.env';
    const env = Object.fromEntries(fs.readFileSync(ruta, 'utf8').split(/\r?\n/)
      .map(l => l.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/)).filter(Boolean).map(m => [m[1], m[2]]));
    ({ WEB_EXT_API_KEY, WEB_EXT_API_SECRET } = env);
    if (!WEB_EXT_API_KEY || !WEB_EXT_API_SECRET) throw new Error(`Faltan WEB_EXT_API_KEY o WEB_EXT_API_SECRET en ${ruta}`);
  }
  return { iss: WEB_EXT_API_KEY, secreto: WEB_EXT_API_SECRET };
}

async function pedir(url, opciones, quien) {
  const r = await fetch(url, opciones);
  const texto = await r.text();
  if (!r.ok) throw new Error(`${quien}: ${r.status} ${opciones?.method ?? 'GET'} ${url}\n${texto}`);
  return texto ? JSON.parse(texto) : {};
}

// --- AMO ---
const AMO = `https://addons.mozilla.org/api/v5/addons`;
const ADDON = `/addon/${encodeURIComponent(ID)}`;

// AMO pide un JWT nuevo por petición (caduca al minuto).
function jwtAmo({ iss, secreto }) {
  const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
  const ahora = Math.floor(Date.now() / 1000);
  const cuerpo = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ iss, jti: crypto.randomUUID(), iat: ahora, exp: ahora + 60 })}`;
  return `JWT ${cuerpo}.${crypto.createHmac('sha256', secreto).update(cuerpo).digest('base64url')}`;
}
const pedirAmo = (c, ruta, opciones = {}) =>
  pedir(`${AMO}${ruta}`, { ...opciones, headers: { ...opciones.headers, Authorization: jwtAmo(c) } }, 'AMO');

// Las versiones subidas, de los dos canales; ninguna si el complemento aún no existe en AMO.
async function versionesAmo(c) {
  const r = await fetch(`${AMO}${ADDON}/versions/?filter=all_with_unlisted`, { headers: { Authorization: jwtAmo(c) } });
  if (r.status === 404) return [];
  if (!r.ok) throw new Error(`AMO: ${r.status} al listar las versiones\n${await r.text()}`);
  return (await r.json()).results;
}

async function subirAmo(c) {
  const form = new FormData();
  form.append('upload', new Blob([fs.readFileSync(ZIP)]), path.basename(ZIP));
  form.append('channel', 'unlisted');
  let subida = await pedirAmo(c, '/upload/', { method: 'POST', body: form });
  while (!subida.processed) {
    await esperar(3000);
    subida = await pedirAmo(c, `/upload/${subida.uuid}/`);
  }
  if (!subida.valid) {
    const errores = subida.validation?.messages?.filter(m => m.type === 'error').map(m => `- ${m.message}`) ?? [];
    throw new Error(`AMO rechazó el paquete:\n${errores.join('\n')}`);
  }
  const json = cuerpo => ({ headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) });
  if ((await versionesAmo(c)).length) {
    await pedirAmo(c, `${ADDON}/versions/`, { method: 'POST', ...json({ upload: subida.uuid }) });
  } else {
    // La primera vez, PUT con el id crea el complemento (sin ficha: es del canal sin publicar).
    await pedirAmo(c, `${ADDON}/`, { method: 'PUT', ...json({ version: { upload: subida.uuid } }) });
  }
  const v = (await versionesAmo(c)).find(x => x.version === VERSION);
  if (!v) throw new Error(`AMO aceptó la subida pero no lista la ${VERSION}`);
  console.log(`AMO: ${VERSION} enviada para firmar (sin publicar).`);
  return v;
}

async function firmarXpi() {
  const c = clavesAmo();
  let v = (await versionesAmo(c)).find(x => x.version === VERSION);
  if (v && v.channel !== 'unlisted') throw new Error(`AMO: la ${VERSION} ya está en el canal ${v.channel}; sube el número de versión`);
  if (v?.file.status === 'disabled') throw new Error(`AMO: la ${VERSION} está desactivada (${v.edit_url ?? ''}); sube el número de versión`);
  if (!v) {
    // web-ext lee web-ext-config.mjs (lo que no entra en el paquete) de la carpeta desde la que se lanza.
    execSync(`npx --yes web-ext@8 build --source-dir . --artifacts-dir "${ARTEFACTOS}" --filename "${path.basename(ZIP)}" --overwrite-dest`,
      { cwd: RAIZ, stdio: 'inherit' });
    v = await subirAmo(c);
  }
  // En el canal sin publicar la firma es automática: tarda de segundos a unos minutos.
  while (v.file.status !== 'public') {
    if (v.file.status === 'disabled') throw new Error(`AMO no firmó la ${VERSION}: ${v.edit_url ?? ''}`);
    await esperar(10000);
    v = await pedirAmo(c, `${ADDON}/versions/${v.id}/`);
  }
  const r = await fetch(v.file.url, { headers: { Authorization: jwtAmo(c) } });
  if (!r.ok) throw new Error(`AMO: ${r.status} al bajar el .xpi firmado (${v.file.url})`);
  fs.mkdirSync(ARTEFACTOS, { recursive: true });
  fs.writeFileSync(XPI, Buffer.from(await r.arrayBuffer()));
  console.log(`AMO: ${VERSION} firmada → ${path.relative(RAIZ, XPI)}`);
}

// --- GitHub ---
function tokenGithub() {
  const salida = execFileSync('git', ['credential', 'fill'], { input: 'protocol=https\nhost=github.com\n\n', encoding: 'utf8' });
  const token = salida.match(/^password=(.+)$/m)?.[1];
  if (!token) throw new Error('git credential fill no da ninguna clave de github.com');
  return token;
}
const pedirGithub = (token, url, opciones = {}) => pedir(url.startsWith('https:') ? url : `https://api.github.com/repos/${REPO}${url}`, {
  ...opciones, headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${token}`, ...opciones.headers },
}, 'GitHub');

function notasGithub() {
  const xpi = `\`${path.basename(XPI)}\``;
  return `${op.notas ? `${op.notas}\n\n` : ''}**Install (Firefox, Zen and other Firefox-based browsers):** download ${xpi} below and open it with the browser (or drag it onto a window), then accept. The file is signed by Mozilla and updates itself when a new version is released here.`;
}

async function publicarGithub() {
  const token = tokenGithub();
  const etiqueta = `v${VERSION}`;
  const hay = await fetch(`https://api.github.com/repos/${REPO}/releases/tags/${etiqueta}`, { headers: { Authorization: `Bearer ${token}` } });
  if (!hay.ok && hay.status !== 404) throw new Error(`GitHub: ${hay.status} al buscar la release ${etiqueta}\n${await hay.text()}`);
  let release = hay.ok ? await hay.json() : null;
  if (!release) {
    const commit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: RAIZ, encoding: 'utf8' }).trim();
    release = await pedirGithub(token, '/releases', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tag_name: etiqueta, target_commitish: commit, name: `${MANIFIESTO.name} ${VERSION}`, body: notasGithub() }),
    });
    console.log(`GitHub: release ${etiqueta} creada en ${commit.slice(0, 7)}.`);
  }
  const nombre = path.basename(XPI);
  if (!release.assets.some(a => a.name === nombre)) {
    await pedirGithub(token, `https://uploads.github.com/repos/${REPO}/releases/${release.id}/assets?name=${encodeURIComponent(nombre)}`, {
      method: 'POST', headers: { 'Content-Type': 'application/x-xpinstall' }, body: fs.readFileSync(XPI),
    });
    console.log(`GitHub: ${nombre} subido.`);
  }
  const hash = crypto.createHash('sha256').update(fs.readFileSync(XPI)).digest('hex');
  const updates = { addons: { [ID]: { updates: [{
    version: VERSION,
    update_link: `https://github.com/${REPO}/releases/download/${etiqueta}/${nombre}`,
    update_hash: `sha256:${hash}`,
  }] } } };
  fs.writeFileSync(path.join(RAIZ, 'docs', 'updates.json'), `${JSON.stringify(updates, null, 2)}\n`);
  console.log(`GitHub: ${release.html_url}\nFalta subir docs/updates.json (commit y push) para que los .xpi instalados se actualicen.`);
}

// Errores como mensaje y código 1, sin volcar la pila.
try {
  if (op.estado) {
    for (const v of await versionesAmo(clavesAmo())) console.log(`AMO: ${v.version} ${v.channel} ${v.file.status}`);
  } else {
    tokenGithub(); // que no falte ninguna clave antes de subir nada
    await firmarXpi();
    await publicarGithub();
  }
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
}
