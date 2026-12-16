# Demo video

`demo.mp4`: 62 s, 1280x720. Title card → `app/demo/run-demo.sh` (synthetic data) replayed in xterm.js → landing page tour → end card.

Rebuild: record the demo with `script --log-timing timing.log --log-out out.log -c "DEMO_PAUSE=1.6 bash app/demo/run-demo.sh"`, convert to chunks inlined as `CH` in `player.html`, then `node rec.mjs` (Playwright with installed Chrome) and convert the webm with ffmpeg (`-c:v libx264 -pix_fmt yuv420p -movflags +faststart`).

Not shown yet: a real check-in on an airline site. Record that on the founder's next easyJet/Wizz flight.
