# viral-clips-backend

Backend en TypeScript (Clean Architecture) para acortar videos en clips virales:

1. El front pide una **SAS de subida** y sube el video directo a Azure Blob Storage.
2. El back valida el blob, extrae el audio (FFmpeg), detecta momentos virales con **Groq** (Whisper + LLM), recorta los clips y los sube al contenedor de salida.
3. El front recibe una **SAS de descarga** por clip (renovable).

## Requisitos

- Node.js >= 20.12 (recomendado 24)
- FFmpeg y ffprobe en el `PATH` (o `FFMPEG_PATH` / `FFPROBE_PATH`)
- Cuenta de Azure Storage con los contenedores `raw-videos` y `viral-clips`, y **CORS** habilitado en el servicio Blob para el origen del front (métodos `PUT`, `GET`, `OPTIONS`; header `x-ms-blob-type`)
- API key de Groq

## Puesta en marcha

```bash
npm install
cp .env.example .env      # completar credenciales
npm run prisma:generate
npm run dev               # http://localhost:3000/api/v1 · Swagger en /api-docs
```

| Script | Descripción |
| --- | --- |
| `npm run dev` | Servidor con recarga (tsx) |
| `npm run build` / `npm start` | Compila a `dist/` y lo ejecuta |
| `npm test` / `npm run test:coverage` | Tests unitarios de la capa de aplicación |
| `npm run typecheck` | Verificación de tipos |
| `npm run prisma:migrate` | Migraciones (SQLite en local) |

## Endpoints

| Método | Ruta | Descripción |
| --- | --- | --- |
| GET | `/api/v1/health` | Estado del servicio |
| POST | `/api/v1/uploads/sas` | SAS de escritura (`cw`) para subir el video |
| POST | `/api/v1/clips/process` | Valida el blob, genera clips y devuelve sus SAS de lectura |
| GET | `/api/v1/clips/download-sas` | Renueva la SAS de lectura (`r`) de un clip |

Para subir desde el front: `PUT uploadUrl` con los headers `x-ms-blob-type: BlockBlob` y `Content-Type` igual al solicitado.

## Estructura

```
src/
├── domain/            # Entidades, errores y puertos (interfaces) – sin dependencias externas
├── application/
│   └── use-cases/
│       └── <caso-de-uso>/
│           ├── <CasoDeUso>.ts
│           └── test/  # <CasoDeUso>.test.ts + constants.ts
├── infrastructure/    # Azure Blob, Groq, FFmpeg, Prisma
├── interfaces/        # HTTP (controllers, routes, middlewares) y contrato OpenAPI
├── config/            # Variables de entorno
├── container.ts       # Composition root
├── app.ts             # Express + Swagger
└── server.ts
```

## Pendiente

- Registro de usuarios y persistencia de trabajos con Prisma (el esquema `ClipJob`/`Clip` ya está creado).
- Procesamiento asíncrono (cola) para videos largos; hoy `/clips/process` es síncrono.
