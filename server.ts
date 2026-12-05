import { createReadStream, existsSync, statSync } from "node:fs"
import { createServer, IncomingMessage, ServerResponse } from "node:http"
import { extname, join, resolve, sep } from "node:path"

import { BadRequest, route } from "./lib/routes"

const ROOT = __dirname
const PUBLIC = join(ROOT, "public")
const PORT = Number(process.env.PORT) || 3000
const HOST = process.env.HOST || "127.0.0.1"

// File animasi diambil dari node_modules, jadi tidak bergantung pada CDN
const VENDOR: Record<string, string> = {
	"/vendor/gsap.js": "node_modules/gsap/dist/gsap.min.js",
	"/vendor/lenis.js": "node_modules/lenis/dist/lenis.min.js",
	"/vendor/motion.js": "node_modules/motion/dist/motion.js",
}

const MIME: Record<string, string> = {
	".html": "text/html; charset=utf-8",
	".css": "text/css; charset=utf-8",
	".js": "text/javascript; charset=utf-8",
	".svg": "image/svg+xml",
	".webmanifest": "application/manifest+json",
}

function send(res: ServerResponse, status: number, body: unknown) {
	res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" })
	res.end(JSON.stringify(body))
}

async function handle(req: IncomingMessage, res: ServerResponse) {
	const url = new URL(req.url || "/", "http://localhost")
	if (req.method !== "GET" && req.method !== "HEAD") return send(res, 405, { error: "Metode ditolak" })

	if (url.pathname.startsWith("/api/")) {
		try {
			const data = await route(url.pathname, url.searchParams)
			return data === undefined
				? send(res, 404, { error: "Tidak ditemukan" })
				: send(res, 200, data)
		} catch (error) {
			if (error instanceof BadRequest) return send(res, 400, { error: error.message })
			const message = error instanceof Error ? error.message : String(error)
			console.error(`[api] ${url.pathname}: ${message}`)
			return send(res, 502, { error: "Gagal mengambil data dari YouTube Music" })
		}
	}

	let file: string
	if (VENDOR[url.pathname]) {
		file = join(ROOT, VENDOR[url.pathname]!)
	} else {
		file = resolve(PUBLIC, "." + (url.pathname === "/" ? "/index.html" : url.pathname))
		if (!file.startsWith(PUBLIC + sep)) return send(res, 403, { error: "Ditolak" })
	}
	if (!existsSync(file) || !statSync(file).isFile()) return send(res, 404, { error: "Tidak ditemukan" })

	res.writeHead(200, { "Content-Type": MIME[extname(file)] || "application/octet-stream" })
	createReadStream(file).pipe(res)
}

createServer((req, res) => {
	handle(req, res).catch(error => {
		console.error(error)
		if (!res.headersSent) send(res, 500, { error: "Kesalahan server" })
	})
}).listen(PORT, HOST, () => console.log(`Nada berjalan di http://localhost:${PORT}`))
