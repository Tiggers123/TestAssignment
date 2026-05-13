export function censorBadWords(text?: string | null) {
  if (!text) return text;

  const badWords = ["คำหยาบ1", "คำหยาบ2", "badword"];

  let result = text;

  for (const word of badWords) {
    result = result.replaceAll(word, "***");
  }

  return result;
}
