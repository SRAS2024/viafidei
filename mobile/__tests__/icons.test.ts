import fs from "node:fs";
import path from "node:path";

/**
 * The 1.1 icon's files (DESIGN-1.1 §7.2). Their pixels are checked by the tool itself on a Mac
 * (`npm run icons:papyrus -- --check`: within 2 per channel, the crucifix's matte rebuilding
 * the 1.0 icon, the foreground inside the safe circle); here only what any machine can read:
 * each PNG's size and whether it has an alpha channel.
 */
type Png = { width: number; height: number; colorType: number; chunks: string[] };

function png(file: string): Png {
  const b = fs.readFileSync(file);
  expect(b.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
  const chunks: string[] = [];
  for (let at = 8; at < b.length;) {
    const length = b.readUInt32BE(at);
    chunks.push(b.subarray(at + 4, at + 8).toString("latin1"));
    at += 12 + length;
  }
  return { width: b.readUInt32BE(16), height: b.readUInt32BE(20), colorType: b[25]!, chunks };
}

/** PNG colour types: 2 = RGB (opaque), 6 = RGBA. */
const RGB = 2;
const RGBA = 6;
const images = path.join(__dirname, "../assets/images");

describe("the papyrus icon's files", () => {
  it("the iOS / App Store icon: 1024, opaque (Apple refuses alpha)", () => {
    expect(png(path.join(images, "icon.png"))).toMatchObject({
      width: 1024,
      height: 1024,
      colorType: RGB,
    });
  });

  it("Android: the papyrus background opaque, the crucifix foreground with alpha", () => {
    expect(png(path.join(images, "adaptive-background.png"))).toMatchObject({
      width: 1024,
      height: 1024,
      colorType: RGB,
    });
    expect(png(path.join(images, "adaptive-foreground.png"))).toMatchObject({
      width: 1024,
      height: 1024,
      colorType: RGBA,
    });
  });

  it("the 1.0 icons that do not change stay as they were", () => {
    expect(png(path.join(images, "monochrome-icon.png"))).toMatchObject({
      width: 1024,
      height: 1024,
      colorType: RGBA,
    });
    expect(png(path.join(images, "splash-icon.png"))).toMatchObject({ width: 1024, height: 1024 });
    // The splash stays the crucifix on flat ivory: the 1.0 icon itself.
    const source = path.join(
      __dirname,
      "../../ios/ViaFideiCommandCentre/Assets.xcassets/AppIcon.appiconset/AppIcon-1024.png",
    );
    expect(fs.readFileSync(path.join(images, "splash-icon.png"))).toEqual(fs.readFileSync(source));
    // The new icon is not the old one.
    expect(fs.readFileSync(path.join(images, "icon.png"))).not.toEqual(fs.readFileSync(source));
  });

  it("the landing's crucifix is the website's own logo file, byte for byte (360 x 491, with alpha)", () => {
    const site = path.join(__dirname, "../../public/crucifix-logo.png");
    expect(png(path.join(images, "landing-mark.png"))).toMatchObject({
      width: 360,
      height: 491,
      colorType: RGBA,
    });
    expect(fs.readFileSync(path.join(images, "landing-mark.png"))).toEqual(fs.readFileSync(site));
  });

  it("the review sheet is never committed", () => {
    const ignore = fs.readFileSync(path.join(__dirname, "../.gitignore"), "utf8");
    expect(ignore).toMatch(/^\/assets\/images\/icon-preview-sheet\.png$/m);
  });

  // The Play listing icon lives with the store notes, outside the repository: checked when
  // the notes folder is named (VF_STORE_DIR=<notes>/store).
  const store = process.env.VF_STORE_DIR;
  (store ? it : it.skip)("Play's icon: 512, a 32-bit PNG", () => {
    expect(png(path.join(store!, "screenshots/google-play/icon-512-1.1.png"))).toMatchObject({
      width: 512,
      height: 512,
      colorType: RGBA,
    });
  });
});
