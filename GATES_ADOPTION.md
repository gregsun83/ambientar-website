# Cecilia dashboard adoption: acceptance gates

- [x] G1: type check, lint and production build pass
  CHECK: npx tsc --noEmit && npm run lint && npx next build && node -e "console.log('BUILD-OK')"
  EXPECT: BUILD-OK
  EVIDENCE: exit=0; shell=C:\Windows\system32\cmd.exe; cwd=E:\PROJECTS\Julio_Website\Cecy Website; path=b4a235625cd9/38 entries; EXPECT=matched; output-sha256=3c1708f7bba9a59519adfb71633e7ab31110eee7c11eb56f314a3d0fa191bf87; output-bytes=5778
- [x] G2: publishing states, caption suggestions, media upload, Buffer publish/schedule (mocked Buffer) and owner approval behave
  CHECK: node scripts/verify-adoption.mjs
  EXPECT: ADOPTION-OK
  EVIDENCE: exit=0; shell=C:\Windows\system32\cmd.exe; cwd=E:\PROJECTS\Julio_Website\Cecy Website; path=b4a235625cd9/38 entries; EXPECT=matched; output-sha256=9826f035e48452ffc4dc5a88fec13234b692cd6be5ba52f8851b3f8d9e407bfc; output-bytes=1535
- [x] G3: existing persistence, isolation and auth verification still pass
  CHECK: node scripts/verify-regressions.mjs
  EXPECT: REGRESSIONS-OK
  EVIDENCE: exit=0; shell=C:\Windows\system32\cmd.exe; cwd=E:\PROJECTS\Julio_Website\Cecy Website; path=b4a235625cd9/38 entries; EXPECT=matched; output-sha256=b46e6890b9a314c163b0912350c2101b1bcac82d85d50d6960ba2d4892f06e04; output-bytes=4031
- [x] G4: Postgres migrations including media apply and enforce access on PGlite
  CHECK: node scripts/verify-postgres.mjs
  EXPECT: PG-OK
  EVIDENCE: exit=0; shell=C:\Windows\system32\cmd.exe; cwd=E:\PROJECTS\Julio_Website\Cecy Website; path=b4a235625cd9/38 entries; EXPECT=matched; output-sha256=98d8456e8307c11ffaea1d54be32b675b65897219d1c13c3a341d42db25c701f; output-bytes=1416
- [x] G5: (manual) first-time-user walkthrough at desktop and mobile sizes in a real browser: create, schedule, find published, disconnected help, tutorial, practice mode sends no write requests
  EVIDENCE: scripts/capture-guide.sh in local Chrome at 390x844 and 1366x850 with Buffer mocked: publish 14 s and schedule 8 s of scripted taps (machine time, not a human timing), practice write requests 0, tutorial practice completed with real buttons, screenshots inspected.
- [x] G6: (manual) HTML guide, PDF quick-start and WhatsApp message built from screenshots of the finished dashboard, visually checked
  EVIDENCE: docs/guia/index.html viewed at phone width; 10-page PDF rendered and inspected; docs/guia/mensaje-whatsapp.txt written.
