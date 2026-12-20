const EMAIL_REGEX = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const PHONE_REGEX = /\+?\d[\d\s().-]{6,}\d/g;
const URL_QUERY_REGEX = /(https?:\/\/[^\s?]+)\?[^\s]*/gi;

export class PiiSanitizerPolicy {
  constructor(private readonly maxLength = 200) {}

  sanitize(rawText: string): string {
    return rawText
      .replace(EMAIL_REGEX, "[email]")
      .replace(PHONE_REGEX, "[phone]")
      .replace(URL_QUERY_REGEX, "$1")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, this.maxLength);
  }
}
