// Web bilingüe a medias: todo en inglés en la raíz y las páginas que no son posts
// también en español bajo /es/. Los posts no se traducen: cada uno va en el idioma en que se escribió.

export type Lang = "en" | "es";

// Páginas en español que no cuelgan de /es/ (servicios ya existía, y los footers
// de clientes enlazan a esa URL).
const esPrefixes = ["/es/", "/servicios", "/data/es/"];

export function getLang(url: URL): Lang {
	const path = url.pathname.endsWith("/") ? url.pathname : `${url.pathname}/`;
	return esPrefixes.some((p) => path.startsWith(p)) ? "es" : "en";
}

export const htmlLang: Record<Lang, string> = { en: "en-GB", es: "es-ES" };
export const ogLocale: Record<Lang, string> = { en: "en_GB", es: "es_ES" };

// Cada página con su traducción. De aquí salen los hreflang y el selector de idioma.
const pairs: Array<Record<Lang, string>> = [
	{ en: "/", es: "/es/" },
	{ en: "/about-me/", es: "/es/sobre-mi/" },
	{ en: "/archive/", es: "/es/archivo/" },
];

const withSlash = (path: string) => (path.endsWith("/") ? path : `${path}/`);

export function getTranslations(url: URL): Record<Lang, string> | undefined {
	const path = withSlash(url.pathname);
	return pairs.find((pair) => pair.en === path || pair.es === path);
}

export const ui = {
	en: {
		homePath: "/",
		headerTitle: "Web & Data Developer",
		logoAlt: "Daniel Penedo Logo",
		mainMenu: "Main menu",
		openMenu: "Open main menu",
		moreOnSite: "More on this site",
		closeSearch: "Close",
		switchLang: "Leer en español",
		switchLangShort: "ES",
		findMe: "Find me on:",
		contactMe: "Or Contact Me:",
		linkedin: "https://www.linkedin.com/in/daniel-penedo-lazaro/?locale=en_US",
		repoLink: "Repository Link",
		webLink: "Website Link",
		downloadCv: "Download my CV:",
	},
	es: {
		homePath: "/es/",
		headerTitle: "Desarrollo web y de datos",
		logoAlt: "Logo de Daniel Penedo",
		mainMenu: "Menú principal",
		openMenu: "Abrir el menú",
		moreOnSite: "Más en esta web",
		closeSearch: "Cerrar",
		switchLang: "Read in English",
		switchLangShort: "EN",
		findMe: "Encuéntrame en:",
		contactMe: "O escríbeme:",
		linkedin: "https://www.linkedin.com/in/daniel-penedo-lazaro/?locale=es_ES",
		repoLink: "Ver repositorio",
		webLink: "Ver sitio web",
		downloadCv: "Descarga mi CV:",
	},
} satisfies Record<Lang, Record<string, string>>;

// Usado en el Header y el Footer.
export const menuLinks: Record<Lang, Array<{ title: string; path: string }>> = {
	en: [
		{ title: "Home", path: "/" },
		{ title: "About Me", path: "/about-me/" },
		{ title: "Blog", path: "/posts/" },
	],
	es: [
		{ title: "Inicio", path: "/es/" },
		{ title: "Sobre mí", path: "/es/sobre-mi/" },
		{ title: "Blog", path: "/posts/" },
	],
};
