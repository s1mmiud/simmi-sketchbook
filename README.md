# simmi's sketchbook

A virtual sketchbook of my drawings: https://simmi-sketchbook.vercel.app

Each drawing sketches itself as its page turns, and the last page is yours to draw on. Plain HTML, CSS and JavaScript with a WebGL page curl on larger screens, no build step.

- `art.js` lists the drawings in page order
- `curl.js` bends the turning page on larger screens
- `ink.js` sketches the drawings on phones, in a background worker
- `main.js` runs the book
- `tools/` holds the Python scripts that prepare the images
