import fs from "node:fs";
import path from "node:path";
import { cvFiles } from "@/site-config";

/** CVs cuyo PDF existe en public/: así el enlace no apunta a un 404 mientras falte el archivo. */
export function getAvailableCvs() {
	return cvFiles.filter((cv) => fs.existsSync(path.join(process.cwd(), "public", cv.path)));
}
