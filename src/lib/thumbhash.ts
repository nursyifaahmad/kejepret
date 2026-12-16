import { thumbHashToDataURL } from "thumbhash";

export function decodeThumbhashToDataUrl(base64Hash: string | null | undefined): string | null {
  if (!base64Hash) return null;
  try {
    let bytes: Uint8Array;
    if (typeof window !== "undefined") {
      const binary = window.atob(base64Hash);
      bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
    } else {
      bytes = Uint8Array.from(Buffer.from(base64Hash, "base64"));
    }
    return thumbHashToDataURL(bytes);
  } catch {
    return null;
  }
}
