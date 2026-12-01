import { adminAuth } from "@/firebase/adminConfig";

// Blog cover pictures. The admin chooses a file; the browser shrinks it and turns it
// into a WebP (a JPEG where the browser cannot write WebP) before anything leaves
// the machine, and api/_lib/routes/blogImage.ts keeps it in Firestore and serves it
// from the site's own address, cached for a year. A 4 MB camera photo ends up
// around 40 to 90 KB.

const COVER_TYPES = ["image/jpeg", "image/png", "image/webp"];
/** The file the admin may choose. It is shrunk right away, so this is only a sanity limit. */
const MAX_COVER_FILE_BYTES = 15 * 1024 * 1024;
/** Widest side of the stored cover: sharp at the page's 680px on a 2x screen. */
const MAX_SIDE = 1200;
/** What the server accepts is 450 KB; aim well under it. */
const TARGET_BYTES = 200_000;

export interface Cover {
  /** The shrunk picture, as a data URL. */
  dataUrl: string;
  width: number;
  height: number;
  /** Size of the file that was chosen, and of the result, in bytes. */
  before: number;
  after: number;
}

const coverFileProblem = (file: File): string | null =>
  !COVER_TYPES.includes(file.type)
    ? "Choose a JPG, PNG or WebP picture."
    : file.size > MAX_COVER_FILE_BYTES
      ? "That file is over 15 MB. Choose a smaller picture."
      : null;

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("That file is not a picture this browser can read.")); };
    img.src = url;
  });
}

const dataUrlBytes = (dataUrl: string) => Math.round(((dataUrl.length - dataUrl.indexOf(",") - 1) * 3) / 4);

/**
 * Shrinks and converts a chosen file. Lowers the quality in steps if the first try is still large.
 * `maxSide` and `targetBytes` default to a blog cover's; a certificate (admin → Results)
 * asks for more pixels so its small print stays readable.
 */
export async function makeCover(file: File, { maxSide = MAX_SIDE, targetBytes = TARGET_BYTES } = {}): Promise<Cover> {
  const problem = coverFileProblem(file);
  if (problem) throw new Error(problem);
  const img = await loadImage(file);
  const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
  const width = Math.max(1, Math.round(img.width * scale));
  const height = Math.max(1, Math.round(img.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser cannot resize pictures.");
  // A transparent PNG would come out black as a JPEG, so it goes onto white first.
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  let dataUrl = "";
  for (const quality of [0.82, 0.72, 0.62, 0.5]) {
    const webp = canvas.toDataURL("image/webp", quality);
    // Safari before 17 hands back a PNG when asked for WebP.
    dataUrl = webp.startsWith("data:image/webp") ? webp : canvas.toDataURL("image/jpeg", quality);
    if (dataUrlBytes(dataUrl) <= targetBytes) break;
  }
  return { dataUrl, width, height, before: file.size, after: dataUrlBytes(dataUrl) };
}

async function call(body: Record<string, unknown>): Promise<Response> {
  const idToken = await adminAuth.currentUser?.getIdToken();
  if (!idToken) throw new Error("Please sign in to the admin panel again.");
  return fetch("/api/blog-image", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${idToken}` },
    body: JSON.stringify(body),
  });
}

/** Keeps a shrunk cover on the server; answers its id and the address to put on the post. */
export async function uploadCover(dataUrl: string): Promise<{ id: string; url: string }> {
  const res = await call({ image: dataUrl });
  const data = (await res.json().catch(() => ({}))) as { id?: string; url?: string; error?: string };
  if (!res.ok || !data.id || !data.url) throw new Error(data.error ?? `The picture could not be saved (${res.status}).`);
  return { id: data.id, url: data.url };
}

/** The id inside a cover address this feature made, or null for any other address. */
export const coverIdOf = (url: string | undefined): string | null => /^\/api\/blog-image\?id=([A-Za-z0-9]{10,40})$/.exec(url ?? "")?.[1] ?? null;

/** Deletes a stored cover. A failure is not worth stopping for: the post no longer points at it. */
export async function removeCover(id: string): Promise<void> {
  await call({ remove: id }).catch(() => {});
}

export const formatBytes = (n: number) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
