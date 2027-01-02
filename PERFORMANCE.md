# Performance report, 2 January 2027

Lab figures from one Windows PC with emulated phones; no real phone was tested and there is no field data.
Lighthouse 12, old and new served locally, middle of three runs with the graphics card off. With it on, this PC's Chrome start-up adds blocking of its own, even to a nearly empty page.

| Metric | Before | After |
|---|---|---|
| Lighthouse phone | 94 | 98 |
| Lighthouse laptop | 94 | 100 |
| First paint, phone | 2.4 s | 1.0 s |
| Largest paint, phone | 2.5 s | 2.5 s |
| Largest paint, fast 3G | 6.5 s | 2.6 s |
| Largest paint, slow 3G | 11.7 s | 5.5 s |
| Layout shift, laptop | 0.11 | 0.001 |
| Download, phone | 1,317 KB | 540 KB |
| Download, laptop | 1,464 KB | 714 KB |
| Requests, phone | 22 | 20 |
| Slowest tap response, 4x slower processor | 336 ms | 232 ms |
| Typical tap response, same | 80 ms | 80 ms |
| Memory after 4 trips through the book | 1.16 MB | 1.16 MB |

## Causes and fixes
- Critical: starting WebGL blocked the page for 1.0 to 1.4 s. Phones now sketch in a worker without WebGL (`ink.js`); elsewhere a worker wakes the card and shaders compile without blocking (`curl.js`, `main.js`).
- High: 406 KB cover, drawings of up to 373 KB, lining of 265 KB. Now AVIF with WebP as fallback, and smaller WebP (`tools/shrink.py`).
- High: the cover waited for scripts, and the font for Google. Both are now in the first load.
- Medium: layout shift from placing the canvas; no caching (`vercel.json`: fonts a year, images ten minutes).

Not applicable: backend, database, API, login, framework. Not measured: real phones, Safari, Firefox, Samsung Internet, battery, field data.

## Going back
`git revert` the merge range after the tag `before-optimize`, or promote the previous deployment in Vercel.
