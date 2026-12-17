# First-time-user walkthrough on a phone-size screen; saves the screenshots used by docs/guia. Needs `node scripts/demo-server.mjs 3220` running.
# Usage: bash scripts/capture-guide.sh "<SIGNIN url printed by the server>"
set -u
B=http://localhost:3220; OUT=docs/guia/img; PHOTO="$(pwd -W 2>/dev/null || pwd)/public/assets/scroll-sequence/f20.jpg"   # absolute: the browser process has its own folder
ab() { agent-browser --session amb "$@"; }
t() { echo "[data-testid=$1]"; }
w() { ab wait "$1" >/dev/null || echo "MISSING $1"; }
go() { ab click "$(t $1)" >/dev/null || echo "CLICK FAILED $1"; ab wait 400 >/dev/null; }
shot() { ab wait 500 >/dev/null; ab screenshot "$OUT/$1.png" >/dev/null && echo "shot $1"; }
setval() { ab eval "(()=>{const e=document.querySelector('[data-testid=$1]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,'$2');e.dispatchEvent(new Event('input',{bubbles:true}))})()" >/dev/null; }

ab set viewport 390 844 2 >/dev/null; ab open "$1" >/dev/null 2>&1; ab open $B/dashboard >/dev/null; w "$(t tour-later)"; go tour-later; shot 01-inicio

ab open $B/dashboard/cuentas >/dev/null; w "$(t buffer-card) input"; shot 02-conectar
ab fill "$(t buffer-card) input" "clave-de-ensayo" >/dev/null; ab click "$(t buffer-card) button" >/dev/null; ab wait 1500 >/dev/null; shot 03-conectada

START=$(date +%s)
ab open $B/dashboard >/dev/null; w "$(t home-crear)"; go home-crear; w "$(t wiz-file)"
ab upload "$(t wiz-file)" "$PHOTO" >/dev/null; w 'img[alt="Foto elegida"]'; shot 04-foto
go wiz-next; go wiz-suggest; shot 05-texto   # suggestion is one tap
go wiz-next; shot 06-vista
go wiz-next; shot 07-donde
go wiz-next; shot 08-cuando; go wiz-confirm; w "$(t wiz-done)"; shot 09-enviada
echo "SECONDS publish: $(( $(date +%s) - START ))"; go wiz-finish

START=$(date +%s)
ab open $B/dashboard >/dev/null; w "$(t home-programar)"; go home-programar; w "$(t wiz-file)"
ab upload "$(t wiz-file)" "$PHOTO" >/dev/null; w 'img[alt="Foto elegida"]'
go wiz-next; go wiz-suggest; go wiz-next; go wiz-next; go wiz-next; shot 10-programar; go wiz-confirm; w "$(t wiz-done)"
echo "SECONDS schedule: $(( $(date +%s) - START ))"; go wiz-finish; shot 11-programadas
go tab-publicada; shot 12-publicadas

ab open $B/dashboard/clientes >/dev/null; w "$(t lead-new)"; go lead-new; ab fill "$(t lead-name)" "Ana Pérez (ejemplo)" >/dev/null; ab fill "$(t lead-contact)" "+507 6000-0000" >/dev/null; shot 13-cliente; go lead-create
ab open $B/dashboard/agenda >/dev/null; w "$(t agenda-new)"; go agenda-new
ab eval "(()=>{const e=document.querySelector('[data-testid=agenda-lead]');e.selectedIndex=1;e.dispatchEvent(new Event('change',{bubbles:true}))})()" >/dev/null
setval agenda-at "$(date -d '+2 days' +%Y-%m-%d)T10:00"; go agenda-save; ab wait 800 >/dev/null; shot 14-agenda
ab open $B/dashboard >/dev/null; w "$(t home-next)"; shot 15-inicio-con-datos
go tour-open; w "$(t tour-card)"; go tour-next; w "$(t tour-card)"; shot 16-recorrido
go tour-skip
# Practice mode must send nothing: record the network while doing a whole practice publication.
ab open $B/dashboard >/dev/null; w "$(t home-next)"
ab open "$B/dashboard/social?practica=1" >/dev/null; w "$(t practice-banner)"; ab network requests --clear >/dev/null
ab upload "$(t wiz-file)" "$PHOTO" >/dev/null; w 'img[alt="Foto elegida"]'; go wiz-next; go wiz-suggest; go wiz-next; go wiz-next; go wiz-next; go wiz-confirm; w "$(t wiz-done)"; shot 17-practica
echo "PRACTICE write requests: $(ab network requests | grep -cE '\b(POST|PUT|DELETE|PATCH)\b')"
echo "PRACTICE all requests:"; ab network requests | grep -E 'api/' | awk '{$1=""; print}' | sort | uniq -c | head
# The tutorial itself, doing each practice action with the real buttons while the card is open.
ab open $B/dashboard >/dev/null; w "$(t home-next)"; go tour-open; w "$(t tour-card)"; go tour-next; go tour-next; go tour-next; w "$(t wiz-sample)"
go wiz-sample; go wiz-next; w "$(t wiz-suggest)"; go wiz-suggest; shot 20-recorrido-texto; go wiz-next; go wiz-next; go wiz-next; w "$(t wiz-confirm)"; go wiz-confirm; w "$(t wiz-done)"; ab wait 600 >/dev/null
echo "TOUR after practice: $(ab eval "document.querySelector('[data-testid=tour-card]').dataset.step")"
go tour-next; go tour-next; go tour-next; ab wait 600 >/dev/null; go tour-next; echo "TOUR closed: $(ab eval "!document.querySelector('[data-testid=tour-card]')")"
# Content studio: real upload, real worker, real rendered video and carousel.
ab set viewport 390 844 2 >/dev/null
W="$(pwd -W 2>/dev/null || pwd)/public/assets/scroll-sequence"
ab open "$B/dashboard/estudio?tipo=reel" >/dev/null; w "$(t studio-file)"
ab upload "$(t studio-file)" "$W/f20.jpg" "$W/f21.jpg" "$W/f22.jpg" >/dev/null; ab wait 4000 >/dev/null
ab fill "$(t studio-project)" "Casa de ejemplo" >/dev/null; ab fill "$(t studio-title)" "Una casa que respira" >/dev/null; shot 21-video-pedido
go studio-send; w "$(t studio-sent)"; shot 22-video-en-espera
AMBIENTAR_WORKER_URL=$B AMBIENTAR_WORKER_TOKEN=local-test-worker-token-0123456789 node worker/worker.mjs --once | tail -2
ab open "$B/dashboard/estudio" >/dev/null; w "$(t job-video)"; ab scrollintoview "$(t job-video)" >/dev/null; ab wait 1500 >/dev/null; shot 23-video-listo
ab open "$B/dashboard/estudio?tipo=carousel" >/dev/null; w "$(t studio-pick)"
ab eval "document.querySelectorAll('[data-testid=studio-pick]').forEach(b=>b.click())" >/dev/null; ab fill "$(t studio-title)" "Luz natural" >/dev/null; shot 24-carrusel-pedido
go studio-send; w "$(t studio-sent)"
AMBIENTAR_WORKER_URL=$B AMBIENTAR_WORKER_TOKEN=local-test-worker-token-0123456789 node worker/worker.mjs --once | tail -2
ab open "$B/dashboard/estudio" >/dev/null; w "$(t job-slides)"; ab scrollintoview "$(t job-slides)" >/dev/null; shot 25-carrusel-listo
ab open "$B/dashboard/estudio?tipo=captions" >/dev/null; w "$(t studio-brief)"; ab fill "$(t studio-brief)" "Idea de cocina con ventilación cruzada y madera certificada. Aún no construida." >/dev/null; shot 26-textos
ab open "$B/dashboard/estudio?tipo=campaign" >/dev/null; w "$(t studio-brief)"; ab fill "$(t studio-brief)" "Consejos para remodelar pensando en el clima de Panamá." >/dev/null; shot 27-campana
ab open "$B/dashboard/calendario" >/dev/null; w "$(t calendar)"; shot 28-calendario
echo "OVERFLOW px: $(ab eval "document.documentElement.scrollWidth - window.innerWidth")"
# Desktop size, same data
ab set viewport 1366 850 >/dev/null; ab open $B/dashboard >/dev/null; w "$(t home-next)"; shot 18-escritorio
ab open "$B/dashboard/social?tab=programada" >/dev/null; w "$(t post-card)"; shot 19-escritorio-publicaciones
ab errors
echo WALKTHROUGH-DONE
