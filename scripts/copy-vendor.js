// Di Vercel hanya folder public yang disajikan, jadi file animasi disalin ke sana saat build
const { copyFileSync, mkdirSync } = require("node:fs")
const { join } = require("node:path")

const root = join(__dirname, "..")
const files = {
	"gsap.js": "gsap/dist/gsap.min.js",
	"lenis.js": "lenis/dist/lenis.min.js",
	"motion.js": "motion/dist/motion.js",
}

mkdirSync(join(root, "public/vendor"), { recursive: true })
for (const [name, from] of Object.entries(files)) {
	copyFileSync(join(root, "node_modules", from), join(root, "public/vendor", name))
}
console.log("File animasi disalin ke public/vendor")
