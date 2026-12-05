import { IncomingMessage, ServerResponse } from "node:http"

import { BadRequest, route } from "../lib/routes"

// Fungsi Vercel: semua /api/* diarahkan ke sini oleh vercel.json
export default async function handler(req: IncomingMessage, res: ServerResponse) {
	const send = (status: number, body: unknown, cache = false) => {
		res.statusCode = status
		res.setHeader("Content-Type", "application/json; charset=utf-8")
		// Hasil akun pribadi tidak boleh disimpan di CDN
		res.setHeader(
			"Cache-Control",
			cache && !process.env.YTMUSIC_COOKIES ? "public, s-maxage=300" : "no-store",
		)
		res.end(JSON.stringify(body))
	}
	if (req.method !== "GET" && req.method !== "HEAD") return send(405, { error: "Metode ditolak" })

	const url = new URL(req.url || "/", "http://localhost")
	const rewritten = url.searchParams.get("__path")
	const path = rewritten === null ? url.pathname : `/api/${rewritten}`

	try {
		const data = await route(path, url.searchParams)
		return data === undefined ? send(404, { error: "Tidak ditemukan" }) : send(200, data, true)
	} catch (error) {
		if (error instanceof BadRequest) return send(400, { error: error.message })
		console.error(`[api] ${path}:`, error instanceof Error ? error.message : error)
		return send(502, { error: "Gagal mengambil data dari YouTube Music" })
	}
}
