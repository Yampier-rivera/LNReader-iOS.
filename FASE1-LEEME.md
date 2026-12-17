# LNReader iOS — Fase 1 (experimental)

Fecha: 17 de diciembre de 2026. Adaptación no oficial. No afiliada con LNReader.

## Qué contiene este paquete

Un parche Git de 31 archivos para el código original de LNReader v2.1.5, más un script de preparación para Windows, pruebas locales de componentes lógicos y sus resultados. No es el código fuente completo ni un instalador para iPhone. El script descarga el repositorio original y aplica exactamente las modificaciones de este paquete. La licencia MIT de LNReader se conserva.

- Repositorio: https://github.com/LNReader/lnreader
- Versión base: https://github.com/LNReader/lnreader/releases/tag/v2.1.5
- Commit base: `90e0bd99e628101db66379ad1c3c757473926b05`

## Prioridades implementadas

| Área | Implementación en el parche |
|---|---|
| Compilación | Identidad independiente en Expo, sin el ID EAS de los autores; perfil iOS de simulador y de distribución interna. |
| Archivos | Sustituye el stub Swift de descarga por URLSession y escritura con archivo temporal; admite ruta local y file:// en operaciones existentes; añade fileSize. |
| Cola de tareas | Cola serial persistente en iOS, ejecutada en primer plano. Conserva checkpoints, permite pausar, cancelar y reanudar; tras cerrar la app las tareas anteriores quedan pausadas. No pretende ejecutar WorkManager en iOS. |
| Controles | Reemplazos .ios para Checkbox, RadioButton, Switch, SwitchItem, Slider y List. No usa Jetpack Compose en esos controles. |
| Lista de capítulos | Almacén JS y FlatList virtualizada para iOS, incluido el cajón del lector y las listas agrupadas. Conserva las acciones principales, pero el comportamiento de scroll y el diseño deben probarse. |
| Lector | Generador de los recursos CSS/JS/TTF existentes a data URLs para WKWebView; reemplaza file:///android_asset tanto en el lector como en la vista previa de ajustes. |
| Compatibilidad | Evita que el comprobador de actualizaciones de Android ofrezca un APK en iOS; evita llamadas al control nativo de barra de navegación de Android y reemplaza el receptor Android de archivos compartidos por un componente vacío en iOS. |
| Extensiones | Se mantiene sin reescribir el gestor de extensiones y su repositorio. La descarga de archivos requerida por ese gestor ya tiene una implementación iOS. |

El identificador iOS provisional es `org.lnreader.community.ios`. Si ya está registrado, será necesario escoger otro. No hay claves, certificados ni cuentas de Apple o Expo en el paquete.

## Preparar el proyecto en Windows

1. Descomprime el ZIP en una ubicación sin restricciones de escritura.
2. Instala Git. Para compilar después, también Node.js >=22.13 y pnpm 11.20.0.
3. Abre PowerShell en la carpeta que contiene `Preparar-LNReader-iOS.ps1`.
4. Ejecuta:

```powershell
.\Preparar-LNReader-iOS.ps1
```

El script crea una carpeta nueva llamada LNReader-iOS, comprueba el commit de la etiqueta, valida el parche y lo aplica. No sobrescribe una carpeta existente. Para elegir otro destino usa `-Destino "C:\Proyectos\LNReader-iOS"`. Requiere acceso a GitHub desde tu PC.

Si PowerShell bloquea el script, inspecciona el archivo, desbloquéalo desde Propiedades si procede o ejecuta manualmente los comandos del siguiente apartado. No es necesario desactivar permanentemente las políticas de Windows.

### Alternativa manual

```powershell
git -c core.autocrlf=false clone --depth 1 --branch v2.1.5 https://github.com/LNReader/lnreader.git LNReader-iOS
cd LNReader-iOS
git rev-parse HEAD
git apply --check ..\lnreader-ios-phase1.patch
git apply ..\lnreader-ios-phase1.patch
```

Comprueba que HEAD sea el commit base antes de aplicar el parche. Si la comprobación falla, detente; no fuerces la aplicación.

### Dependencias y pruebas

Dentro de LNReader-iOS:

```powershell
pnpm install --frozen-lockfile
pnpm run generate:env:release
pnpm run generate:ios-reader-assets
pnpm run check
pnpm test
$env:LNREADER_SOURCE = (Get-Location).Path
node --experimental-transform-types --test ..\tests\port.test.mjs
```

El nuevo recurso JSON se genera localmente a partir del directorio assets/reader del upstream. No se descarga desde el teléfono ni se guarda en Git.

## Pruebas realizadas en esta fase

- Se consultó el árbol del tag v2.1.5 por GitHub y se recuperaron archivos fuente concretos. Los archivos base usados para el parche se verificaron por SHA de Git.
- El parche pasó `git diff --check`, `git apply --check` y se aplicó a una copia limpia de los archivos base recuperados.
- Oxfmt y Oxlint, utilizando la configuración original y dependencias instaladas en el entorno, pasaron sobre los archivos modificados de JS/TS/configuración. Ver format-result.txt y lint-result.txt.
- Las 9 pruebas locales de Node pasaron después de aplicar el parche a esa copia limpia: ejecución serial, inactividad, recuperación con checkpoint, pausa, cancelación, duplicados, error y rechazo de planificación en segundo plano, almacén de capítulos y codificación de recursos.
- Se intentó una comprobación TypeScript con las dependencias instaladas, pero el árbol local es parcial y faltan los módulos internos de la aplicación. Se corrigieron los errores reproducibles de tipos de React Native detectados en los componentes nuevos. No se completó el chequeo TypeScript global ni la suite Jest del proyecto. No se transfieren al usuario dependencias ni un lockfile reconstruido: use el lockfile original.

**No fue posible obtener una copia completa por git clone desde el entorno de trabajo. No se ejecutó Xcode, CocoaPods, Expo Prebuild o una compilación IPA. Tampoco se realizó una prueba física de iPhone.** Las pruebas locales no demuestran compatibilidad nativa ni visual.

## Fase 2: criterios para obtener un IPA

- [ ] Completar checkout original y ejecutar el chequeo TypeScript/Jest global, resolviendo los fallos.
- [ ] Prebuild de iOS y resolución de pods en macOS; verificar el autolinking de archivos, SQLite, Nitro EPUB/ZIP/TTS, MMKV y otros módulos.
- [ ] Iniciar app y completar onboarding.
- [ ] Instalar una extensión confiable, listar novelas y abrir texto de un capítulo.
- [ ] Guardar una novela en biblioteca, persistir historial y preferencias, descargar dos capítulos y abrirlos sin red.
- [ ] Asegurar que imágenes descargadas funcionen en WKWebView (file URLs, directorios del sandbox y acceso de lectura), luego revisar CSS/JS específicos de las extensiones y cookies/sesiones. Probar repositorios en español y webs HTTPS.
- [ ] Verificar controles y listas con capítulos extensos, desplazamiento, VoiceOver, gestos y modo oscuro.
- [ ] Verificar importación/exportación EPUB y copias de seguridad. Adaptar selectores de archivo/carpeta que faltan en el módulo Swift, además de las opciones de Google Drive si se necesitan.
- [ ] Añadir integración con Compartir de iOS si se requiere; de momento está deshabilitada. Actualizaciones y copias automáticas en segundo plano, widgets Android y funciones nativas avanzadas quedan pendientes.
- [ ] Generar y firmar un IPA de pruebas para un dispositivo real y repetir la validación completa.

El gestor de extensiones ejecuta JavaScript de terceros, como en la versión Android. Instalar únicamente extensiones y repositorios de confianza. No se garantiza compatibilidad universal con extensiones, especialmente las que dependen de cookies, código personalizado, DNS o HTTP sin cifrar. El parche no desactiva de forma global App Transport Security.

## Compilación remota (cuando esté lista)

El archivo eas.json incorpora dos perfiles:
- ios-simulator: produce una compilación para simulador de iOS, no para un iPhone real.
- ios-preview: distribución interna para un iPhone real.

Tras validar el código y crear un proyecto Expo propio, puede iniciarse una compilación de simulador con:

```powershell
npx eas-cli@latest login
npx eas-cli@latest init
npx eas-cli@latest build --platform ios --profile ios-simulator
```

La compilación interna para dispositivo requiere normalmente Apple Developer Program de pago y el registro del dispositivo: https://docs.expo.dev/tutorial/eas/internal-distribution-builds/

No se ha iniciado ninguna compilación remota ni publicación. No introduzcas contraseñas o códigos de seguridad en archivos del proyecto. Si el objetivo es instalar mediante una cuenta Apple gratuita y re-firma local, habrá que preparar y probar una ruta distinta de generación de IPA sin firma. Aún no hay un IPA disponible.

Para la siguiente etapa necesito el modelo de iPhone, su versión exacta de iOS y saber si quieres evitar por completo el pago del programa de desarrolladores de Apple.
