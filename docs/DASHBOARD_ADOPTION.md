# Cecilia's dashboard: adoption milestone

Branch `feature/cecilia-dashboard`, fast-forwarded to `origin/main` (82bc54c, the production code) before these changes. **Not deployed.**

## What changed
- Home: four actions (Crear, Programar, Gestionar clientes, Ver mi agenda), upcoming items, publication counts, disconnected notice.
- Five-step publishing assistant: photo upload, caption (with built-in suggestions), preview, destination, now or schedule. The final button is the owner's approval. Staff can only send for approval.
- Publications split into Borradores, Programadas, Publicadas, Con problemas.
- New "Mi agenda" page. Phone bottom bar. Technical options under "Más".
- "¿Cómo empiezo?" tutorial and a practice mode that sends nothing to the server.
- Guide: `docs/guia/index.html`, `docs/guia/AMBIENTAR-guia-rapida.pdf`, `docs/guia/mensaje-whatsapp.txt`.

## Before sending anything to Cecilia (needs Greg's approval)
1. Apply `db/migrations/0003_ambientar_media.sql` in the production Supabase project. Without it photo upload fails in production (the "Tengo un enlace" field still works).
2. Merge and deploy to production.
3. On the live panel: sign in as ambientar.pty@gmail.com, check "Instagram y otras cuentas". If not connected, create the Buffer key and paste it.
4. Make one real scheduled post with Cecilia, a day ahead, confirm it in the Buffer queue, then delete it in Buffer if unwanted.

## Not verified
- The live Buffer connection and Instagram account status (the production session was signed out).
- A real Buffer call. Tests mock Buffer. "Publish now" uses `createPost` with `mode: shareNow`; Buffer's public docs name that value but do not show an example. If Buffer refuses it, the post shows under "Con problemas".
- A real iPhone or Android device (tested at phone size in desktop Chrome).

## Limits
- Photos only, no video.
- Captions come from a built-in Spanish writer, not AI. Media Automation's local model listens only on the Ryzen and cannot be reached from the hosted panel.
- "Enviada a Instagram" means Buffer accepted it and its time passed. Confirming the actual publication would need a `posts:read` key scope.
- Scheduled posts are changed or cancelled in Buffer.

## Checks
```
NEXT_DIST_DIR=.next-build npx next build
node scripts/verify-adoption.mjs
node scripts/verify-regressions.mjs
node scripts/verify-postgres.mjs
```
Walkthrough and guide rebuild: `node scripts/demo-server.mjs 3220`, then `bash scripts/capture-guide.sh "<SIGNIN url>" > walk.log 2>&1`, then `python -X utf8 scripts/build-guide.py`.
