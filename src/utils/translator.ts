import { Request } from "express";
import th from "../locales/th.json";
import en from "../locales/en.json";
import { AuthRequest } from "../middlewares/authMiddleware";

const dictionaries = {
  th,
  en,
};

type Language = keyof typeof dictionaries;
type MessageKey = keyof typeof th;

function getLanguage(req: Request | AuthRequest): Language {
  const authReq = req as AuthRequest;

  const userLanguage = authReq.user?.preferredLanguage;

  if (userLanguage === "th" || userLanguage === "en") {
    return userLanguage;
  }

  const headerLanguage = req.headers["accept-language"];

  if (typeof headerLanguage === "string") {
    if (headerLanguage.toLowerCase().startsWith("en")) {
      return "en";
    }

    if (headerLanguage.toLowerCase().startsWith("th")) {
      return "th";
    }
  }

  return "th";
}

export function t(req: Request | AuthRequest, key: MessageKey) {
  const language = getLanguage(req);

  return dictionaries[language][key] || dictionaries.en[key] || key;
}
