<p align="center">
  <img src="web/public/favicon.svg" alt="Logo de FullClips" width="84">
</p>

# FullClips

Convierte cualquier directo largo, podcast o grabación en **Shorts verticales (9:16)** o **videos horizontales (16:9)** editados y con **subtítulos sincronizados en español**, directamente en tu propia computadora.

Pega un enlace público de **YouTube, Twitch o Kick** (VODs, clips o directos que siguen en vivo) o arrastra un archivo de video local. **FullClips** lo transcribe en español localmente con Whisper, detecta los mejores momentos, aplica plantillas de edición y exporta MP4 listos para publicar. De forma opcional, también redacta títulos/metadatos con IA y programa subidas en YouTube o TikTok.

---

## Apoya el proyecto ☕

**FullClips** es mantenido y adaptado al español por **FreeSaMu**. Si te ahorra horas de edición, puedes apoyar el proyecto en Ko-fi:

- **Ko-fi:** **[ko-fi.com/freesamu](https://ko-fi.com/freesamu)**

<p align="center">
  <a href="https://ko-fi.com/freesamu">
    <img src="web/src/assets/tip-kofi-qr.png" alt="Código QR de Ko-fi de FreeSaMu (ko-fi.com/freesamu)" width="220">
  </a>
</p>

---

## ¿Qué incluye?

- **100% en español:** interfaz gráfica, transcripción con modelo multilingüe (`small` / `large-v3-turbo` por defecto en `es`), subtítulos sincronizados, prompts de IA, títulos virales locales, muletillas y advertencias de calidad.
- **Funciona como aplicación de escritorio en Windows:** incluye instalador automático en 1 clic (`Instalar FullClips.cmd`), icono propio (`assets/fullclips.ico`), lanzador sin consola (`Abrir FullClips.vbs`) y acceso directo en Escritorio y Menú Inicio.
- **Ejecución 100% local:** la transcripción (Whisper) y la edición/renderizado (FFmpeg) ocurren en tu equipo sin subir tus videos a terceros.
- **18 plantillas de edición y Cortador de video:** incluye *Cam Split*, *Tarjeta Luminosa*, *Meme Reveal*, *Skull Ending*, *Clip sin editar*, y un cortador manual con vista previa en vivo hasta 4K.
- **Sección VTubers / PNGTubers reactivos:** sube avatares PNG o WebP con fondo transparente (1 o 2 poses: reposo y hablando), pruébalos en vivo, fíjalos por defecto y FullClips sincronizará su boca y rebote con la voz y reacciones de cada clip.
- **IA opcional gratuita:** conecta tu clave de **Gemini**, **Groq** o **Ollama** local en `.env` para generar ganchos, títulos, descripciones y hashtags en español.
- **Publicación y automatización:** calendario para programar/subir a YouTube, bandeja de entrada de TikTok y flujos automáticos para directos.

---

## Instalación rápida en Windows 11 (aplicación de escritorio)

1. Clona o descarga este repositorio:
   ```powershell
   git clone https://github.com/FreeSaMu/FullClips.git
   cd FullClips
   ```
2. Haz doble clic en **`Instalar FullClips.cmd`** (o ejecútalo desde PowerShell).
   - Instala automáticamente si faltan: **Node.js LTS**, **Python 3.12** y **FFmpeg (full build con `libass`)**.
   - Instala dependencias (`npm install`), prepara `.venv` (`npm run setup` y `npm run setup:faces`), compila la interfaz (`npm run build`) y crea el acceso directo **FullClips** en tu **Escritorio** y **Menú Inicio**.
3. Abre **FullClips** haciendo doble clic en el icono del Escritorio (o en `Abrir FullClips.vbs`).

---

## Instalación manual (Windows / macOS / Linux)

Requisitos previos en tu `PATH`:
- **Node.js** `>= 20.19` (recomendado 24+ LTS)
- **Python** `3.11` – `3.13` (recomendado 3.12, o `uv`)
- **FFmpeg y ffprobe** (compilación completa con filtro `libass`)
- **Git**

```powershell
npm install
npm run setup
npm run setup:faces   # Opcional: detección facial para Cam Split y miniaturas automáticas
npm run build
npm run app           # En Windows: abre ventana dedicada sin pestañas (o usa: npm start)
```

---

## Configuración opcional (`.env`)

Copia `.env.example` a `.env` en la raíz del proyecto para activar funciones opcionales:

- **Títulos y evaluación con IA:** `GEMINI_API_KEY` o `GROQ_API_KEY` (gratis) o `OLLAMA_MODEL` (local).
- **Clips de espectadores en Twitch:** `TWITCH_CLIENT_ID` y `TWITCH_CLIENT_SECRET`.
- **Puerto personalizado:** `PORT=5180` (por defecto usa `5173`).

FullClips detecta los cambios en `.env` automáticamente sin tener que recompilar.

---

## Publicación en YouTube y TikTok

- **YouTube:** consulta la guía paso a paso en [docs/YOUTUBE-SETUP.md](docs/YOUTUBE-SETUP.md) (también disponible dentro de la app en **Automatización → Configurar YouTube**).
- **TikTok:** consulta [docs/AUTOMATION.md](docs/AUTOMATION.md) para enviar exportaciones verticales directamente a tu bandeja de entrada de TikTok.

---

## Comandos útiles de desarrollo

```powershell
npm run dev           # Vite + API en modo desarrollo
npm test              # Suite de pruebas unitarias y API (node --test)
npm run lint          # Verificación de sintaxis en módulos JS
npm run build         # Verificación TypeScript y bundle de producción
npm run app           # Lanza FullClips en ventana de aplicación de escritorio
npm run install:desktop # Crea o repara los accesos directos en Windows
```

---

## Licencia y avisos

Proyecto distribuido bajo licencia **MIT** ([LICENSE](LICENSE)) adaptado al español y mantenido por **FreeSaMu**.  
Las fuentes, efectos de sonido y dependencias de terceros mantienen sus respectivas licencias ([THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)).  
Los ejemplos de demostración en `docs/media/` usan fragmentos de *Tears of Steel* (CC BY 3.0, Blender Foundation).
