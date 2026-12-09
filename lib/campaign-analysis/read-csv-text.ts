/** Lê CSV exportado pelo Google Ads com UTF-8 ou fallback Windows-1252. */
export async function readCsvText(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  const utf8 = new TextDecoder("utf-8").decode(buffer);
  if (!utf8.includes("\uFFFD")) {
    return utf8.replace(/^\uFEFF/, "");
  }
  try {
    return new TextDecoder("windows-1252").decode(buffer).replace(/^\uFEFF/, "");
  } catch {
    return utf8.replace(/^\uFEFF/, "");
  }
}