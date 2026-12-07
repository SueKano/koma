# Koma

PWA personal para leer archivos `.cbz` / `.zip` propios, 100 % offline. Todo se guarda en el dispositivo (IndexedDB); no hay backend ni peticiones externas.

## Uso

```bash
pnpm install
pnpm dev            # desarrollo
pnpm build          # typecheck + build en dist/
pnpm preview        # servir dist/ (con service worker)
pnpm test          # tests de zip/cbz
pnpm icons          # regenerar iconos PNG
```

## Instalar en el móvil

El service worker y la instalación exigen HTTPS (o `localhost`). Opciones:

- Subir `dist/` a cualquier hosting estático con HTTPS (el build usa rutas relativas, vale en subcarpeta). El hosting solo sirve la app; los archivos nunca salen del móvil.
- Sin hosting: `pnpm preview`, móvil por USB y `adb reverse tcp:4173 tcp:4173`; abrir `http://localhost:4173` en Chrome del móvil.

Después: menú de Chrome → «Instalar aplicación».

## Estructura

```
src/
  db/          esquema Dexie (v1) y LibraryRepository: único acceso a datos
  services/    zip (lectura aleatoria + escritura ZIP64), cbz, cover, import, backup
  stores/      Pinia: library, import, settings, ui
  composables/ useCover (portadas perezosas), usePageUrls (ventana de páginas)
  views/       LibraryView, ReaderView, SettingsView
  components/  TitleCard, StatusBadge, ImportProgress, ReaderPaged, ReaderVertical…
  pwa/         registro del SW, instalación, persistencia, tema claro/oscuro
  utils/       utilidades de texto
```

## Notas de diseño

- Los CBZ no se cargan enteros en memoria: se lee el índice del zip y cada página se extrae bajo demanda con `Blob.slice`.
- La copia completa es un zip sin compresión compuesto a partir de los blobs guardados (no los duplica en memoria) y admite más de 4 GB.
- La copia ligera (JSON) se aplica a títulos ya importados, emparejando por id o por nombre de archivo + tamaño.
