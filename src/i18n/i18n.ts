import i18n from "i18next"
import LanguageDetector from "i18next-browser-languagedetector"
import { initReactI18next } from "react-i18next"
import { enUS } from "./resources/en-US"
import { zhCN } from "./resources/zh-CN"

export async function createAppI18n() {
	const instance = i18n.createInstance()
	await instance
		.use(LanguageDetector)
		.use(initReactI18next)
		.init({
			resources: {
				"zh-CN": zhCN,
				"en-US": enUS,
			},
			fallbackLng: "zh-CN",
			defaultNS: "common",
			ns: ["common", "explorer"],
			interpolation: { escapeValue: false },
			detection: {
				order: ["localStorage", "navigator"],
				caches: ["localStorage"],
			},
		})
	return instance
}
