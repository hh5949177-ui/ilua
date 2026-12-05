import YTMusic from "./ytmusic/index"

let client: Promise<YTMusic> | null = null
function api() {
	client ??= new YTMusic()
		.initialize({
			cookies: process.env.YTMUSIC_COOKIES || undefined,
			GL: process.env.GL || "ID",
			HL: process.env.HL || "en",
			cache: { ttl: 5 * 60 * 1000, size: 200 },
		})
		.catch(error => {
			client = null // coba lagi pada permintaan berikutnya
			throw error
		})
	return client
}

export class BadRequest extends Error {}

export async function route(path: string, query: URLSearchParams): Promise<unknown> {
	const [name, id = ""] = path.split("/").filter(Boolean).slice(1)
	const q = (query.get("q") || "").trim().slice(0, 200)
	const needId = () => {
		if (!/^[a-zA-Z0-9_-]+$/.test(id)) throw new BadRequest("ID tidak valid")
		return id
	}
	const needQ = () => {
		if (!q) throw new BadRequest("Kata kunci kosong")
		return q
	}

	switch (name) {
		case "home":
			return (await api()).getHomeSections()
		case "suggest":
			return (await api()).getSearchSuggestions(needQ())
		case "search": {
			const text = needQ()
			const yt = await api()
			switch (query.get("type")) {
				case "songs":
					return yt.searchSongs(text, { limit: 40 })
				case "videos":
					return yt.searchVideos(text)
				case "albums":
					return yt.searchAlbums(text)
				case "artists":
					return yt.searchArtists(text)
				case "playlists":
					return yt.searchPlaylists(text)
				default:
					return yt.search(text)
			}
		}
		case "artist":
			needId()
			return (await api()).getArtist(id)
		case "album":
			needId()
			return (await api()).getAlbum(id)
		case "playlist": {
			needId()
			const yt = await api()
			// Playlist radio (RD...) tidak selalu punya detail; lagunya tetap ditampilkan
			const [info, songs] = await Promise.all([
				yt.getPlaylist(id).catch(() => null),
				yt.getPlaylistVideos(id),
			])
			return { info, songs }
		}
		case "upnext":
			needId()
			return (await api()).getUpNexts(id)
		case "lyrics": {
			needId()
			const yt = await api()
			const timed = await yt.getTimedLyrics(id).catch(() => null)
			if (timed?.length) return { timed, plain: null }
			return { timed: null, plain: await yt.getLyrics(id) }
		}
		default:
			return undefined
	}
}
