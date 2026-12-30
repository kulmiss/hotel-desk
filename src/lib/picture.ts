const MOST = 4 * 1024 * 1024, LONGEST_SIDE = 2400;

/** The camera of a phone makes pictures of 5 to 12 MB. A larger one is made smaller here, and an ID stays easy to read. Null when that is not possible. */
export async function smallEnough(file: File): Promise<File | null> {
  if (file.size <= MOST) return file;
  try {
    const picture = await createImageBitmap(file), size = Math.min(1, LONGEST_SIDE / Math.max(picture.width, picture.height)), canvas = document.createElement("canvas");
    canvas.width = Math.round(picture.width * size);
    canvas.height = Math.round(picture.height * size);
    const paper = canvas.getContext("2d")!;
    // see-through parts of a png would become black
    paper.fillStyle = "#fff";
    paper.fillRect(0, 0, canvas.width, canvas.height);
    paper.drawImage(picture, 0, 0, canvas.width, canvas.height);
    const made = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.85));
    return made && made.size <= MOST ? new File([made], "photo.jpg", { type: "image/jpeg" }) : null;
  } catch { return null; }
}
